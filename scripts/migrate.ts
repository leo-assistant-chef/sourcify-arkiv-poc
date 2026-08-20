/**
 * Reads the 3 fixture Sourcify results, transforms each into the 4-entity
 * Arkiv shape (lib/transform.ts), and either:
 *
 *   - writes them to Arkiv via one batched `mutateEntities()` tx per contract
 *     (live mode, when PRIVATE_KEY is set), or
 *   - prints the entity payloads/sizes/oversized flags to stdout as JSON
 *     (dry-run mode, the default in this workspace — see
 *     knowledge/sourcify/ARKIV_MIGRATION_POC.md, blocker #2).
 *
 * Run with: npm run migrate
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ExpirationTime, jsonToPayload } from "@arkiv-network/sdk/utils";
import { hasWalletClient, walletClient } from "../lib/arkiv";
import { flattenEntities, transformSourcifyResult, type EntityPayload } from "../lib/transform";
import type { SourcifyResult } from "../lib/sourcify-types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.join(__dirname, "..", "fixtures");

const FIXTURES = [
  { name: "USDC", file: "usdc_result.json" },
  { name: "wBTC", file: "wbtc_result.json" },
  { name: "Gnosis Safe", file: "safe_result.json" },
] as const;

/** How long migrated entities live on Braga before expiring — generous for a demo,
 * short enough to not sit around forever consuming testnet storage. */
const ENTITY_LIFETIME = ExpirationTime.fromDays(30);

function loadFixture(file: string): SourcifyResult {
  const raw = readFileSync(path.join(FIXTURES_DIR, file), "utf8");
  return JSON.parse(raw) as SourcifyResult;
}

function toCreateParams(entity: EntityPayload) {
  return {
    payload: jsonToPayload(entity.payload),
    contentType: entity.contentType,
    attributes: entity.attributes,
    expiresIn: ENTITY_LIFETIME,
  };
}

interface ContractSummary {
  contract: string;
  chainId: string;
  address: string;
  entityCount: number;
  totalSizeBytes: number;
  oversizedEntities: { entityType: string; sizeBytes: number }[];
  entities: EntityPayload[];
}

async function main() {
  const summaries: ContractSummary[] = [];

  for (const fixture of FIXTURES) {
    const result = loadFixture(fixture.file);
    const transformed = transformSourcifyResult(result);
    const entities = flattenEntities(transformed);
    const oversized = entities.filter((e) => e.oversized);

    if (oversized.length > 0) {
      console.error(
        `[migrate] ${fixture.name}: ${oversized.length} entity(ies) exceed the ${
          Math.round((entities[0]?.sizeBytes ?? 0) / 1024)
        }KB soft ceiling — flagged, not written:`,
        oversized.map((e) => `${e.entityType} (${e.sizeBytes} bytes)`).join(", "),
      );
    }

    summaries.push({
      contract: fixture.name,
      chainId: result.chainId,
      address: result.address,
      entityCount: entities.length,
      totalSizeBytes: entities.reduce((sum, e) => sum + e.sizeBytes, 0),
      oversizedEntities: oversized.map((e) => ({ entityType: e.entityType, sizeBytes: e.sizeBytes })),
      entities,
    });

    if (hasWalletClient && walletClient) {
      const writable = entities.filter((e) => !e.oversized);
      console.error(
        `[migrate] ${fixture.name}: writing ${writable.length} entities to Arkiv in one batched tx...`,
      );
      const mutation = await walletClient.mutateEntities({
        creates: writable.map(toCreateParams),
      });
      console.error(
        `[migrate] ${fixture.name}: done. txHash=${mutation.txHash} createdEntities=${mutation.createdEntities.length}`,
      );
    }
  }

  if (!hasWalletClient) {
    console.error("[migrate] PRIVATE_KEY not set — dry-run mode, no on-chain writes.");
    console.error("[migrate] Entity payloads below (this is what would be written to Arkiv):");
  } else {
    console.error("[migrate] Live write complete. Summary:");
  }

  // In live mode the full entity payloads were already logged via mutateEntities above;
  // keep stdout to a compact summary so it's easy to pipe/diff. In dry-run mode stdout
  // IS the deliverable, so include the full entity payloads.
  const output = hasWalletClient
    ? summaries.map(({ entities: _entities, ...rest }) => rest)
    : summaries;

  console.log(JSON.stringify(output, null, 2));
}

main().catch((error) => {
  console.error("[migrate] failed:", error);
  process.exitCode = 1;
});
