import { CheckCircle2, FileText, ArrowRightLeft, SearchCode } from "lucide-react";
import { formatCurrency, formatDate, shortAddress, shortHash } from "../../lib/format";
import { Badge } from "./Badge";

export function Timeline({ items = [], onInspectTx }) {
  if (!items.length) return null;

  return (
    <ol className="relative ml-3 space-y-6 border-l-2 border-emerald-200 pl-6">
      {items.map((item, idx) => {
        const isGenesis = idx === 0;
        return (
          <li key={`${item.owner}-${idx}`} className="relative">
            <span
              className={`absolute -left-[35px] flex h-6 w-6 items-center justify-center rounded-full border-2 border-white shadow-sm ${
                isGenesis
                  ? "bg-emerald-700 text-white"
                  : "bg-teal-600 text-white"
              }`}
            >
              {isGenesis ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <ArrowRightLeft className="h-3.5 w-3.5" />
              )}
            </span>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {item.ownerName}
                  </span>
                  <Badge variant={isGenesis ? "info" : "success"}>
                    {isGenesis ? "Registered Owner" : `Transfer #${idx}`}
                  </Badge>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  {formatDate(item.timestamp)}
                </span>
              </div>

              <div className="mt-2 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
                <div>
                  <span className="font-medium text-slate-500">Wallet: </span>
                  <span className="font-mono text-slate-800">{shortAddress(item.owner)}</span>
                </div>
                <div>
                  <span className="font-medium text-slate-500">Declared Value: </span>
                  <span className="font-medium text-slate-800">{formatCurrency(item.price)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-medium text-slate-500">Deed Hash: </span>
                  <span className="font-mono text-slate-800">{shortHash(item.documentHash)}</span>
                </div>
              </div>

              {item.txHash && onInspectTx && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => onInspectTx(item.txHash)}
                    className="print:hidden inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-800 transition hover:bg-emerald-50"
                  >
                    <SearchCode className="h-3.5 w-3.5" />
                    Inspect Tx: {shortHash(item.txHash)}
                  </button>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
