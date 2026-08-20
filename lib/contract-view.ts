/**
 * Shared view model rendered by the UI, plus the pure helpers to build it
 * from either an Arkiv-sourced join (lib/arkiv-query.ts) or a raw fixture
 * (offline fallback). Keeping one shape means the detail component doesn't
 * care which source produced the data.
 */
import type { SourcifyResult } from "./sourcify-types";

export interface ContractView {
  source: "arkiv" | "fixture";
  name: string;
  matchType: string;
  compilerVersion: string;
  chainId: number;
  address: string;
  sourcePaths: string[];
  sourceFilesLoaded: number;
  abiFunctionCount: number;
  abiEventCount: number;
  deployment: {
    blockNumber: string;
    transactionHash: string;
    deployer: string;
  };
}

export function countAbi(abi: unknown[]): { functionCount: number; eventCount: number } {
  let functionCount = 0;
  let eventCount = 0;
  for (const item of abi) {
    if (typeof item === "object" && item !== null && "type" in item) {
      const type = (item as { type?: string }).type;
      if (type === "function") functionCount++;
      if (type === "event") eventCount++;
    }
  }
  return { functionCount, eventCount };
}

export function buildViewFromFixture(chainId: number, address: string, result: SourcifyResult): ContractView {
  const { functionCount, eventCount } = countAbi(result.abi);
  const sourcePaths = Object.keys(result.sources ?? result.stdJsonInput?.sources ?? {});

  return {
    source: "fixture",
    name: result.compilation.name,
    matchType: result.match,
    compilerVersion: result.compilation.compilerVersion,
    chainId,
    address,
    sourcePaths,
    sourceFilesLoaded: sourcePaths.length,
    abiFunctionCount: functionCount,
    abiEventCount: eventCount,
    deployment: {
      blockNumber: result.deployment.blockNumber,
      transactionHash: result.deployment.transactionHash,
      deployer: result.deployment.deployer,
    },
  };
}
