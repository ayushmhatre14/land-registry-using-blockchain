import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  ShieldCheck,
  Lock,
  Sparkles,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
  Wallet,
  Network,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ensureNetwork } from "../lib/metamask";
import { Button, Card, Input } from "../components/ui";

const DEMO_PASSWORD = "password123";

const DEMO_ACCOUNTS = [
  {
    label: "Registrar",
    email: "registrar@landchain.gov.demo",
    role: "Registrar",
    address: "0xf39F...2266",
  },
  {
    label: "Mr. Patil",
    email: "patil@example.com",
    role: "Citizen",
    address: "0x7099...79C8",
  },
  {
    label: "Ravi",
    email: "ravi@example.com",
    role: "Citizen",
    address: "0x3C44...93BC",
  },
  {
    label: "Priya",
    email: "priya@example.com",
    role: "Citizen",
    address: "0x90F7...b906",
  },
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
  const { login, register, loginWithMetaMask, metamaskInstalled, metamaskAddress } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState(DEMO_ACCOUNTS[0].email);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mmLoading, setMmLoading] = useState(false);
  const [pendingMmAddress, setPendingMmAddress] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setErrorMsg("");
    setPendingMmAddress("");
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

  async function handleMetaMaskAuth(chooseAccount = false) {
    setErrorMsg("");
    setMmLoading(true);
    try {
      const result = await loginWithMetaMask(
        isRegister || pendingMmAddress ? { name, email } : null,
        { chooseAccount }
      );

      if (result.needsRegistration) {
        setPendingMmAddress(result.address);
        if (!name) setName(`Citizen ${result.address.slice(0, 6)}`);
        if (!email || email.includes("landchain.gov.demo") || email.includes("patil@")) {
          setEmail(`wallet.${result.address.slice(2, 8).toLowerCase()}@example.com`);
        }
        toast("Wallet connected! Enter your name and email to finish onboarding.");
        return;
      }

      toast.success(`Signed in with MetaMask as ${result.user.name}`);
      navigate(result.user.role === "registrar" ? "/registrar" : "/citizen");
    } catch (err) {
      setErrorMsg(err.message);
      toast.error(err.message);
    } finally {
      setMmLoading(false);
    }
  }

  async function handleAddHardhatNetwork() {
    try {
      await ensureNetwork(31337);
      toast.success("MetaMask switched to Hardhat Localhost (Chain ID 31337)!");
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);

    try {
      if (pendingMmAddress) {
        await handleMetaMaskAuth();
        return;
      }

      const user = isRegister
        ? await register(name, email, password)
        : await login(email, password);

      toast.success(
        isRegister ? "Account created and wallet funded!" : `Welcome back, ${user.name}`
      );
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
              {pendingMmAddress
                ? "Complete MetaMask Registration"
                : isRegister
                ? "Create a Citizen Account"
                : "Sign in to LandChain"}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {pendingMmAddress
                ? `Connected wallet ${pendingMmAddress.slice(0, 6)}...${pendingMmAddress.slice(
                    -4
                  )}. Provide your name and email to register on-chain.`
                : isRegister
                ? "Connect MetaMask to register with your own non-custodial wallet, or use the quick demo form."
                : "Sign in with MetaMask to sign blockchain transactions directly in your browser."}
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

          {/* MetaMask Primary Action */}
          <div className="mb-6 space-y-2.5">
            <Button
              type="button"
              size="lg"
              loading={mmLoading}
              disabled={!metamaskInstalled}
              onClick={() => handleMetaMaskAuth(false)}
              className="w-full bg-amber-600 text-white hover:bg-amber-700 border-amber-600"
            >
              <Wallet className="h-4 w-4" />
              {pendingMmAddress
                ? "Sign Message & Finish MetaMask Onboarding"
                : isRegister
                ? "Connect & Register with MetaMask"
                : metamaskAddress
                ? `Sign in with MetaMask (${metamaskAddress.slice(0, 6)}...${metamaskAddress.slice(-4)})`
                : "Sign in with MetaMask"}
            </Button>

            {metamaskInstalled && !pendingMmAddress && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={mmLoading}
                onClick={() => handleMetaMaskAuth(true)}
                className="w-full"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Choose / Connect a Different MetaMask Account
              </Button>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {metamaskInstalled
                  ? metamaskAddress
                    ? `Active wallet: ${metamaskAddress.slice(0, 6)}...${metamaskAddress.slice(-4)}`
                    : "MetaMask detected — click above to connect"
                  : "MetaMask not detected — install extension to sign in browser"}
              </span>
              {metamaskInstalled && (
                <button
                  type="button"
                  onClick={handleAddHardhatNetwork}
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  <Network className="h-3.5 w-3.5" /> Add Hardhat Network (31337)
                </button>
              )}
            </div>
          </div>

          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2.5 font-medium text-slate-400">
                {pendingMmAddress ? "Profile details for your wallet" : "Or use email & password"}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {(isRegister || pendingMmAddress) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="name" className="block text-sm font-medium text-slate-700">
                    Full Name
                  </label>
                  {!pendingMmAddress && (
                    <button
                      type="button"
                      onClick={regenerateSampleCitizen}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-900"
                    >
                      <RefreshCw className="h-3 w-3" /> New demo identity
                    </button>
                  )}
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

            {!pendingMmAddress && (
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
            )}

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              {pendingMmAddress
                ? "Complete MetaMask Registration"
                : isRegister
                ? "Register & Create Demo Wallet"
                : "Sign In with Email"}
            </Button>
          </form>

          {!isRegister && !pendingMmAddress && (
            <Card padding="p-4" className="mt-6 bg-slate-50/80">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                  Seeded Accounts (match Hardhat #0–#3 in MetaMask)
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
                        <span className="font-mono text-[10px] font-medium text-slate-500">
                          {acc.address}
                        </span>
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
              Non-custodial signing directly from your MetaMask wallet.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-emerald-100/85">
              Every plot registration, transfer proposal, approval, and dispute toggle is signed
              directly by your MetaMask wallet and verified on-chain by the LandRegistry smart
              contract.
            </p>
          </div>

          <div className="mt-8 space-y-4">
            <div className="rounded-xl border border-white/15 bg-white/10 p-4 text-xs">
              <p className="font-semibold text-emerald-200">Hardhat MetaMask Network Settings</p>
              <p className="mt-1 text-emerald-50/90">
                RPC URL: <code className="font-mono">http://127.0.0.1:8545</code> · Chain ID:{" "}
                <code className="font-mono">31337</code> · Currency:{" "}
                <code className="font-mono">ETH</code>
              </p>
            </div>

            <ul className="space-y-3 text-sm text-emerald-50">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>Import Hardhat Account #0 for Registrar, #1–#3 for seeded citizens.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>Duplicate sales are blocked automatically on-chain by msg.sender checks.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>Sale deeds are hashed in-browser with Keccak-256 before MetaMask confirms.</span>
              </li>
            </ul>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
