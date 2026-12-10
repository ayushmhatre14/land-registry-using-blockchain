const express = require("express");
const { ethers } = require("ethers");
const User = require("../models/User");
const PlotMeta = require("../models/PlotMeta");
const ActivityLog = require("../models/ActivityLog");
const BlockedAttempt = require("../models/BlockedAttempt");
const { authenticate, requireRole } = require("../middleware/auth");
const { upload, getUploadedFile } = require("../middleware/upload");
const { saveUploadedFile, generatePlotQr } = require("../utils/fileStorage");
const {
  fetchAllEnrichedPlots,
  fetchEnrichedPlot,
  fetchEnrichedPlotWithHistory,
  getReadContract,
  getRegistrarWallet,
  getUserWallet,
  getWriteContract,
  hashBuffer,
} = require("../services/blockchain");
const {
  AppError,
  extractRevertReason,
  toFriendlyRevertMessage,
} = require("../utils/revertParser");

const router = express.Router();

// GET /api/plots?q=&surveyNumber=&location=&owner=
router.get("/", async (req, res, next) => {
  try {
    const { q, surveyNumber, location, owner } = req.query;
    let plots = await fetchAllEnrichedPlots();

    if (q && q.trim()) {
      const term = q.trim().toLowerCase();
      plots = plots.filter(
        (p) =>
          String(p.id) === term ||
          p.surveyNumber.toLowerCase().includes(term) ||
          p.location.toLowerCase().includes(term) ||
          p.ownerName.toLowerCase().includes(term) ||
          p.owner.toLowerCase().includes(term)
      );
    }

    if (surveyNumber && surveyNumber.trim()) {
      const term = surveyNumber.trim().toLowerCase();
      plots = plots.filter((p) => p.surveyNumber.toLowerCase().includes(term));
    }

    if (location && location.trim()) {
      const term = location.trim().toLowerCase();
      plots = plots.filter((p) => p.location.toLowerCase().includes(term));
    }

    if (owner && owner.trim()) {
      const term = owner.trim().toLowerCase();
      plots = plots.filter(
        (p) => p.ownerName.toLowerCase().includes(term) || p.owner.toLowerCase().includes(term)
      );
    }

    res.json({ plots });
  } catch (err) {
    next(err);
  }
});

// GET /api/plots/:id (supports numeric plot ID or survey number lookup)
router.get("/:id", async (req, res, next) => {
  try {
    const rawId = req.params.id.trim();
    let numericId;

    if (/^\d+$/.test(rawId)) {
      numericId = Number(rawId);
    } else {
      const contract = getReadContract();
      const plot = await contract.getPlotBySurvey(rawId);
      numericId = Number(plot.id);
    }

    const [plotDetails, activity] = await Promise.all([
      fetchEnrichedPlotWithHistory(numericId),
      ActivityLog.find({ plotId: numericId }).sort({ timestamp: -1 }).limit(15).lean(),
    ]);

    res.json({ plot: plotDetails, activity });
  } catch (err) {
    next(err);
  }
});

// POST /api/plots (registrar only)
router.post("/", authenticate, requireRole("registrar"), upload.any(), async (req, res, next) => {
  try {
    const { surveyNumber, location, areaSqFt, ownerEmail } = req.body;
    const file = getUploadedFile(req);

    if (!surveyNumber || !surveyNumber.trim()) {
      throw new AppError("Survey number is required.", 400);
    }
    if (!location || !location.trim()) {
      throw new AppError("Location is required.", 400);
    }
    const parsedArea = Number(areaSqFt);
    if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
      throw new AppError("Area (sq. ft.) must be a positive number.", 400);
    }
    if (!ownerEmail || !ownerEmail.trim()) {
      throw new AppError("Owner email is required.", 400);
    }

    const ownerUser = await User.findOne({ email: ownerEmail.trim().toLowerCase() }).lean();
    if (!ownerUser) {
      throw new AppError(`No registered user found with email "${ownerEmail}".`, 404);
    }

    const documentHash = file ? hashBuffer(file.buffer) : ethers.ZeroHash;
    const registrarWallet = getRegistrarWallet();
    const contract = getWriteContract(registrarWallet);

    const tx = await contract.registerPlot(
      surveyNumber.trim(),
      location.trim(),
      BigInt(Math.round(parsedArea)),
      ownerUser.walletAddress,
      documentHash
    );
    const receipt = await tx.wait();

    // Parse PlotRegistered event from receipt to determine the assigned plotId
    let plotId = null;
    for (const log of receipt.logs) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed && parsed.name === "PlotRegistered") {
          plotId = Number(parsed.args.plotId);
          break;
        }
      } catch {
        // Ignore unrelated logs
      }
    }
    if (!plotId) {
      plotId = Number(await contract.totalPlots());
    }

    const savedFile = saveUploadedFile(file, `plot-${plotId}`);
    const qrDataUrl = await generatePlotQr(plotId);

    await PlotMeta.findOneAndUpdate(
      { plotId },
      {
        plotId,
        surveyNumber: surveyNumber.trim(),
        ownerName: ownerUser.name,
        documentFilePath: savedFile.filePath,
        documentOriginalName: savedFile.originalName,
        qrDataUrl,
      },
      { upsert: true, new: true }
    );

    await ActivityLog.create({
      type: "registered",
      plotId,
      actorName: req.user.name,
      actorRole: req.user.role,
      txHash: receipt.hash,
      message: `Registered plot ${surveyNumber.trim()} (${Math.round(parsedArea)} sq.ft.) for ${ownerUser.name}`,
    });

    const plot = await fetchEnrichedPlot(plotId);
    res.status(201).json({
      message: "Plot registered on the blockchain.",
      txHash: receipt.hash,
      plot,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/plots/:id/transfer (citizen proposes transfer; logs BlockedAttempt if contract reverts)
router.post("/:id/transfer", authenticate, upload.any(), async (req, res, next) => {
  const plotId = Number(req.params.id);
  try {
    if (!Number.isInteger(plotId) || plotId <= 0) {
      throw new AppError("Invalid plot ID.", 400);
    }

    const { buyerEmail, price } = req.body;
    const file = getUploadedFile(req);

    if (!buyerEmail || !buyerEmail.trim()) {
      throw new AppError("Buyer email is required.", 400);
    }

    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      throw new AppError("Sale price must be a positive number.", 400);
    }

    const buyer = await User.findOne({ email: buyerEmail.trim().toLowerCase() }).lean();
    if (!buyer) {
      throw new AppError(`No registered user found with email "${buyerEmail}".`, 404);
    }

    const sellerDoc = await User.findById(req.user.id).lean();
    if (!sellerDoc) {
      throw new AppError("User account not found.", 404);
    }

    const docHash = file ? hashBuffer(file.buffer) : ethers.ZeroHash;
    const sellerWallet = getUserWallet(sellerDoc.encryptedOrDemoPrivateKey);
    const contract = getWriteContract(sellerWallet);

    const tx = await contract.proposeTransfer(
      plotId,
      buyer.walletAddress,
      BigInt(Math.round(parsedPrice)),
      docHash
    );
    const receipt = await tx.wait();

    if (file) {
      saveUploadedFile(file, `transfer-${plotId}`);
    }

    await ActivityLog.create({
      type: "proposed",
      plotId,
      actorName: req.user.name,
      actorRole: req.user.role,
      txHash: receipt.hash,
      message: `${req.user.name} proposed transfer of Plot #${plotId} to ${buyer.name} for ₹${Math.round(parsedPrice).toLocaleString("en-IN")}`,
    });

    const plot = await fetchEnrichedPlot(plotId);
    res.json({
      message: "Transfer proposed and awaiting registrar approval.",
      txHash: receipt.hash,
      plot,
    });
  } catch (err) {
    const revertReason = extractRevertReason(err);
    if (revertReason) {
      const friendlyMessage = toFriendlyRevertMessage(revertReason);
      await BlockedAttempt.create({
        plotId: Number.isInteger(plotId) && plotId > 0 ? plotId : 0,
        attemptedByName: req.user.name,
        reason: revertReason,
        friendlyMessage,
      });
      await ActivityLog.create({
        type: "blocked",
        plotId: Number.isInteger(plotId) && plotId > 0 ? plotId : 0,
        actorName: req.user.name,
        actorRole: req.user.role,
        txHash: "",
        message: `Blocked transfer attempt on Plot #${plotId} by ${req.user.name}: ${revertReason}`,
      });
      return res.status(400).json({
        error: friendlyMessage,
        reason: revertReason,
        blocked: true,
      });
    }
    return next(err);
  }
});

// POST /api/plots/:id/approve (registrar only)
router.post("/:id/approve", authenticate, requireRole("registrar"), async (req, res, next) => {
  try {
    const plotId = Number(req.params.id);
    if (!Number.isInteger(plotId) || plotId <= 0) {
      throw new AppError("Invalid plot ID.", 400);
    }

    const beforePlot = await fetchEnrichedPlot(plotId);
    const registrarWallet = getRegistrarWallet();
    const contract = getWriteContract(registrarWallet);

    const tx = await contract.approveTransfer(plotId);
    const receipt = await tx.wait();

    const afterPlot = await fetchEnrichedPlot(plotId);
    await PlotMeta.findOneAndUpdate(
      { plotId },
      { ownerName: afterPlot.ownerName }
    );

    await ActivityLog.create({
      type: "approved",
      plotId,
      actorName: req.user.name,
      actorRole: req.user.role,
      txHash: receipt.hash,
      message: `Approved transfer of Plot #${plotId} (${afterPlot.surveyNumber}) from ${beforePlot.ownerName} to ${afterPlot.ownerName}`,
    });

    res.json({
      message: "Transfer approved and ownership updated on-chain.",
      txHash: receipt.hash,
      plot: afterPlot,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/plots/:id/reject (registrar or seller)
router.post("/:id/reject", authenticate, async (req, res, next) => {
  try {
    const plotId = Number(req.params.id);
    if (!Number.isInteger(plotId) || plotId <= 0) {
      throw new AppError("Invalid plot ID.", 400);
    }

    let wallet;
    if (req.user.role === "registrar") {
      wallet = getRegistrarWallet();
    } else {
      const userDoc = await User.findById(req.user.id).lean();
      wallet = getUserWallet(userDoc.encryptedOrDemoPrivateKey);
    }

    const contract = getWriteContract(wallet);
    const tx = await contract.rejectTransfer(plotId);
    const receipt = await tx.wait();

    const plot = await fetchEnrichedPlot(plotId);
    await ActivityLog.create({
      type: "rejected",
      plotId,
      actorName: req.user.name,
      actorRole: req.user.role,
      txHash: receipt.hash,
      message: `Rejected pending transfer for Plot #${plotId} (${plot.surveyNumber})`,
    });

    res.json({
      message: "Pending transfer rejected.",
      txHash: receipt.hash,
      plot,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/plots/:id/dispute (registrar only)
router.post("/:id/dispute", authenticate, requireRole("registrar"), async (req, res, next) => {
  try {
    const plotId = Number(req.params.id);
    if (!Number.isInteger(plotId) || plotId <= 0) {
      throw new AppError("Invalid plot ID.", 400);
    }

    const { underDispute } = req.body;
    if (typeof underDispute !== "boolean") {
      throw new AppError("underDispute must be a boolean value.", 400);
    }

    const registrarWallet = getRegistrarWallet();
    const contract = getWriteContract(registrarWallet);

    const tx = await contract.setDisputeStatus(plotId, underDispute);
    const receipt = await tx.wait();

    const plot = await fetchEnrichedPlot(plotId);
    await ActivityLog.create({
      type: "dispute",
      plotId,
      actorName: req.user.name,
      actorRole: req.user.role,
      txHash: receipt.hash,
      message: underDispute
        ? `Marked Plot #${plotId} (${plot.surveyNumber}) as Under Dispute`
        : `Cleared dispute on Plot #${plotId} (${plot.surveyNumber})`,
    });

    res.json({
      message: underDispute ? "Plot marked Under Dispute." : "Dispute cleared; plot is Active.",
      txHash: receipt.hash,
      plot,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
