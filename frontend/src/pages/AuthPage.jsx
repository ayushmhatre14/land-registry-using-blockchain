import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { ShieldCheck, Lock, Sparkles, CheckCircle2, Eye, EyeOff, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button, Card, Input } from "../components/ui";

const DEMO_PASSWORD = "password123";

const DEMO_ACCOUNTS = [
  { label: "Registrar", email: "registrar@landchain.gov.demo", role: "Registrar" },
  { label: "Mr. Patil", email: "patil@example.com", role: "Citizen" },
  { label: "Ravi", email: "ravi@example.com", role: "Citizen" },
  { label: "Priya", email: "priya@example.com", role: "Citizen" },
];

function generateDemoCitizen() {
  const suffix = Math.floor(100 + Math.random() * 900);
  return {
    name: `Citizen Demo ${suffix}`,
    email: `citizen${suffix}@example.com`,
    password: DEMO_PASSWORD,
  };
}

export function AuthPage({ mode = "login" }) {
  const isRegister = mode === "register";
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState(DEMO_ACCOUNTS[0].email);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setErrorMsg("");
    if (isRegister) {
      const sample = generateDemoCitizen();
      setName(sample.name);
      setEmail(sample.email);
      setPassword(sample.password);
    } else {
      setName("");
      setEmail(DEMO_ACCOUNTS[0].email);
      setPassword(DEMO_PASSWORD);
    }
  }, [isRegister]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);

    try {
      const user = isRegister
        ? await register(name, email, password)
        : await login(email, password);

      toast.success(isRegister ? "Account created and wallet funded!" : `Welcome back, ${user.name}`);
      navigate(user.role === "registrar" ? "/registrar" : "/citizen");
    } catch (err) {
      setErrorMsg(err.message);
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(accountEmail) {
    setEmail(accountEmail);
    setPassword(DEMO_PASSWORD);
    setErrorMsg("");
  }

  function regenerateSampleCitizen() {
    const sample = generateDemoCitizen();
    setName(sample.name);
    setEmail(sample.email);
    setPassword(sample.password);
    setErrorMsg("");
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="grid overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg lg:grid-cols-2"
      >
        {/* Left Form Panel */}
        <div className="p-6 sm:p-10">
          <div className="mb-6">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-4 w-4" />
              {isRegister ? "Citizen Onboarding" : "Portal Sign In"}
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              {isRegister ? "Create a Citizen Account" : "Sign in to LandChain"}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {isRegister
                ? "Demo details are pre-filled automatically; a custodial wallet is created and funded on submit."
                : "Demo credentials are pre-filled automatically, or pick any seeded account below."}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="name" className="block text-sm font-medium text-slate-700">
                    Full Name
                  </label>
                  <button
                    type="button"
                    onClick={regenerateSampleCitizen}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-900"
                  >
                    <RefreshCw className="h-3 w-3" /> New demo identity
                  </button>
                </div>
                <Input
                  id="name"
                  name="name"
                  placeholder="e.g. Asha Deshmukh"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <Input
              label="Email Address"
              name="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder-slate-400 shadow-sm transition-colors focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              {isRegister ? "Register & Create Demo Wallet" : "Sign In"}
            </Button>
          </form>

          {!isRegister && (
            <Card padding="p-4" className="mt-6 bg-slate-50/80">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                  Auto-Fill Seeded Demo Accounts
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  pw: {DEMO_PASSWORD}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const active = email.toLowerCase() === acc.email.toLowerCase();
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => fillDemo(acc.email)}
                      className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-800"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold">
                        <span>{acc.label}</span>
                        <span className="text-[10px] font-medium text-slate-500">{acc.role}</span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                        {acc.email}
                      </p>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          <p className="mt-6 text-center text-sm text-slate-600">
            {isRegister ? (
              <>
                Already have an account?{" "}
                <Link to="/login" className="font-semibold text-emerald-700 hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New citizen buyer or owner?{" "}
                <Link to="/register" className="font-semibold text-emerald-700 hover:underline">
                  Create an account
                </Link>
              </>
            )}
          </p>
        </div>

        {/* Right Gradient Illustration Panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 p-8 text-white sm:p-10">
          <div>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <Lock className="h-6 w-6 text-emerald-200" />
            </div>
            <h2 className="mt-6 text-2xl font-bold leading-snug">
              Every transfer is verified by code and registrar oversight.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-emerald-100/85">
              LandChain uses an Ethereum smart contract to guarantee that only the current
              on-chain owner can propose a sale, and only one transfer can be pending at a time.
            </p>
          </div>

          <ul className="mt-8 space-y-3 text-sm text-emerald-50">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>Duplicate sales are blocked automatically on-chain.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>Sale deeds are hashed with Keccak-256 for public tamper detection.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>Demo shortcut: custodial wallets are managed by the backend (no MetaMask needed).</span>
            </li>
          </ul>
        </div>
      </motion.div>
    </div>
  );
}
