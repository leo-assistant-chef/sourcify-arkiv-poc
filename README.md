# Sourcify → Arkiv PoC

A demo (built for Santiago, Arkiv's devrel, to show the Sourcify team) of what it would look
like for Sourcify's verified-contract dataset — currently mirrored to Google BigQuery — to
live on [Arkiv](https://arkiv.network), a decentralized, queryable Ethereum data layer,
instead.

Full research and the entity-schema design behind this app:
`knowledge/sourcify/ARKIV_MIGRATION_POC.md` in the parent workspace.

## What this demonstrates

Sourcify already normalizes and deduplicates its data (the Verifier Alliance schema) rather
than storing one flattened blob per contract. This PoC maps that same shape onto Arkiv
entities instead of collapsing it into a single per-contract JSON blob:

| Entity type | What it holds | Linked by |
|---|---|---|
| `sourceFile` | One Solidity source file's content | `hash` (content-addressed — the dedup unit) |
| `compilation` | Compiler settings + ABI/userdoc/devdoc/storageLayout artifacts, and a `path -> hash` map into `sourceFile` | `compilationId` (derived from compiler version + sources) |
| `deployment` | Chain, address, block, tx hash, deployer | `chainId` + `address` |
| `verifiedMatch` | The join: match type + creation/runtime transformation values, carrying both `compilationId` and `deploymentKey` | `chainId` + `address` (direct lookup), plus its two foreign keys |

Every entity carries a shared `PROJECT_ATTRIBUTE` (`project = "sourcify-arkiv-poc"`) per the
Arkiv best-practices skill. All 4 entities for one contract are written in a single batched
`mutateEntities()` transaction — never a loop of individual writes, never parallel writes from
one wallet (nonce collisions).

The largest single entity across all 3 demo contracts (USDC, wBTC, Gnosis Safe) is ~29.5KB
(Gnosis Safe's `compilation` entity, ABI + storageLayout + devdoc), comfortably under the
~50KB soft ceiling this PoC treats as a per-entity budget — see the design doc's "blocker #1"
for why that number is a soft heuristic and not a documented Arkiv limit.

## Status: dry-run only

**No `PRIVATE_KEY` is configured in this workspace** — there's no funded Braga testnet wallet
available yet (design doc "blocker #2"). Everything below works end-to-end with **zero
on-chain writes**:

- `npm run migrate` transforms the 3 fixtures and prints the entity payloads/sizes to stdout
  instead of writing them.
- The UI queries Arkiv first; when it finds nothing (nothing has ever been written), it falls
  back to rendering directly from the local fixture JSON, with a visible
  "offline/dry-run demo" banner.

Once a funded `PRIVATE_KEY` is available (faucet: `https://braga.hoodi.arkiv.network/faucet/`),
set it in `.env.local` and both the migrate script and the UI's live-query path start working
against real Arkiv data with no code changes.

## Running

```bash
npm install
npm run dev       # http://localhost:3000
```

Click a contract (USDC / wBTC / Gnosis Safe) to see it reconstructed from Arkiv entities. If
no live Arkiv data exists yet (the default in this workspace), the offline banner appears and
the view renders from the bundled fixture instead — the UI looks and works either way.

### Migrate script

```bash
npm run migrate
```

- **Dry-run (default, no `PRIVATE_KEY`)**: prints each contract's entity payloads, sizes, and
  any oversized-entity flags to stdout as JSON. No network writes.
- **Live (`PRIVATE_KEY` set in the environment)**: writes each contract's entities to Braga in
  one batched `mutateEntities()` transaction per contract, then prints a compact summary
  (contract, entity count, total size, tx hash).

```bash
PRIVATE_KEY=0x... npm run migrate   # live mode, once a funded wallet exists
```

## Layout

- `lib/arkiv.ts` — Arkiv wallet/public client setup. Missing `PRIVATE_KEY` never crashes at
  import time; the wallet client is simply `null` and callers check `hasWalletClient`.
- `lib/transform.ts` — pure functions: raw Sourcify v2 API response → the 4 entity payloads,
  with a per-entity size check against the soft 50KB ceiling.
- `lib/contract-view.ts` — the shared view model the UI renders, and the fixture → view builder
  used by the offline fallback.
- `lib/arkiv-query.ts` — the live read path: query `verifiedMatch` by chain+address, follow its
  foreign keys to `compilation`/`deployment`, confirm the referenced `sourceFile` entities
  exist, join client-side. Returns `null` (never throws past its own try/catch) when nothing
  is found, so the UI can fall back cleanly.
- `scripts/migrate.ts` — the seed/migrate script described above.
- `fixtures/` — the 3 real Sourcify `GET /v2/contract/:chain/:address?fields=all` responses
  (USDC, wBTC, Gnosis Safe) this PoC is built from.
- `app/`, `components/` — the Next.js App Router UI.

## What's not implemented (by design, for a PoC)

- **Chunking for oversized entities.** The size check flags anything over ~50KB instead of
  writing it; none of the 3 demo contracts trigger it, so the chunking scheme itself isn't
  built. See the design doc's blocker #1 — this needs a real answer from Arkiv on payload
  limits/gas cost first.
- **Cross-contract sourceFile dedup.** Each `migrate` run dedupes source files *within* one
  contract (by content hash) but doesn't check Arkiv for an existing `sourceFile` entity with
  the same hash from a previous run before writing. At Sourcify's real scale (1M+ verified
  contracts) this is the biggest lever for keeping storage down — worth adding once this moves
  past demo-quality.
- **Auth/deploy pipeline.** Out of scope for a demo.
