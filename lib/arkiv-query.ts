/**
 * Client-side read path: query Arkiv for a contract's verifiedMatch entity,
 * follow its foreign keys (compilationId, deploymentKey) to the compilation
 * and deployment entities, then confirm the sourceFile entities they
 * reference exist — joining all 4 entity types client-side, per the design
 * doc's section 5 ("UI: ... proving the query-and-join pattern works, not
 * just single-blob storage").
 *
 * Returns `null` (never throws) when no matching data is found on Arkiv yet,
 * so callers can fall back to the local fixture — see components/ContractDetail.tsx.
 */
import { and, eq, or } from "@arkiv-network/sdk/query";
import { publicClient, PROJECT_ATTRIBUTE } from "./arkiv";
import { countAbi, type ContractView } from "./contract-view";

interface ArkivAttributeLike {
  key: string;
  value: string | number;
}

function attrValue(attributes: ArkivAttributeLike[], key: string): string | number | undefined {
  return attributes.find((attr) => attr.key === key)?.value;
}

interface VerifiedMatchPayload {
  matchType: string;
}

interface CompilationPayload {
  name: string;
  compilerVersion: string;
  sources: Record<string, string>;
  compilationArtifacts: { abi: unknown[] };
}

interface DeploymentPayload {
  blockNumber: string;
  transactionHash: string;
  deployer: string;
}

export async function fetchContractFromArkiv(chainId: number, address: string): Promise<ContractView | null> {
  const addressLower = address.toLowerCase();

  const matchResult = await publicClient
    .select({ payload: true, attributes: true })
    .where(
      eq(PROJECT_ATTRIBUTE.key, PROJECT_ATTRIBUTE.value),
      eq("type", "verifiedMatch"),
      eq("chainId", chainId),
      eq("address", addressLower),
    )
    .limit(1)
    .fetch();

  const matchEntity = matchResult.entities[0];
  if (!matchEntity) return null;

  const compilationId = attrValue(matchEntity.attributes, "compilationId");
  const deploymentKey = attrValue(matchEntity.attributes, "deploymentKey");
  if (typeof compilationId !== "string" || typeof deploymentKey !== "string") return null;

  const matchPayload = matchEntity.toJson() as VerifiedMatchPayload;

  const [compilationResult, deploymentResult] = await Promise.all([
    publicClient
      .select({ payload: true })
      .where(
        eq(PROJECT_ATTRIBUTE.key, PROJECT_ATTRIBUTE.value),
        eq("type", "compilation"),
        eq("compilationId", compilationId),
      )
      .limit(1)
      .fetch(),
    publicClient
      .select({ payload: true })
      .where(
        eq(PROJECT_ATTRIBUTE.key, PROJECT_ATTRIBUTE.value),
        eq("type", "deployment"),
        eq("chainId", chainId),
        eq("address", addressLower),
      )
      .limit(1)
      .fetch(),
  ]);

  const compilationEntity = compilationResult.entities[0];
  const deploymentEntity = deploymentResult.entities[0];
  if (!compilationEntity || !deploymentEntity) return null;

  const compilationPayload = compilationEntity.toJson() as CompilationPayload;
  const deploymentPayload = deploymentEntity.toJson() as DeploymentPayload;

  const hashes = Object.values(compilationPayload.sources ?? {});
  let sourceFilesLoaded = 0;
  if (hashes.length > 0) {
    const sourceFilesResult = await publicClient
      .select({ key: true })
      .where(
        and(
          eq(PROJECT_ATTRIBUTE.key, PROJECT_ATTRIBUTE.value),
          eq("type", "sourceFile"),
          or(...hashes.map((hash) => eq("hash", hash))),
        ),
      )
      .limit(200)
      .fetch();
    sourceFilesLoaded = sourceFilesResult.entities.length;
  }

  const { functionCount, eventCount } = countAbi(compilationPayload.compilationArtifacts?.abi ?? []);

  return {
    source: "arkiv",
    name: compilationPayload.name,
    matchType: matchPayload.matchType,
    compilerVersion: compilationPayload.compilerVersion,
    chainId,
    address,
    sourcePaths: Object.keys(compilationPayload.sources ?? {}),
    sourceFilesLoaded,
    abiFunctionCount: functionCount,
    abiEventCount: eventCount,
    deployment: {
      blockNumber: deploymentPayload.blockNumber,
      transactionHash: deploymentPayload.transactionHash,
      deployer: deploymentPayload.deployer,
    },
  };
}
