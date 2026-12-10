class AppError extends Error {
  constructor(message, statusCode = 400, details = {}) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }
}

const FRIENDLY_REVERT_MAP = {
  "Only current owner":
    "Blocked: only the current owner can sell this plot. This looks like a duplicate sale attempt.",
  "Transfer already pending":
    "Blocked: a transfer is already pending for this plot. Wait for the registrar to approve or reject it first.",
  "Plot is under dispute":
    "Blocked: this plot is currently marked Under Dispute and cannot be transferred or approved.",
  "Survey number already registered":
    "Blocked: a plot with this survey number is already registered on the blockchain.",
  "Buyer cannot be current owner":
    "Blocked: the buyer cannot be the same account as the current owner.",
  "Invalid buyer address":
    "Blocked: the buyer wallet address is invalid.",
  "Invalid owner address":
    "Blocked: the owner wallet address is invalid.",
  "No pending transfer":
    "There is no pending transfer request for this plot.",
  "Plot does not exist":
    "Plot not found on the blockchain.",
  "Only registrar allowed":
    "Only the government registrar is authorized to perform this action.",
  "Only registrar or seller allowed":
    "Only the registrar or the current seller can reject this transfer request.",
  "Survey number required":
    "Survey number is required.",
  "Location required":
    "Plot location is required.",
  "Area must be greater than zero":
    "Plot area must be greater than zero.",
};

/**
 * Extracts a clean Solidity revert reason string from an ethers v6 error object.
 */
function extractRevertReason(err) {
  if (!err) return "";

  if (typeof err.reason === "string" && err.reason.trim()) {
    return err.reason.trim();
  }

  const candidates = [
    err.shortMessage,
    err.info?.error?.message,
    err.error?.message,
    err.message,
  ].filter(Boolean);

  for (const text of candidates) {
    const quotedMatch = text.match(/reverted with reason string ['"]([^'"]+)['"]/i);
    if (quotedMatch) return quotedMatch[1];

    const customMatch = text.match(/execution reverted:\s*([^(\n]+)/i);
    if (customMatch) return customMatch[1].replace(/['"]/g, "").trim();
  }

  return "";
}

function toFriendlyRevertMessage(reason) {
  if (!reason) {
    return "The blockchain rejected this transaction. Please verify plot status and ownership.";
  }
  return FRIENDLY_REVERT_MAP[reason] || `Blocked by smart contract: ${reason}`;
}

module.exports = {
  AppError,
  extractRevertReason,
  toFriendlyRevertMessage,
};
