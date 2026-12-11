const express = require("express");
const { ethers } = require("ethers");
const ActivityLog = require("../models/ActivityLog");
const BlockedAttempt = require("../models/BlockedAttempt");
const { upload, getUploadedFile } = require("../middleware/upload");
const {
  fetchAllEnrichedPlots,
  getReadContract,
  hashBuffer,
  inspectTransaction,
  loadContractConfig,
} = require("../services/blockchain");
const { AppError } = require("../utils/revertParser");

const router = express.Router();

// GET /api/contract-info (exposes deployed LandRegistry address & ABI to MetaMask frontend)
router.get("/contract-info", (_req, res, next) => {
  try {
    const cfg = loadContractConfig();
    res.json({
      address: cfg.address,
      abi: cfg.abi,
      chainId: cfg.chainId || 31337,
      registrar: cfg.registrar,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/public/stats
router.get("/public/stats", async (_req, res, next) => {
  try {
    const [plots, completedTransfers, blockedAttempts] = await Promise.all([
      fetchAllEnrichedPlots(),
      ActivityLog.countDocuments({ type: "approved" }),
      BlockedAttempt.countDocuments(),
    ]);

    const activePlots = plots.filter((p) => p.status === "Active").length;
    const disputedPlots = plots.filter((p) => p.status === "UnderDispute").length;
    const pendingTransfers = plots.filter((p) => Boolean(p.pendingTransfer)).length;

    res.json({
      totalPlots: plots.length,
      activePlots,
      disputedPlots,
      pendingTransfers,
      completedTransfers,
      blockedAttempts,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/verify-document
router.post("/verify-document", upload.any(), async (req, res, next) => {
  try {
    const file = getUploadedFile(req);
    if (!file) {
      throw new AppError("Please upload a document file to verify.", 400);
    }

    const { plotId, surveyNumber } = req.body;
    if (!plotId && !surveyNumber) {
      throw new AppError("Provide either plotId or surveyNumber to verify against.", 400);
    }

    const contract = getReadContract();
    let plot;
    if (plotId && /^\d+$/.test(String(plotId).trim())) {
      plot = await contract.getPlot(Number(plotId));
    } else {
      const survey = String(surveyNumber || plotId).trim();
      plot = await contract.getPlotBySurvey(survey);
    }

    const computedHash = hashBuffer(file.buffer);
    const onChainHash = plot.documentHash;

    if (onChainHash === ethers.ZeroHash) {
      return res.json({
        match: false,
        computedHash,
        onChainHash,
        plotId: Number(plot.id),
        surveyNumber: plot.surveyNumber,
        fileName: file.originalname,
        message: "No deed hash has been recorded on-chain for this plot yet.",
      });
    }

    const match = computedHash.toLowerCase() === onChainHash.toLowerCase();

    res.json({
      match,
      computedHash,
      onChainHash,
      plotId: Number(plot.id),
      surveyNumber: plot.surveyNumber,
      fileName: file.originalname,
      message: match
        ? "Document verified: file hash exactly matches the tamper-proof on-chain record."
        : "Mismatch detected: this file does not match the on-chain document hash.",
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/transactions/:hash
router.get("/transactions/:hash", async (req, res, next) => {
  try {
    const details = await inspectTransaction(req.params.hash);
    res.json({ transaction: details });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
