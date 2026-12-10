import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Search,
  ShieldCheck,
  FileCheck2,
  ArrowRightLeft,
  LockKeyhole,
  Ban,
  MapPin,
  ArrowRight,
  Building2,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { formatArea, getPlotDisplayStatus, shortAddress } from "../lib/format";
import { Badge, Button, Card, CardSkeleton, EmptyState, StatCard } from "../components/ui";
import { useAuth } from "../context/AuthContext";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Registrar Anchors Plot",
    description:
      "The government registrar verifies and registers the plot once with its survey number and sale deed hash on-chain.",
    icon: Building2,
  },
  {
    step: "02",
    title: "Owner Proposes Transfer",
    description:
      "Only the current on-chain owner can initiate a sale. Any second sale while pending or after transfer is automatically blocked.",
    icon: ArrowRightLeft,
  },
  {
    step: "03",
    title: "Public Audit & Deed Check",
    description:
      "Anyone can inspect the immutable ownership timeline or upload a deed file to verify its hash against the blockchain.",
    icon: FileCheck2,
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [stats, setStats] = useState(null);
  const [plots, setPlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      try {
        const [statsRes, plotsRes] = await Promise.all([
          apiRequest("/public/stats"),
          apiRequest("/plots"),
        ]);
        if (!active) return;
        setStats(statsRes);
        setPlots(plotsRes.plots || []);
      } catch {
        // Keep graceful empty state if backend/node is offline
      } finally {
        if (active) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      active = false;
    };
  }, []);

  async function handleSearch(e) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setSearching(true);
      try {
        const res = await apiRequest("/plots");
        setPlots(res.plots || []);
      } finally {
        setSearching(false);
      }
      return;
    }

    // If exact numeric plot ID matches or single exact survey match, filter or navigate
    if (/^\d+$/.test(trimmed)) {
      navigate(`/plot/${trimmed}`);
      return;
    }

    setSearching(true);
    try {
      const res = await apiRequest(`/plots?q=${encodeURIComponent(trimmed)}`);
      const results = res.plots || [];
      if (
        results.length === 1 &&
        results[0].surveyNumber.toLowerCase() === trimmed.toLowerCase()
      ) {
        navigate(`/plot/${results[0].id}`);
        return;
      }
      setPlots(results);
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-14 pb-10">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-emerald-900/10 bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="max-w-3xl"
          >
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-800/60 px-3 py-1 text-xs font-medium text-emerald-100">
              <LockKeyhole className="h-3.5 w-3.5" />
              Tamper-Proof Land Registry & Duplicate-Sale Prevention
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
              Verify land ownership before you buy.
            </h1>
            <p className="mt-4 max-w-2xl text-base text-emerald-100/90 sm:text-lg">
              Every plot on LandChain has a single source of truth on the blockchain. Once sold,
              the previous owner can never sell the same plot twice.
            </p>

            {/* Search bar */}
            <form onSubmit={handleSearch} className="mt-8 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter Survey Number (e.g. SUR-MH-2026-101) or Plot ID (e.g. 1)"
                  aria-label="Search by survey number or plot ID"
                  className="w-full rounded-xl border border-white/20 bg-white py-3.5 pl-11 pr-4 text-sm text-slate-900 placeholder-slate-400 shadow-lg focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
              <Button
                type="submit"
                size="lg"
                loading={searching}
                className="bg-emerald-500 px-6 py-3.5 text-slate-950 hover:bg-emerald-400 border-emerald-500 font-semibold"
              >
                Search Registry
              </Button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-emerald-100/80">
              <span>No login required to verify plots or deeds.</span>
              {!user ? (
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1 font-semibold text-white underline decoration-emerald-400 underline-offset-4 hover:text-emerald-200"
                >
                  Log in as Citizen or Registrar <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <Link
                  to={user.role === "registrar" ? "/registrar" : "/citizen"}
                  className="inline-flex items-center gap-1 font-semibold text-white underline decoration-emerald-400 underline-offset-4 hover:text-emerald-200"
                >
                  Open My {user.role === "registrar" ? "Registrar" : "Citizen"} Dashboard{" "}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Live Stats */}
      <section className="mx-auto -mt-20 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-3">
          {loading ? (
            <>
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </>
          ) : (
            <>
              <StatCard
                title="Registered Plots"
                value={stats?.totalPlots ?? 0}
                subtitle={`${stats?.activePlots ?? 0} active · ${stats?.disputedPlots ?? 0} under dispute`}
                icon={ShieldCheck}
                tone="emerald"
              />
              <StatCard
                title="Completed Transfers"
                value={stats?.completedTransfers ?? 0}
                subtitle={`${stats?.pendingTransfers ?? 0} transfer(s) pending approval`}
                icon={ArrowRightLeft}
                tone="slate"
              />
              <StatCard
                title="Blocked Duplicate Attempts"
                value={stats?.blockedAttempts ?? 0}
                subtitle="Rejected automatically by smart contract"
                icon={Ban}
                tone="rose"
              />
            </>
          )}
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900">How LandChain Prevents Fraud</h2>
          <p className="mt-1 text-sm text-slate-600">
            Three simple safeguards enforced directly on the blockchain.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.step} className="relative overflow-hidden">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold tracking-widest text-slate-300">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Public Plot Explorer */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Public Land Registry</h2>
            <p className="mt-1 text-sm text-slate-600">
              Select any plot to view its verified owner, QR record, history timeline, and deed check.
            </p>
          </div>
          {!user && (
            <Link to="/login">
              <Button variant="secondary">Sign in to Manage Plots</Button>
            </Link>
          )}
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : plots.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching plots found"
            description="Try clearing your search filter or check that the backend and Hardhat node are running."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {plots.map((plot) => {
              const status = getPlotDisplayStatus(plot);
              return (
                <Link key={plot.id} to={`/plot/${plot.id}`} className="group block">
                  <Card className="h-full transition-all duration-150 group-hover:border-emerald-300 group-hover:shadow-md">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-emerald-700">
                          Plot #{plot.id}
                        </span>
                        <h3 className="mt-0.5 text-base font-bold text-slate-900 group-hover:text-emerald-800">
                          {plot.surveyNumber}
                        </h3>
                      </div>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </div>

                    <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <span>{plot.location}</span>
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                      <div>
                        <span className="block text-slate-400">Current Owner</span>
                        <span className="font-semibold text-slate-800">{plot.ownerName}</span>
                        <span className="block font-mono text-[11px] text-slate-400">
                          {shortAddress(plot.owner)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-400">Registered Area</span>
                        <span className="font-semibold text-slate-800">
                          {formatArea(plot.areaSqFt)}
                        </span>
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
