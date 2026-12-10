import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-emerald-700 text-white hover:bg-emerald-800 shadow-sm border border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-600",
  secondary:
    "bg-white text-slate-700 hover:bg-slate-50 border border-slate-300 shadow-sm",
  danger:
    "bg-rose-600 text-white hover:bg-rose-700 shadow-sm border border-rose-600",
  warning:
    "bg-amber-500 text-white hover:bg-amber-600 shadow-sm border border-amber-500",
  ghost:
    "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent",
};

const SIZES = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-5 py-2.5 text-sm",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}
