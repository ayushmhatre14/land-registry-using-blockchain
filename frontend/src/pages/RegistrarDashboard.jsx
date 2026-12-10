import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  ShieldCheck,
  Clock,
  ArrowRightLeft,
  Ban,
  PlusCircle,
  Upload,
  Check,
  X,
  AlertTriangle,
  ExternalLink,
  Activity,
} from "lucide-react";
import { apiRequest } from "../lib/api";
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
  StatCard,
  Table,
} from "../components/ui";

export function RegistrarDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Register new plot form
  const [surveyNumber, setSurveyNumber] = useState("");
  const [location, setLocation] = useState("");
  const [areaSqFt, setAreaSqFt] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [deedFile, setDeedFile] = useState(null);
  const [registering, setRegistering] = useState(false);

  // Approve / Reject confirmation modal
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'approve'|'reject', plot }
  const [actionLoading, setActionLoading] = useState(false);

  // Dispute toggling
  const [togglingId, setTogglingId] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest("/admin/dashboard");
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleRegisterPlot(e) {
    e.preventDefault();
    setRegistering(true);
    try {
      const formData = new FormData();
      formData.append("surveyNumber", surveyNumber.trim());
      formData.append("location", location.trim());
      formData.append("areaSqFt", String(Math.round(Number(areaSqFt))));
      formData.append("ownerEmail", ownerEmail.trim());
      if (deedFile) {
        formData.append("deed", deedFile);
      }

      const res = await apiRequest("/plots", {
        method: "POST",
        body: formData,
      });

      toast.success(`Plot #${res.plot.id} registered on blockchain!`);
      setSurveyNumber("");
      setLocation("");
      setAreaSqFt("");
      setOwnerEmail("");
      setDeedFile(null);
      await loadDashboard();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRegistering(false);
    }
  }

  async function handleConfirmTransferAction() {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      const { type, plot } = confirmAction;
      const endpoint = type === "approve" ? `/plots/${plot.id}/approve` : `/plots/${plot.id}/reject`;
      const res = await apiRequest(endpoint, { method: "POST" });
      toast.success(res.message);
      setConfirmAction(null);
      await loadDashboard();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleToggleDispute(plot) {
    const nextDispute = plot.status !== "UnderDispute";
    setTogglingId(plot.id);
    try {
      const res = await apiRequest(`/plots/${plot.id}/dispute`, {
        method: "POST",
        body: JSON.stringify({ underDispute: nextDispute }),
      });
      toast.success(res.message);
      await loadDashboard();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTogglingId(null);
    }
  }

  const pendingColumns = [
    {
      key: "surveyNumber",
      header: "Plot",
      render: (plot) => (
        <div>
          <Link
            to={`/plot/${plot.id}`}
            className="font-semibold text-emerald-800 hover:underline"
          >
            #{plot.id} · {plot.surveyNumber}
          </Link>
          <p className="text-xs text-slate-500">{plot.location}</p>
        </div>
      ),
    },
    {
      key: "parties",
      header: "Seller → Buyer",
      render: (plot) => (
        <div className="text-xs">
          <span className="font-semibold text-slate-800">
            {plot.pendingTransfer?.sellerName}
          </span>{" "}
          <span className="text-slate-400">→</span>{" "}
          <span className="font-semibold text-emerald-800">
            {plot.pendingTransfer?.buyerName}
          </span>
          {plot.status === "UnderDispute" && (
            <div className="mt-1">
              <Badge variant="danger">Under Dispute (Blocked)</Badge>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "price",
      header: "Price",
      render: (plot) => (
        <span className="font-medium text-slate-900">
          {formatCurrency(plot.pendingTransfer?.price)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Decision",
      render: (plot) => (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={plot.status === "UnderDispute"}
            onClick={() => setConfirmAction({ type: "approve", plot })}
          >
            <Check className="h-3.5 w-3.5" /> Approve
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => setConfirmAction({ type: "reject", plot })}
          >
            <X className="h-3.5 w-3.5" /> Reject
          </Button>
        </div>
      ),
    },
  ];

  const allPlotsColumns = [
    {
      key: "survey",
      header: "Plot / Survey",
      render: (plot) => (
        <div>
          <Link
            to={`/plot/${plot.id}`}
            className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
          >
            #{plot.id} · {plot.surveyNumber}
            <ExternalLink className="h-3 w-3" />
          </Link>
          <p className="text-xs text-slate-500">{plot.location}</p>
        </div>
      ),
    },
    {
      key: "owner",
      header: "Current Owner",
      render: (plot) => (
        <div>
          <p className="font-medium text-slate-900">{plot.ownerName}</p>
          <p className="font-mono text-[11px] text-slate-400">{shortAddress(plot.owner)}</p>
        </div>
      ),
    },
    {
      key: "area",
      header: "Area",
      render: (plot) => <span>{formatArea(plot.areaSqFt)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (plot) => {
        const st = getPlotDisplayStatus(plot);
        return <Badge variant={st.variant}>{st.label}</Badge>;
      },
    },
    {
      key: "dispute",
      header: "Dispute Control",
      render: (plot) => {
        const isDisputed = plot.status === "UnderDispute";
        return (
          <Button
            size="sm"
            variant={isDisputed ? "secondary" : "warning"}
            loading={togglingId === plot.id}
            onClick={() => handleToggleDispute(plot)}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {isDisputed ? "Clear Dispute" : "Mark Dispute"}
          </Button>
        );
      },
    },
  ];

  const blockedColumns = [
    {
      key: "plotId",
      header: "Plot",
      render: (item) => (
        <Link to={`/plot/${item.plotId}`} className="font-semibold text-rose-700 hover:underline">
          Plot #{item.plotId}
        </Link>
      ),
    },
    {
      key: "attemptedByName",
      header: "Attempted By",
      render: (item) => <span className="font-medium text-slate-900">{item.attemptedByName}</span>,
    },
    {
      key: "reason",
      header: "Smart-Contract Revert Reason",
      render: (item) => (
        <div>
          <Badge variant="danger">{item.reason}</Badge>
          {item.friendlyMessage && (
            <p className="mt-1 text-xs text-slate-600">{item.friendlyMessage}</p>
          )}
        </div>
      ),
    },
    {
      key: "timestamp",
      header: "Time",
      render: (item) => <span className="text-xs text-slate-500">{formatDate(item.timestamp)}</span>,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Registrar Administration Console
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Register land plots, approve or reject pending transfers, manage disputes, and monitor blocked fraud attempts.
          </p>
        </div>
        <Link to="/">
          <Button variant="secondary">View Public Explorer</Button>
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              title="Total Registered Plots"
              value={data?.totals?.totalPlots ?? 0}
              subtitle={`${data?.totals?.disputedPlots ?? 0} under dispute`}
              icon={ShieldCheck}
              tone="emerald"
            />
            <StatCard
              title="Pending Approvals"
              value={data?.totals?.pendingApprovals ?? 0}
              subtitle="Awaiting registrar sign-off"
              icon={Clock}
              tone="amber"
            />
            <StatCard
              title="Completed Transfers"
              value={data?.totals?.completedTransfers ?? 0}
              subtitle="Verified ownership changes"
              icon={ArrowRightLeft}
              tone="slate"
            />
            <StatCard
              title="Blocked Attempts"
              value={data?.totals?.blockedAttempts ?? 0}
              subtitle="Prevented duplicate/invalid sales"
              icon={Ban}
              tone="rose"
            />
          </>
        )}
      </div>

      {/* Register New Plot + Analytics Chart */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Register New Plot"
            subtitle="Anchor a plot on-chain with its initial owner and deed hash"
          />
          <form onSubmit={handleRegisterPlot} className="space-y-3.5">
            <Input
              label="Survey Number"
              name="surveyNumber"
              placeholder="e.g. SUR-MH-2026-205"
              value={surveyNumber}
              onChange={(e) => setSurveyNumber(e.target.value)}
              required
            />
            <Input
              label="Location"
              name="location"
              placeholder="e.g. Plot 44, Kothrud Enclave, Pune"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Area (sq. ft.)"
                name="areaSqFt"
                type="number"
                min="1"
                placeholder="2400"
                value={areaSqFt}
                onChange={(e) => setAreaSqFt(e.target.value)}
                required
              />
              <Input
                label="Owner Email"
                name="ownerEmail"
                type="email"
                placeholder="patil@example.com"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                Original Deed File (Optional)
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 hover:border-emerald-500">
                <Upload className="h-4 w-4 text-emerald-700" />
                <span className="truncate">
                  {deedFile ? deedFile.name : "Upload deed to store Keccak-256 hash on-chain"}
                </span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setDeedFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <Button type="submit" loading={registering} className="w-full">
              <PlusCircle className="h-4 w-4" /> Register Plot On-Chain
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader
            title="Registrations & Transfers Per Day"
            subtitle="Daily registry activity across the local blockchain"
          />
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.dailyStats || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="registrations"
                  name="Registrations"
                  fill="#047857"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="transfers"
                  name="Approved Transfers"
                  fill="#0d9488"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Pending Approvals */}
      <Card>
        <CardHeader
          title="Pending Transfer Approvals"
          subtitle="Approve or reject citizen-initiated transfer requests"
          action={<Badge variant="warning">{data?.pendingTransfers?.length || 0} Pending</Badge>}
        />
        <Table
          columns={pendingColumns}
          rows={data?.pendingTransfers || []}
          emptyState={
            <EmptyState
              icon={Clock}
              title="No pending transfers"
              description="All proposed land transfers have been reviewed."
            />
          }
        />
      </Card>

      {/* All Registered Plots + Dispute Toggle */}
      <Card>
        <CardHeader
          title="All Registered Plots & Dispute Management"
          subtitle="Toggle Under Dispute to freeze any transfers or approvals during legal review"
        />
        <Table
          columns={allPlotsColumns}
          rows={data?.allPlots || []}
          emptyState={
            <EmptyState
              icon={ShieldCheck}
              title="No plots registered yet"
              description="Use the Register New Plot form above to create the first on-chain record."
            />
          }
        />
      </Card>

      {/* Blocked Duplicate Attempts + Recent Activity Feed */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Blocked Duplicate & Invalid Sale Attempts"
            subtitle="Every revert triggered by smart-contract safeguards is logged here"
            action={<Badge variant="danger">{data?.blockedAttempts?.length || 0} Logged</Badge>}
          />
          <Table
            columns={blockedColumns}
            rows={data?.blockedAttempts || []}
            keyField="_id"
            emptyState={
              <EmptyState
                icon={Ban}
                title="No blocked attempts recorded"
                description="When a previous owner tries to re-sell a plot or double-propose, the blocked attempt appears here."
              />
            }
          />
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent Activity Feed"
            subtitle="Latest on-chain events and audit logs"
          />
          {!data?.recentActivity?.length ? (
            <EmptyState
              icon={Activity}
              title="No activity yet"
              description="Registrations, proposals, approvals, and blocks appear here."
            />
          ) : (
            <ul className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {data.recentActivity.map((act) => (
                <li
                  key={act._id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        act.type === "blocked"
                          ? "danger"
                          : act.type === "approved" || act.type === "registered"
                          ? "success"
                          : act.type === "dispute"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {act.type.toUpperCase()}
                    </Badge>
                    <span className="text-[11px] text-slate-400">{formatDate(act.timestamp)}</span>
                  </div>
                  <p className="mt-1.5 font-medium text-slate-800">{act.message}</p>
                  {act.txHash && (
                    <p className="mt-1 truncate font-mono text-[10px] text-slate-400">
                      tx: {act.txHash}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Confirmation Modal for Approve / Reject */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() => !actionLoading && setConfirmAction(null)}
        title={
          confirmAction?.type === "approve"
            ? "Confirm Transfer Approval"
            : "Confirm Transfer Rejection"
        }
        subtitle={
          confirmAction
            ? `Plot #${confirmAction.plot.id} (${confirmAction.plot.surveyNumber})`
            : ""
        }
      >
        {confirmAction && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-4 text-sm">
              <p>
                Seller:{" "}
                <span className="font-semibold">
                  {confirmAction.plot.pendingTransfer?.sellerName}
                </span>
              </p>
              <p className="mt-1">
                Buyer:{" "}
                <span className="font-semibold">
                  {confirmAction.plot.pendingTransfer?.buyerName}
                </span>
              </p>
              <p className="mt-1">
                Declared Price:{" "}
                <span className="font-semibold">
                  {formatCurrency(confirmAction.plot.pendingTransfer?.price)}
                </span>
              </p>
            </div>
            <p className="text-xs text-slate-600">
              {confirmAction.type === "approve"
                ? "Approving permanently updates the on-chain owner to the buyer and appends a new step to the plot's ownership timeline."
                : "Rejecting cancels the pending transfer request so the current owner retains ownership."}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={actionLoading}
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </Button>
              <Button
                variant={confirmAction.type === "approve" ? "primary" : "danger"}
                loading={actionLoading}
                onClick={handleConfirmTransferAction}
              >
                {confirmAction.type === "approve" ? "Approve On-Chain" : "Reject Transfer"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
