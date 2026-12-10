const express = require("express");
const User = require("../models/User");
const ActivityLog = require("../models/ActivityLog");
const BlockedAttempt = require("../models/BlockedAttempt");
const { authenticate, requireRole } = require("../middleware/auth");
const { fetchAllEnrichedPlots } = require("../services/blockchain");

const router = express.Router();

// GET /api/admin/dashboard (registrar only)
router.get("/dashboard", authenticate, requireRole("registrar"), async (_req, res, next) => {
  try {
    const [allPlots, completedTransfers, recentActivity, blockedAttempts, registeredUsers, chartLogs] =
      await Promise.all([
        fetchAllEnrichedPlots(),
        ActivityLog.countDocuments({ type: "approved" }),
        ActivityLog.find({}).sort({ timestamp: -1 }).limit(20).lean(),
        BlockedAttempt.find({}).sort({ timestamp: -1 }).limit(20).lean(),
        User.countDocuments({ role: "citizen" }),
        ActivityLog.find({ type: { $in: ["registered", "approved"] } })
          .sort({ timestamp: 1 })
          .lean(),
      ]);

    const pendingTransfers = allPlots.filter((p) => Boolean(p.pendingTransfer));
    const disputedCount = allPlots.filter((p) => p.status === "UnderDispute").length;
    const activeCleanCount = allPlots.filter(
      (p) => p.status === "Active" && !p.pendingTransfer
    ).length;

    const plotsByStatus = [
      { name: "Active", value: activeCleanCount },
      { name: "Transfer Pending", value: pendingTransfers.length },
      { name: "Under Dispute", value: disputedCount },
    ];

    // Group registrations and approved transfers per day (last 7 days + any active log days)
    const dayMap = new Map();
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dayMap.set(key, {
        date: key,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        registrations: 0,
        transfers: 0,
      });
    }

    for (const log of chartLogs) {
      const key = new Date(log.timestamp).toISOString().slice(0, 10);
      if (!dayMap.has(key)) {
        const d = new Date(log.timestamp);
        dayMap.set(key, {
          date: key,
          label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
          registrations: 0,
          transfers: 0,
        });
      }
      const entry = dayMap.get(key);
      if (log.type === "registered") entry.registrations += 1;
      if (log.type === "approved") entry.transfers += 1;
    }

    const dailyStats = Array.from(dayMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    res.json({
      totals: {
        totalPlots: allPlots.length,
        activePlots: allPlots.length - disputedCount,
        disputedPlots: disputedCount,
        pendingApprovals: pendingTransfers.length,
        completedTransfers,
        blockedAttempts: blockedAttempts.length,
        registeredUsers,
      },
      plotsByStatus,
      dailyStats,
      pendingTransfers,
      allPlots,
      recentActivity,
      blockedAttempts,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
