"use client";

import { useEffect, useState } from "react";
import { fetchContractFromArkiv } from "@/lib/arkiv-query";
import type { ContractView } from "@/lib/contract-view";
import { buildViewFromFixture } from "@/lib/contract-view";
import { loadFixture, type DemoContract } from "@/lib/contracts";
import { OfflineBanner } from "./OfflineBanner";

interface ContractDetailProps {
  contract: DemoContract;
}

type LoadState = { status: "loading" } | { status: "ready"; view: ContractView } | { status: "error"; message: string };

export function ContractDetail({ contract }: ContractDetailProps) {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    async function load() {
      // Try Arkiv first — falls back to the local fixture if the network has
      // no matching entities yet (expected: no PRIVATE_KEY means migrate.ts
      // has only ever run in dry-run mode, so nothing has been written).
      try {
        const arkivView = await fetchContractFromArkiv(contract.chainId, contract.address);
        if (cancelled) return;
        if (arkivView) {
          setState({ status: "ready", view: arkivView });
          return;
        }
      } catch (error) {
        console.warn(`[ContractDetail] Arkiv query failed for ${contract.name}, falling back to fixture:`, error);
      }

      try {
        const fixture = await loadFixture(contract.key);
        if (cancelled) return;
        setState({ status: "ready", view: buildViewFromFixture(contract.chainId, contract.address, fixture) });
      } catch (error) {
        if (cancelled) return;
        setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [contract]);

  if (state.status === "loading") {
    return <p className="text-white/60">Loading {contract.name}…</p>;
  }

  if (state.status === "error") {
    return <p className="text-red-400">Failed to load {contract.name}: {state.message}</p>;
  }

  const { view } = state;

  return (
    <div className="flex flex-col gap-4">
      {view.source === "fixture" && <OfflineBanner />}

      <div>
        <h2 className="text-xl font-semibold text-white">{view.name}</h2>
        <p className="font-mono text-xs text-white/50">
          chain {view.chainId} · {view.address}
        </p>
        <p className="mt-1 text-xs text-white/40">
          data source: {view.source === "arkiv" ? "Arkiv (Braga testnet)" : "local fixture"}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
        <Stat label="Match type" value={view.matchType} />
        <Stat label="Compiler" value={view.compilerVersion} />
        <Stat label="Source files" value={String(view.sourcePaths.length)} />
        <Stat label="ABI functions" value={String(view.abiFunctionCount)} />
        <Stat label="ABI events" value={String(view.abiEventCount)} />
        <Stat label="Block" value={view.deployment.blockNumber} />
      </dl>

      <div>
        <h3 className="mb-2 text-sm font-medium text-white/70">Source file tree</h3>
        <ul className="max-h-64 overflow-y-auto rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-xs text-white/70">
          {view.sourcePaths.map((path) => (
            <li key={path} className="py-0.5">
              {path}
            </li>
          ))}
        </ul>
        {view.source === "arkiv" && (
          <p className="mt-1 text-xs text-white/40">
            {view.sourceFilesLoaded} of {view.sourcePaths.length} sourceFile entities confirmed on Arkiv.
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium text-white/70">Deployment</h3>
        <dl className="grid grid-cols-1 gap-1 font-mono text-xs text-white/60">
          <div>tx: {view.deployment.transactionHash}</div>
          <div>deployer: {view.deployment.deployer}</div>
        </dl>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-white/40">{label}</dt>
      <dd className="text-white">{value}</dd>
    </div>
  );
}
