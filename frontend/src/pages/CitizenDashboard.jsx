import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowRightLeft,
  Ban,
  ExternalLink,
  Inbox,
  LandPlot,
  MapPin,
  ShieldAlert,
  Upload,
  Check,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import {
  getSignedRegistryContract,
  hashFileKeccak256,
  parseMetaMaskError,
} from "../lib/metamask";
import {
  formatArea,
  formatCurrency,
  formatDate,
  getPlotDisplayStatus,
  shortAddress,
} from "../lib/format";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSkeleton,
  EmptyState,
  Input,
  Modal,
  Select,
} from "../components/ui";

export function CitizenDashboard() {
  const { user, walletMismatch, metamaskInstalled } = useAuth();

  const [myPlots, setMyPlots] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [allPlots, setAllPlots] = useState([]);
  const [loading, setLoading] = useState(true);

  // Blocked / contract error panel
  const [blockedAlert, setBlockedAlert] = useState(null);

  // Propose transfer modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [targetPlot, setTargetPlot] = useState(null);
  const [step, setStep] = useState(1); // 1 = form, 2 = confirmation
  const [buyerEmail, setBuyerEmail] = useState("");
  const [price, setPrice] = useState("");
  const [deedFile, setDeedFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Duplicate-sale guard demo selector
  const [selectedOtherPlotId, setSelectedOtherPlotId] = useState("");
  const [decidingPlotId, setDecidingPlotId] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [myRes, incRes, allRes] = await Promise.all([
        apiRequest("/me/plots"),
        apiRequest("/me/incoming"),
        apiRequest("/plots"),
      ]);
      setMyPlots(myRes.plots || []);
      setIncoming(incRes.plots || []);
      const all = allRes.plots || [];
      setAllPlots(all);
      if (all.length > 0 && !selectedOtherPlotId) {
        setSelectedOtherPlotId(String(all[0].id));
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedOtherPlotId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleBuyerDecision(plotId, decision) {
    setDecidingPlotId(plotId);
    try {
      const res = await apiRequest(`/plots/${plotId}/buyer-decision`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      toast.success(res.message);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDecidingPlotId(null);
    }
  }

  function openTransferModal(plot) {
    setTargetPlot(plot);
    setStep(1);
    setBuyerEmail("");
    setPrice("");
    setDeedFile(null);
    setModalOpen(true);
  }

  function handleContinueToConfirm(e) {
    e.preventDefault();
    if (!buyerEmail.trim()) {
      toast.error("Please enter the buyer's registered email.");
      return;
    }
    if (!price || Number(price) <= 0) {
      toast.error("Please enter a valid positive sale price.");
      return;
    }
    setStep(2);
  }

  async function handleSubmitTransfer() {
    if (!targetPlot) return;
    setSubmitting(true);
    setBlockedAlert(null);

    try {
      const resolved = await apiRequest(
        `/auth/resolve?identifier=${encodeURIComponent(buyerEmail.trim())}`
      );
      const buyerAddress = resolved.user.walletAddress;

      const { contract } = await getSignedRegistryContract(user?.walletAddress);
      const docHash = await hashFileKeccak256(deedFile);

      toast.loading("Confirm transaction in MetaMask...", { id: "mm-tx" });
      const tx = await contract.proposeTransfer(
        targetPlot.id,
        buyerAddress,
        BigInt(Math.round(Number(price))),
        docHash
      );
      toast.loading("Waiting for block confirmation...", { id: "mm-tx" });
      const receipt = await tx.wait();
      toast.dismiss("mm-tx");

      const formData = new FormData();
      formData.append("txHash", receipt.hash);
      if (deedFile) {
        formData.append("deed", deedFile);
      }

      const res = await apiRequest(`/plots/${targetPlot.id}/sync-transfer`, {
        method: "POST",
        body: formData,
      });

      toast.success(res.message || "Transfer proposed via MetaMask!");
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.dismiss("mm-tx");
      const parsed = parseMetaMaskError(err);

      if (parsed.cancelled) {
        toast.error(parsed.message);
        return;
      }

      if (parsed.revertReason) {
        setModalOpen(false);
        try {
          const blockedRes = await apiRequest(`/plots/${targetPlot.id}/blocked-attempt`, {
            method: "POST",
            body: JSON.stringify({ reason: parsed.revertReason }),
          });
          setBlockedAlert({
            plotId: targetPlot.id,
            surveyNumber: targetPlot.surveyNumber,
            message: blockedRes.error,
            reason: parsed.revertReason,
          });
          toast.error(blockedRes.error);
        } catch {
          toast.error(parsed.message);
        }
        await loadData();
        return;
      }

      setModalOpen(false);
      toast.error(err.message || parsed.message);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Citizen Land Portal
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as <span className="font-semibold text-slate-800">{user?.name}</span> · Wallet{" "}
            <span className="font-mono text-xs text-slate-500">
              {shortAddress(user?.walletAddress)}
            </span>
          </p>
        </div>
        <Link to="/">
          <Button variant="secondary">Explore Public Registry</Button>
        </Link>
      </div>

      {/* MetaMask Warning Banner */}
      {(!metamaskInstalled || walletMismatch) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {!metamaskInstalled
            ? "MetaMask extension not detected. Install MetaMask to sign land transfer transactions."
            : "Active MetaMask wallet does not match your signed-in account. Switch accounts in MetaMask or click 'Sync MetaMask Account' in the top bar."}
        </div>
      )}

      {/* Friendly Blocked Error Panel */}
      {blockedAlert && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 p-5 text-rose-950 shadow-sm"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-rose-100 p-2 text-rose-700">
                <Ban className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-rose-900">
                  Transaction Blocked by Smart Contract (Plot #{blockedAlert.plotId} ·{" "}
                  {blockedAlert.surveyNumber})
                </h2>
                <p className="mt-1 text-sm text-rose-800">{blockedAlert.message}</p>
                {blockedAlert.reason && (
                  <p className="mt-2 inline-block rounded-md bg-rose-100 px-2.5 py-1 font-mono text-xs text-rose-900">
                    Contract revert: &quot;{blockedAlert.reason}&quot;
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBlockedAlert(null)}
              className="text-xs font-semibold text-rose-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* My Land Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">My Land</h2>
            <p className="text-sm text-slate-500">
              Plots currently owned by your wallet on the blockchain.
            </p>
          </div>
          <Badge variant="success">{myPlots.length} Owned</Badge>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : myPlots.length === 0 ? (
          <EmptyState
            icon={LandPlot}
            title="You do not currently own any registered plots"
            description="Plots registered to your email by the registrar, or incoming purchases approved by the registrar, will appear here."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {myPlots.map((plot) => {
              const status = getPlotDisplayStatus(plot);
              return (
                <Card key={plot.id} className="flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-emerald-700">
                          Plot #{plot.id}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">
                          {plot.surveyNumber}
                        </h3>
                      </div>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </div>

                    <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <span>{plot.location}</span>
                    </p>

                    <div className="mt-3 text-xs text-slate-500">
                      Area:{" "}
                      <span className="font-semibold text-slate-800">
                        {formatArea(plot.areaSqFt)}
                      </span>
                    </div>

                    {plot.pendingTransfer && (
                      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                        Pending sale to{" "}
                        <span className="font-semibold">{plot.pendingTransfer.buyerName}</span> for{" "}
                        <span className="font-semibold">
                          {formatCurrency(plot.pendingTransfer.price)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    <Button
                      size="sm"
                      variant={plot.pendingTransfer || plot.status === "UnderDispute" ? "secondary" : "primary"}
                      onClick={() => openTransferModal(plot)}
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      {plot.pendingTransfer ? "Test Second Sale" : "Propose Transfer"}
                    </Button>
                    <Link to={`/plot/${plot.id}`}>
                      <Button size="sm" variant="ghost">
                        View Record <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Incoming Transfers Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Incoming Transfers</h2>
            <p className="text-sm text-slate-500">
              Pending sales where you are listed as the buyer, awaiting registrar approval.
            </p>
          </div>
          <Badge variant="warning">{incoming.length} Pending</Badge>
        </div>

        {loading ? (
          <CardSkeleton />
        ) : incoming.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="No incoming transfers"
            description="When a current owner proposes transferring a plot to your email, it will appear here until the registrar approves it."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {incoming.map((plot) => (
              <Card key={plot.id} className="border-amber-200/80 bg-amber-50/25">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-amber-700">
                      Plot #{plot.id} · {plot.surveyNumber}
                    </span>
                    <h3 className="mt-0.5 text-base font-bold text-slate-900">
                      {plot.location}
                    </h3>
                  </div>
                  {plot.pendingTransfer?.buyerDecision === "accepted" ? (
                    <Badge variant="success">Accepted · Awaiting Registrar</Badge>
                  ) : plot.pendingTransfer?.buyerDecision === "declined" ? (
                    <Badge variant="danger">Declined by You</Badge>
                  ) : (
                    <Badge variant="warning">Awaiting Your Response</Badge>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">Seller</span>
                    <p className="font-semibold text-slate-900">
                      {plot.pendingTransfer.sellerName}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Agreed Price</span>
                    <p className="font-semibold text-slate-900">
                      {formatCurrency(plot.pendingTransfer.price)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Area</span>
                    <p className="font-semibold text-slate-900">{formatArea(plot.areaSqFt)}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Proposed On</span>
                    <p className="font-semibold text-slate-900">
                      {formatDate(plot.pendingTransfer.requestedAt)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-amber-200/70 pt-3">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={plot.pendingTransfer?.buyerDecision === "accepted"}
                    loading={decidingPlotId === plot.id}
                    onClick={() => handleBuyerDecision(plot.id, "accept")}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {plot.pendingTransfer?.buyerDecision === "accepted"
                      ? "Offer Accepted"
                      : "Accept Offer"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={plot.pendingTransfer?.buyerDecision === "declined"}
                    loading={decidingPlotId === plot.id}
                    onClick={() => handleBuyerDecision(plot.id, "decline")}
                  >
                    <X className="h-3.5 w-3.5" />
                    {plot.pendingTransfer?.buyerDecision === "declined"
                      ? "Declined"
                      : "Decline Offer"}
                  </Button>
                  <Link to={`/plot/${plot.id}`}>
                    <Button size="sm" variant="secondary">
                      Inspect Plot History <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Duplicate-Sale Guard Demo Helper */}
      {allPlots.length > 0 && (
        <Card className="border-slate-200 bg-slate-50/70">
          <CardHeader
            title="Smart-Contract Duplicate-Sale Guard Test"
            subtitle="Demonstrate how the blockchain rejects unauthorized or duplicate transfer attempts on any registered plot (e.g., trying to re-sell a plot you already sold)."
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Select
                label="Select Any Registered Plot"
                value={selectedOtherPlotId}
                onChange={(e) => setSelectedOtherPlotId(e.target.value)}
              >
                {allPlots.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    Plot #{p.id} — {p.surveyNumber} (Current Owner: {p.ownerName})
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                const chosen = allPlots.find((p) => String(p.id) === selectedOtherPlotId);
                if (chosen) openTransferModal(chosen);
              }}
            >
              <ShieldAlert className="h-4 w-4 text-rose-600" />
              Attempt Transfer on Selected Plot
            </Button>
          </div>
        </Card>
      )}

      {/* Two-step Propose Transfer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !submitting && setModalOpen(false)}
        title={
          step === 1
            ? `Propose Transfer — Plot #${targetPlot?.id || ""}`
            : "Confirm Blockchain Transfer Proposal"
        }
        subtitle={
          targetPlot
            ? `${targetPlot.surveyNumber} · ${targetPlot.location}`
            : ""
        }
      >
        {step === 1 ? (
          <form onSubmit={handleContinueToConfirm} className="space-y-4">
            <Input
              label="Buyer Email or Wallet Address"
              name="buyerEmail"
              type="text"
              placeholder="e.g. ravi@example.com or 0x3C44..."
              value={buyerEmail}
              onChange={(e) => setBuyerEmail(e.target.value)}
              hint="Enter a registered citizen email or Ethereum wallet address."
              required
            />

            <Input
              label="Sale Price (₹)"
              name="price"
              type="number"
              min="1"
              placeholder="e.g. 2500000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                Sale Deed Document (Optional)
              </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-600 hover:border-emerald-500">
                <Upload className="h-4 w-4 text-emerald-700" />
                <span>{deedFile ? deedFile.name : "Attach signed deed PDF / image / text"}</span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setDeedFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Review &amp; Confirm</Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <dl className="space-y-2">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Plot</dt>
                  <dd className="font-semibold text-slate-900">
                    #{targetPlot?.id} ({targetPlot?.surveyNumber})
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Buyer Email</dt>
                  <dd className="font-semibold text-slate-900">{buyerEmail}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Declared Price</dt>
                  <dd className="font-semibold text-slate-900">{formatCurrency(price)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Attached Deed</dt>
                  <dd className="font-medium text-slate-800">
                    {deedFile ? deedFile.name : "None (existing deed kept)"}
                  </dd>
                </div>
              </dl>
            </div>

            <p className="text-xs text-slate-500">
              Submitting will open <strong>MetaMask</strong> to sign{" "}
              <code className="font-mono">proposeTransfer</code> on the smart contract. The
              registrar must still approve the transfer before ownership moves.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" disabled={submitting} onClick={() => setStep(1)}>
                Back
              </Button>
              <Button loading={submitting} onClick={handleSubmitTransfer}>
                Submit On-Chain Proposal
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
