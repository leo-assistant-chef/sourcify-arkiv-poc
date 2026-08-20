/**
 * Arkiv client setup for the Sourcify → Arkiv PoC.
 *
 * Follows the arkiv-best-practices skill:
 * - a single, dedicated PROJECT_ATTRIBUTE included on every entity we write
 *   and every query we run (best practice #1)
 * - PublicClient (no private key) is safe to use from the browser; the
 *   WalletClient is only ever constructed when a PRIVATE_KEY is present, and
 *   its absence must never crash the app at import time — the write path is
 *   optional for this PoC (see knowledge/sourcify/ARKIV_MIGRATION_POC.md,
 *   "Blocker 2").
 */
import { createPublicClient, createWalletClient } from "@arkiv-network/sdk";
import { braga } from "@arkiv-network/sdk/chains";
import { http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

type WalletClient = ReturnType<typeof createWalletClient>;

/** All entities created by this app share this attribute for easy filtering. */
export const PROJECT_ATTRIBUTE = {
  key: "project",
  value: "sourcify-arkiv-poc",
} as const;

/** Read-only client — safe to use anywhere, including client components. */
export const publicClient = createPublicClient({
  chain: braga,
  transport: http(),
});

function buildWalletClient(): WalletClient | null {
  const privateKey = process.env.PRIVATE_KEY;
  if (!privateKey) {
    // Expected in this environment — no funded Arkiv wallet exists yet.
    // The migrate script falls back to dry-run mode and the UI falls back
    // to the local fixtures. Never throw here.
    return null;
  }

  try {
    const account = privateKeyToAccount(privateKey as `0x${string}`);
    return createWalletClient({
      chain: braga,
      transport: http(),
      account,
    });
  } catch (error) {
    console.warn(
      "[arkiv] PRIVATE_KEY is set but could not be used to create a wallet client:",
      error,
    );
    return null;
  }
}

/** Write client — `null` when PRIVATE_KEY is not configured. Never use from client components. */
export const walletClient = buildWalletClient();

/** True when a wallet client was successfully constructed (PRIVATE_KEY present and valid). */
export const hasWalletClient = walletClient !== null;
