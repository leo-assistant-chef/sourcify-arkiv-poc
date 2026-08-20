"use client";

import { useState } from "react";
import { ContractDetail } from "@/components/ContractDetail";
import { ContractList } from "@/components/ContractList";
import { DEMO_CONTRACTS } from "@/lib/contracts";

export default function Home() {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selectedContract = DEMO_CONTRACTS.find((c) => c.key === selectedKey) ?? null;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-12">
      <header>
        <h1 className="text-2xl font-semibold text-white">Sourcify → Arkiv PoC</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/60">
          Sourcify&apos;s verified-contract dataset, reconstructed from Arkiv entities. Pick a
          contract to query its <code className="rounded bg-black/30 px-1 py-0.5">sourceFile</code>,{" "}
          <code className="rounded bg-black/30 px-1 py-0.5">compilation</code>,{" "}
          <code className="rounded bg-black/30 px-1 py-0.5">deployment</code>, and{" "}
          <code className="rounded bg-black/30 px-1 py-0.5">verifiedMatch</code> entities and join
          them client-side.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-8 sm:grid-cols-[240px_1fr]">
        <ContractList selectedKey={selectedKey} onSelect={setSelectedKey} />

        <section className="rounded-xl border border-white/10 bg-white/5 p-6">
          {selectedContract ? (
            <ContractDetail contract={selectedContract} />
          ) : (
            <p className="text-white/50">Select a contract to see it reconstructed from Arkiv.</p>
          )}
        </section>
      </div>
    </main>
  );
}
