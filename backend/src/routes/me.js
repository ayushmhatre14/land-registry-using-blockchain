const express = require("express");
const { authenticate } = require("../middleware/auth");
const { fetchAllEnrichedPlots } = require("../services/blockchain");

const router = express.Router();

// GET /api/me/plots (plots currently owned by the logged-in user)
router.get("/plots", authenticate, async (req, res, next) => {
  try {
    const plots = await fetchAllEnrichedPlots();
    const myAddress = req.user.walletAddress.toLowerCase();
    const owned = plots.filter((p) => p.owner.toLowerCase() === myAddress);
    res.json({ plots: owned });
  } catch (err) {
    next(err);
  }
});

// GET /api/me/incoming (pending transfers where logged-in user is the buyer)
router.get("/incoming", authenticate, async (req, res, next) => {
  try {
    const plots = await fetchAllEnrichedPlots();
    const myAddress = req.user.walletAddress.toLowerCase();
    const incoming = plots.filter(
      (p) => p.pendingTransfer && p.pendingTransfer.buyer.toLowerCase() === myAddress
    );
    res.json({ plots: incoming });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
