import { ShieldAlert } from "lucide-react";

export function Footer() {
  return (
    <footer className="print:hidden mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-emerald-700" />
          <span>
            Educational demo only — synthetic survey numbers and custodial demo wallets (no MetaMask, no real government records).
          </span>
        </div>
        <span className="font-medium text-slate-600">LandChain Mini Project</span>
      </div>
    </footer>
  );
}
