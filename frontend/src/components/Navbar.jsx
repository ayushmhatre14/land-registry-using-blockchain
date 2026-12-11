import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ShieldCheck, LogOut, LayoutDashboard, Search, LogIn, Wallet, AlertTriangle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Badge, Button } from "./ui";

export function Navbar() {
  const { user, logout, metamaskAddress, walletMismatch, loginWithMetaMask } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const dashboardPath = user?.role === "registrar" ? "/registrar" : "/citizen";

  function handleLogout() {
    logout();
    navigate("/");
  }

  async function handleSwitchAccount() {
    try {
      const res = await loginWithMetaMask();
      if (res.needsRegistration) {
        toast("This MetaMask wallet is not registered yet. Complete registration.");
        navigate("/register");
        return;
      }
      toast.success(`Switched to ${res.user.name}`);
      navigate(res.user.role === "registrar" ? "/registrar" : "/citizen");
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <header className="print:hidden sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              LandChain
            </span>
            <span className="hidden text-xs font-medium text-slate-500 sm:block">
              Blockchain Land Registry
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
              location.pathname === "/"
                ? "bg-emerald-50 text-emerald-800"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Search className="h-4 w-4" />
            <span className="hidden sm:inline">Public Explorer</span>
          </Link>

          {user ? (
            <>
              <Link
                to={dashboardPath}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  location.pathname === dashboardPath
                    ? "bg-emerald-50 text-emerald-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>Dashboard</span>
              </Link>

              {walletMismatch && (
                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  title={`MetaMask is currently on ${metamaskAddress}. Click to sign in with active MetaMask wallet.`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span className="hidden lg:inline">Sync MetaMask Account</span>
                </button>
              )}

              <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 md:flex">
                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-900">{user.name}</p>
                  <p className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                    <Wallet className="h-3 w-3 text-emerald-700" />
                    {user.walletAddress.slice(0, 6)}...{user.walletAddress.slice(-4)}
                  </p>
                </div>
                <Badge variant={user.role === "registrar" ? "info" : "success"}>
                  {user.role === "registrar" ? "Registrar" : "Citizen"}
                </Badge>
              </div>

              <Button variant="ghost" size="sm" onClick={handleLogout} title="Log out">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Logout</span>
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login">
                <Button variant="secondary" size="sm">
                  <LogIn className="h-4 w-4" />
                  <span>Login</span>
                </Button>
              </Link>
              <Link to="/register" className="hidden sm:block">
                <Button size="sm">Register</Button>
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
