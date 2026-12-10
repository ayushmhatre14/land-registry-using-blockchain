const { extractRevertReason, toFriendlyRevertMessage } = require("./revertParser");

function isNetworkUnreachableError(err) {
  const networkCodes = new Set([
    "ECONNREFUSED",
    "ETIMEDOUT",
    "EHOSTUNREACH",
    "ENOTFOUND",
    "NETWORK_ERROR",
  ]);
  if (networkCodes.has(err.code) || networkCodes.has(err.cause?.code)) {
    return true;
  }
  if (Array.isArray(err.errors) && err.errors.some((e) => networkCodes.has(e.code))) {
    return true;
  }
  const msg = `${err.message || ""} ${err.shortMessage || ""}`;
  return /could not detect network|ECONNREFUSED|ETIMEDOUT|failed to fetch/i.test(msg);
}

/**
 * Centralized Express error handler that never exposes raw stack traces to clients
 * and converts Solidity revert reasons into readable messages.
 */
function errorHandler(err, req, res, _next) {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      error: `Uploaded file exceeds the maximum allowed size (${process.env.MAX_UPLOAD_MB || 5} MB).`,
    });
  }

  if (err.isOperational) {
    return res.status(err.statusCode || 400).json({
      error: err.message,
      ...err.details,
    });
  }

  const revertReason = extractRevertReason(err);
  if (revertReason) {
    return res.status(400).json({
      error: toFriendlyRevertMessage(revertReason),
      reason: revertReason,
      blocked: true,
    });
  }

  if (isNetworkUnreachableError(err)) {
    return res.status(503).json({
      error:
        "Blockchain node is unreachable. Start the Hardhat node (npx hardhat node) and ensure RPC_URL is correct.",
    });
  }

  if (err.code === "BAD_DATA" || err.message?.includes("could not decode result data")) {
    return res.status(503).json({
      error:
        "LandRegistry contract was not found on the current Hardhat node. Run 'npx hardhat run scripts/deploy.js --network localhost' and 'npm run seed'.",
    });
  }

  if (err.name === "ValidationError") {
    const firstMsg = Object.values(err.errors || {})[0]?.message || "Invalid input data.";
    return res.status(400).json({ error: firstMsg });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      error: "A record with this unique value already exists.",
    });
  }

  console.error("[Backend Error]", err.code || err.name, err.message);
  return res.status(500).json({
    error: "An unexpected server error occurred. Please try again.",
  });
}

module.exports = errorHandler;
