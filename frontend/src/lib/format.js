export function shortAddress(address) {
  if (!address) return "—";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function shortHash(hash) {
  if (!hash || /^0x0+$/.test(hash)) return "Not attached";
  return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
}

export function formatCurrency(amount) {
  if (amount === null || amount === undefined || Number(amount) === 0) {
    return "Initial Registration";
  }
  return `₹${Number(amount).toLocaleString("en-IN")}`;
}

export function formatArea(areaSqFt) {
  return `${Number(areaSqFt || 0).toLocaleString("en-IN")} sq. ft.`;
}

export function formatDate(isoString) {
  if (!isoString) return "—";
  return new Date(isoString).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getPlotDisplayStatus(plot) {
  if (!plot) return { label: "Unknown", variant: "neutral" };
  if (plot.status === "UnderDispute") {
    return { label: "Under Dispute", variant: "danger" };
  }
  if (plot.pendingTransfer) {
    return { label: "Transfer Pending", variant: "warning" };
  }
  return { label: "Active", variant: "success" };
}
