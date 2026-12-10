const BADGE_STYLES = {
  success: "bg-emerald-50 text-emerald-800 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-rose-50 text-rose-800 border-rose-200",
  info: "bg-teal-50 text-teal-800 border-teal-200",
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
};

export function Badge({ children, variant = "neutral", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        BADGE_STYLES[variant] || BADGE_STYLES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
