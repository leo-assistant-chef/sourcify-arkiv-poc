/**
 * Minimal typed view over a Sourcify v2 API response
 * (`GET /v2/contract/:chain/:address?fields=all`).
 *
 * Only the fields the PoC actually reads are typed here — the real response
 * has more (bytecode, signatures, proxyResolution, ...). See
 * `knowledge/sourcify/SOURCIFY_RESULT_SCHEMA.md` in the parent workspace for
 * the full shape.
 */

export interface SourcifySourceEntry {
  content: string;
}

export interface SourcifyDeployment {
  transactionHash: string;
  blockNumber: string;
  transactionIndex: string;
  deployer: string;
}

export interface SourcifyCompilation {
  language: string;
  compiler: string;
  compilerVersion: string;
  compilerSettings: Record<string, unknown>;
  name: string;
  fullyQualifiedName: string;
}

export interface SourcifyBytecodeInfo {
  onchainBytecode?: string;
  recompiledBytecode?: string;
  sourceMap?: string;
  linkReferences?: unknown;
  cborAuxdata?: unknown;
  transformations?: unknown[];
  transformationValues?: Record<string, unknown>;
  immutableReferences?: unknown;
}

export interface SourcifyStdJsonInput {
  language: string;
  settings: Record<string, unknown>;
  sources: Record<string, SourcifySourceEntry>;
}

export interface SourcifyResult {
  matchId: string;
  match: string;
  creationMatch: string;
  runtimeMatch: string;
  verifiedAt: string;
  chainId: string;
  address: string;
  deployment: SourcifyDeployment;
  compilation: SourcifyCompilation;
  sources: Record<string, SourcifySourceEntry>;
  stdJsonInput?: SourcifyStdJsonInput;
  abi: unknown[];
  userdoc?: unknown;
  devdoc?: unknown;
  storageLayout?: unknown;
  transientStorageLayout?: unknown;
  creationBytecode?: SourcifyBytecodeInfo;
  runtimeBytecode?: SourcifyBytecodeInfo;
}
