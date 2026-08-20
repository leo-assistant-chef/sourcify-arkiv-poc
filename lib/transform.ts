/**
 * Pure transform functions: raw Sourcify v2 API response -> the 4 Arkiv
 * entity payloads described in knowledge/sourcify/ARKIV_MIGRATION_POC.md,
 * section 3.
 *
 * One entity type per Verifier Alliance table, linked by shared attributes
 * instead of one flattened blob per contract (see the design doc's section 1
 * "key design insight"):
 *
 *   sourceFile    — dedup unit, keyed by content hash. Payload = file content only;
 *                   the path -> hash mapping lives on the compilation entity, the
 *                   same way Sourcify's own `compiled_contracts.sources` field
 *                   references into its deduplicated `sources` table.
 *   compilation   — compiler settings + ABI/userdoc/devdoc/storageLayout artifacts,
 *                   deploy-target-agnostic (no chainId/address), keyed by a
 *                   content-derived compilationId.
 *   deployment    — chain/address/block/tx, keyed by chainId+address.
 *   verifiedMatch — the join entity linking a deployment to a compilation, carrying
 *                   both foreign keys plus its own chainId/address for direct lookup.
 *
 * No network/SDK calls here — this module is pure so it can be unit tested and
 * reused by both the migrate script (Node) and the UI (browser, dry-run path).
 */
import { createHash } from "node:crypto";
import { PROJECT_ATTRIBUTE } from "./arkiv";
import type { SourcifyResult } from "./sourcify-types";

/** Soft per-entity payload ceiling in bytes (see design doc blocker #1 — no documented
 * Arkiv limit exists yet; ~50KB is the biggest single source file we've measured). */
export const SOFT_SIZE_CEILING_BYTES = 50 * 1024;

export type EntityType = "sourceFile" | "compilation" | "deployment" | "verifiedMatch";

export interface ArkivAttribute {
  key: string;
  value: string | number;
}

/** An entity payload/attribute pair ready to hand to `mutateEntities()`, plus the
 * size-check metadata the design doc's blocker #1 calls for. */
export interface EntityPayload {
  entityType: EntityType;
  attributes: ArkivAttribute[];
  payload: Record<string, unknown>;
  contentType: string;
  sizeBytes: number;
  oversized: boolean;
}

export interface TransformResult {
  sourceFiles: EntityPayload[];
  compilation: EntityPayload;
  deployment: EntityPayload;
  verifiedMatch: EntityPayload;
  compilationId: string;
  deploymentKey: string;
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

function buildEntity(
  entityType: EntityType,
  attributes: ArkivAttribute[],
  payload: Record<string, unknown>,
  contentType = "application/json",
): EntityPayload {
  const sizeBytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
  return {
    entityType,
    attributes,
    payload,
    contentType,
    sizeBytes,
    oversized: sizeBytes > SOFT_SIZE_CEILING_BYTES,
  };
}

/**
 * Builds one sourceFile entity per unique content hash found in `sources`
 * (falling back to `stdJsonInput.sources` if the top-level map is absent).
 * Returns the entities plus a path -> hash map for the compilation entity to
 * reference — this is what makes sourceFile a true dedup unit rather than a
 * per-path record.
 */
export function transformSourceFiles(result: SourcifyResult): {
  entities: EntityPayload[];
  hashByPath: Record<string, string>;
} {
  const sourcesMap = result.sources ?? result.stdJsonInput?.sources ?? {};
  const hashByPath: Record<string, string> = {};
  const entities: EntityPayload[] = [];
  const seenHashes = new Set<string>();

  for (const [filePath, entry] of Object.entries(sourcesMap)) {
    const hash = sha256Hex(entry.content);
    hashByPath[filePath] = hash;
    if (seenHashes.has(hash)) continue;
    seenHashes.add(hash);
    entities.push(
      buildEntity(
        "sourceFile",
        [PROJECT_ATTRIBUTE, { key: "type", value: "sourceFile" }, { key: "hash", value: hash }],
        { content: entry.content },
      ),
    );
  }

  return { entities, hashByPath };
}

/**
 * Builds the compilation entity. `compilationId` is a content-derived hash
 * (compiler version + fully-qualified name + sorted source hashes) rather
 * than a random id, so identical compilations naturally dedupe the same way
 * Sourcify's own `compiled_contracts` table does.
 */
export function transformCompilation(
  result: SourcifyResult,
  hashByPath: Record<string, string>,
): { entity: EntityPayload; compilationId: string } {
  const sortedHashes = Object.values(hashByPath).sort();
  const compilationId = sha256Hex(
    [result.compilation.compilerVersion, result.compilation.fullyQualifiedName, ...sortedHashes].join("|"),
  );

  const payload: Record<string, unknown> = {
    language: result.compilation.language,
    compiler: result.compilation.compiler,
    compilerVersion: result.compilation.compilerVersion,
    name: result.compilation.name,
    fullyQualifiedName: result.compilation.fullyQualifiedName,
    compilerSettings: result.compilation.compilerSettings,
    sources: hashByPath,
    compilationArtifacts: {
      abi: result.abi,
      userdoc: result.userdoc ?? null,
      devdoc: result.devdoc ?? null,
      storageLayout: result.storageLayout ?? null,
    },
  };

  const entity = buildEntity(
    "compilation",
    [
      PROJECT_ATTRIBUTE,
      { key: "type", value: "compilation" },
      { key: "compilationId", value: compilationId },
      { key: "compilerVersion", value: result.compilation.compilerVersion },
    ],
    payload,
  );

  return { entity, compilationId };
}

/**
 * Builds the deployment entity. `deploymentKey` (`chainId:address`) is a
 * deterministic identifier, not an Arkiv entity key — all 4 entities for one
 * contract are written in a single batched `mutateEntities()` tx, so real
 * entity keys aren't known yet when verifiedMatch is built (see best practice
 * #4, batch-not-sequential writes).
 */
export function transformDeployment(result: SourcifyResult): { entity: EntityPayload; deploymentKey: string } {
  const chainId = Number(result.chainId);
  const addressLower = result.address.toLowerCase();
  const deploymentKey = `${chainId}:${addressLower}`;

  const payload: Record<string, unknown> = {
    chainId,
    address: result.address,
    blockNumber: result.deployment.blockNumber,
    transactionHash: result.deployment.transactionHash,
    transactionIndex: result.deployment.transactionIndex,
    deployer: result.deployment.deployer,
  };

  const entity = buildEntity(
    "deployment",
    [
      PROJECT_ATTRIBUTE,
      { key: "type", value: "deployment" },
      { key: "chainId", value: chainId },
      { key: "address", value: addressLower },
    ],
    payload,
  );

  return { entity, deploymentKey };
}

/** Builds the verifiedMatch join entity, carrying both foreign keys
 * (`deploymentKey`, `compilationId`) plus its own chainId/address so the UI
 * can look a contract up directly without hopping through deployment first. */
export function transformVerifiedMatch(
  result: SourcifyResult,
  compilationId: string,
  deploymentKey: string,
): EntityPayload {
  const chainId = Number(result.chainId);
  const addressLower = result.address.toLowerCase();

  const payload: Record<string, unknown> = {
    matchId: result.matchId,
    matchType: result.match,
    creationMatch: result.creationMatch,
    runtimeMatch: result.runtimeMatch,
    verifiedAt: result.verifiedAt,
    creationValues: result.creationBytecode?.transformationValues ?? null,
    runtimeValues: result.runtimeBytecode?.transformationValues ?? null,
    creationTransformations: result.creationBytecode?.transformations ?? null,
    runtimeTransformations: result.runtimeBytecode?.transformations ?? null,
  };

  return buildEntity(
    "verifiedMatch",
    [
      PROJECT_ATTRIBUTE,
      { key: "type", value: "verifiedMatch" },
      { key: "deploymentKey", value: deploymentKey },
      { key: "compilationId", value: compilationId },
      { key: "chainId", value: chainId },
      { key: "address", value: addressLower },
      { key: "matchType", value: result.match },
    ],
    payload,
  );
}

/** Runs the full pipeline for one Sourcify contract result: 1..N sourceFile
 * entities (deduped by hash) + 1 compilation + 1 deployment + 1 verifiedMatch. */
export function transformSourcifyResult(result: SourcifyResult): TransformResult {
  const { entities: sourceFiles, hashByPath } = transformSourceFiles(result);
  const { entity: compilation, compilationId } = transformCompilation(result, hashByPath);
  const { entity: deployment, deploymentKey } = transformDeployment(result);
  const verifiedMatch = transformVerifiedMatch(result, compilationId, deploymentKey);

  return { sourceFiles, compilation, deployment, verifiedMatch, compilationId, deploymentKey };
}

/** Flattens a TransformResult into the entity list a single batched
 * `mutateEntities({ creates: [...] })` call expects. */
export function flattenEntities(result: TransformResult): EntityPayload[] {
  return [...result.sourceFiles, result.compilation, result.deployment, result.verifiedMatch];
}
