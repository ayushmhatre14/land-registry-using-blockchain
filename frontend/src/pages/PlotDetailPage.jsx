import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileCheck2,
  FileWarning,
  MapPin,
  UploadCloud,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Printer,
  FileDown,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { TxInspectorModal } from "../components/TxInspectorModal";
import {
  formatArea,
  formatCurrency,
  formatDate,
  getPlotDisplayStatus,
  shortAddress,
  shortHash,
} from "../lib/format";
import { Badge, Button, Card, CardHeader, CardSkeleton, Timeline } from "../components/ui";

export function PlotDetailPage() {
  const { id } = useParams();
  const fileInputRef = useRef(null);

  const [plot, setPlot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedFile, setSelectedFile] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedTxHash, setSelectedTxHash] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setVerifyResult(null);
    setSelectedFile(null);

    apiRequest(`/plots/${encodeURIComponent(id)}`)
      .then((res) => {
        if (active) setPlot(res.plot);
      })
      .catch((err) => {
        if (active) setError(err.message || "Plot not found.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  function copyText(text, label) {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  }

  async function runDocumentVerification(file) {
    if (!file || !plot) return;
    setSelectedFile(file);
    setVerifying(true);
    setVerifyResult(null);

    try {
      const formData = new FormData();
      formData.append("plotId", String(plot.id));
      formData.append("file", file);
      const res = await apiRequest("/verify-document", {
        method: "POST",
        body: formData,
      });
      setVerifyResult(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setVerifying(false);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) runDocumentVerification(file);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <CardSkeleton />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <CardSkeleton />
          </div>
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (error || !plot) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center sm:px-6">
        <Card>
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">Plot Record Not Found</h1>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <div className="mt-6">
            <Link to="/">
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" /> Back to Public Explorer
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const status = getPlotDisplayStatus(plot);
  const publicPlotUrl = `${window.location.origin}/plot/${plot.id}`;
  const apiBase = import.meta.env.VITE_API_URL || "/api";
  const pdfUrl = `${apiBase}/plots/${plot.id}/certificate.pdf`;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 print:py-2">
      {/* Print-Only Certificate Masthead */}
      <div className="hidden rounded-xl border-2 border-emerald-900 bg-emerald-950 p-5 text-white print:block">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
              LandChain — Blockchain Land Registry
            </p>
            <h2 className="mt-1 text-xl font-bold">Official Digital Title Certificate</h2>
          </div>
          <p className="text-right text-xs text-emerald-200">
            Plot #{plot.id} · {plot.surveyNumber}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/"
            className="print:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Public Explorer
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {plot.surveyNumber}
            </h1>
            <Badge variant={status.variant} className="px-3 py-1 text-xs">
              {status.label}
            </Badge>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
            <MapPin className="h-4 w-4 text-slate-400" />
            Plot #{plot.id} · {plot.location}
          </p>
        </div>

        <div className="print:hidden flex flex-wrap items-center gap-2">
          <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
            <Button variant="secondary" size="sm">
              <FileDown className="h-4 w-4" /> Download PDF Extract
            </Button>
          </a>
          <Button variant="primary" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Certificate
          </Button>
        </div>
      </div>

      {/* Pending Transfer or Dispute Alert */}
      {plot.status === "UnderDispute" && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">This plot is currently marked Under Dispute</p>
            <p className="mt-0.5 text-rose-700">
              New transfer proposals and registrar approvals are blocked on-chain until the dispute is cleared.
            </p>
          </div>
        </div>
      )}

      {plot.pendingTransfer && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Transfer Pending Registrar Approval</p>
            <p className="mt-0.5 text-amber-800">
              {plot.pendingTransfer.sellerName} proposed selling this plot to{" "}
              <span className="font-semibold">{plot.pendingTransfer.buyerName}</span> for{" "}
              <span className="font-semibold">{formatCurrency(plot.pendingTransfer.price)}</span>{" "}
              (requested {formatDate(plot.pendingTransfer.requestedAt)}). Additional sales are blocked until resolved.
            </p>
          </div>
        </div>
      )}

      {/* Plot Details + QR */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="On-Chain Plot Record"
            subtitle="Verified directly from the LandRegistry smart contract"
            action={
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <ShieldCheck className="h-4 w-4" /> Immutable Record
              </span>
            }
          />

          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="text-xs font-medium text-slate-500">Survey Number</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">{plot.surveyNumber}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="text-xs font-medium text-slate-500">Registered Area</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {formatArea(plot.areaSqFt)}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">Location</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">{plot.location}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="text-xs font-medium text-slate-500">Current Owner</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">{plot.ownerName}</dd>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-mono text-xs text-slate-600">
                  {shortAddress(plot.owner)}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(plot.owner, "Owner wallet address")}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="text-xs font-medium text-slate-500">Registered On</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {formatDate(plot.registeredAt)}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">On-Chain Deed Hash (Keccak-256)</dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="break-all font-mono text-xs text-slate-800">
                  {/^0x0+$/.test(plot.documentHash) ? "No deed attached on-chain" : plot.documentHash}
                </span>
                {!/^0x0+$/.test(plot.documentHash) && (
                  <button
                    type="button"
                    onClick={() => copyText(plot.documentHash, "Document hash")}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Hash
                  </button>
                )}
              </dd>
            </div>
          </dl>
        </Card>

        {/* QR Code Card */}
        <Card className="flex flex-col items-center justify-center text-center">
          <CardHeader
            title="Public Verification QR"
            subtitle="Scan to inspect this plot record"
            className="w-full text-left"
          />
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <QRCodeSVG value={publicPlotUrl} size={172} fgColor="#064e3b" />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Plot #{plot.id} · {plot.surveyNumber}
          </p>
          <p className="mt-1 font-mono text-[11px] text-slate-400">
            Deed: {shortHash(plot.documentHash)}
          </p>
        </Card>
      </div>

      {/* Ownership History Timeline */}
      <Card>
        <CardHeader
          title="Ownership History Timeline"
          subtitle="Complete chronological chain of custody stored on the blockchain"
        />
        <Timeline items={plot.history || []} onInspectTx={setSelectedTxHash} />
      </Card>

      {/* Verify a Document Drop Zone */}
      <Card className="print:hidden">
        <CardHeader
          title="Verify a Land Deed Document"
          subtitle="Upload any file to compute its Keccak-256 fingerprint locally via the verification API and compare against the on-chain hash."
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            dragActive
              ? "border-emerald-600 bg-emerald-50"
              : "border-slate-300 bg-slate-50/70 hover:border-emerald-500 hover:bg-emerald-50/40"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) runDocumentVerification(file);
            }}
          />
          <UploadCloud className="h-9 w-9 text-emerald-700" />
          <p className="mt-2 text-sm font-semibold text-slate-900">
            {verifying
              ? "Computing hash and comparing with blockchain..."
              : "Drop a sale deed file here, or click to select a file"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {selectedFile
              ? `Selected: ${selectedFile.name}`
              : "Supports PDF, PNG, JPG, TXT, DOC, DOCX (max 5 MB)"}
          </p>
        </div>

        {verifyResult && (
          <div
            className={`mt-4 rounded-xl border p-4 ${
              verifyResult.match
                ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                : "border-rose-200 bg-rose-50 text-rose-950"
            }`}
          >
            <div className="flex items-start gap-3">
              {verifyResult.match ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              ) : (
                <FileWarning className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold">
                    {verifyResult.match ? "Authentic Document Match" : "Document Hash Mismatch"}
                  </span>
                  <Badge variant={verifyResult.match ? "success" : "danger"}>
                    {verifyResult.match ? "MATCH" : "MISMATCH"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs">{verifyResult.message}</p>
                <div className="mt-3 space-y-1 rounded-lg bg-white/75 p-2.5 font-mono text-[11px] text-slate-700">
                  <p className="break-all">
                    <span className="font-semibold">Uploaded File Hash:</span>{" "}
                    {verifyResult.computedHash}
                  </p>
                  <p className="break-all">
                    <span className="font-semibold">On-Chain Hash:</span>{" "}
                    {verifyResult.onChainHash}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </Card>

      <p className="hidden text-center text-xs text-slate-500 print:block">
        Educational demo certificate — verify live on-chain record at {publicPlotUrl}
      </p>

      <TxInspectorModal
        txHash={selectedTxHash}
        onClose={() => setSelectedTxHash("")}
      />
    </div>
  );
}
