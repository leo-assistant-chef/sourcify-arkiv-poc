/**
 * Static metadata for the 3 demo contracts shown in the UI, plus lazy
 * per-file loaders for their fixture JSON. Loaders are split out (rather than
 * one dynamic `import(variable)`) so webpack code-splits each fixture into
 * its own chunk — the 778KB Safe fixture is only downloaded if/when the Safe
 * fallback view actually needs it.
 */
import type { SourcifyResult } from "./sourcify-types";

export interface DemoContract {
  key: string;
  name: string;
  chainId: number;
  address: string;
}

export const DEMO_CONTRACTS: DemoContract[] = [
  { key: "usdc", name: "USDC", chainId: 1, address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48" },
  { key: "wbtc", name: "wBTC", chainId: 1, address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599" },
  { key: "safe", name: "Gnosis Safe", chainId: 1, address: "0xd9Db270c1B5E3Bd161E8c8503c55cEABeE709552" },
];

const FIXTURE_LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  usdc: () => import("../fixtures/usdc_result.json"),
  wbtc: () => import("../fixtures/wbtc_result.json"),
  safe: () => import("../fixtures/safe_result.json"),
};

export async function loadFixture(contractKey: string): Promise<SourcifyResult> {
  const loader = FIXTURE_LOADERS[contractKey];
  if (!loader) throw new Error(`No fixture registered for contract "${contractKey}"`);
  const mod = await loader();
  return mod.default as unknown as SourcifyResult;
}
