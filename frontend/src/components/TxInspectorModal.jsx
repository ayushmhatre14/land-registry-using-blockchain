import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Blocks, CheckCircle2, Copy, Fuel, Terminal } from "lucide-react";
import { apiRequest } from "../lib/api";
import { formatDate, shortAddress } from "../lib/format";
import { Badge, Modal, Skeleton } from "./ui";

export function TxInspectorModal({ txHash, onClose }) {
  const [tx, setTx] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!txHash) {
      setTx(null);
      setError("");
      return;
    }

    let active = true;
    setLoading(true);
    setError("");

    apiRequest(`/transactions/${encodeURIComponent(txHash)}`)
      .then((res) => {
        if (active) setTx(res.transaction);
      })
      .catch((err) => {
        if (active) setError(err.message || "Could not load transaction details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [txHash]);

  function copyHash() {
    if (!txHash) return;
    navigator.clipboard.writeText(txHash);
    toast.success("Transaction hash copied");
  }

  return (
    <Modal
      open={Boolean(txHash)}
      onClose={onClose}
      title="On-Chain Transaction Inspector"
      subtitle="Live receipt & decoded event logs from the Hardhat node"
      maxWidth="max-w-2xl"
    >
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      ) : tx ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500">Transaction Hash</p>
              <p className="truncate font-mono text-xs text-slate-900">{tx.hash}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={tx.status === "Confirmed" ? "success" : "danger"}>
                <CheckCircle2 className="h-3 w-3" /> {tx.status}
              </Badge>
              <button
                type="button"
                onClick={copyHash}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </div>
          </div>

          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3">
              <dt className="flex items-center gap-1.5 text-slate-500">
                <Blocks className="h-3.5 w-3.5 text-emerald-700" /> Block Number
              </dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
                #{tx.blockNumber ?? "—"}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <dt className="flex items-center gap-1.5 text-slate-500">
                <Fuel className="h-3.5 w-3.5 text-emerald-700" /> Gas Used / Limit
              </dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
                {tx.gasUsed ? Number(tx.gasUsed).toLocaleString("en-IN") : "—"} /{" "}
                {tx.gasLimit ? Number(tx.gasLimit).toLocaleString("en-IN") : "—"}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <dt className="text-slate-500">From (Signer)</dt>
              <dd className="mt-1 font-mono text-xs text-slate-900" title={tx.from}>
                {shortAddress(tx.from)} · nonce #{tx.nonce}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <dt className="text-slate-500">Timestamp</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {tx.timestamp ? formatDate(tx.timestamp) : "—"}
              </dd>
            </div>
          </dl>

          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Terminal className="h-3.5 w-3.5 text-emerald-700" />
              Decoded Smart-Contract Events ({tx.logs?.length || 0})
            </div>
            {!tx.logs?.length ? (
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                No decoded LandRegistry events in this transaction.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {tx.logs.map((log, idx) => (
                  <div
                    key={`${log.eventName}-${idx}`}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs"
                  >
                    <p className="font-semibold text-emerald-900">{log.eventName}</p>
                    <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px] text-slate-700">
                      {JSON.stringify(log.args, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
