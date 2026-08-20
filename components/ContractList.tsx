"use client";

import { DEMO_CONTRACTS } from "@/lib/contracts";

interface ContractListProps {
  selectedKey: string | null;
  onSelect: (key: string) => void;
}

export function ContractList({ selectedKey, onSelect }: ContractListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {DEMO_CONTRACTS.map((contract) => {
        const isSelected = contract.key === selectedKey;
        return (
          <li key={contract.key}>
            <button
              type="button"
              onClick={() => onSelect(contract.key)}
              className={`w-full rounded-lg border px-4 py-3 text-left transition-colors ${
                isSelected
                  ? "border-emerald-500 bg-emerald-500/10"
                  : "border-white/10 bg-white/5 hover:border-white/25"
              }`}
            >
              <div className="font-medium text-white">{contract.name}</div>
              <div className="mt-1 font-mono text-xs text-white/50">
                chain {contract.chainId} · {contract.address}
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
