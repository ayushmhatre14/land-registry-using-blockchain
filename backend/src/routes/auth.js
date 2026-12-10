const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { ethers } = require("ethers");
const User = require("../models/User");
const { authenticate } = require("../middleware/auth");
const { fundWalletFromRegistrar } = require("../services/blockchain");
const { AppError } = require("../utils/revertParser");

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

function sanitizeUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    walletAddress: user.walletAddress,
  };
}

// POST /api/auth/register (citizen only; creates and funds a custodial demo wallet)
router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !name.trim()) {
      throw new AppError("Full name is required.", 400);
    }
    if (!email || !email.includes("@")) {
      throw new AppError("A valid email address is required.", 400);
    }
    if (!password || password.length < 6) {
      throw new AppError("Password must be at least 6 characters long.", 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new AppError("An account with this email already exists.", 409);
    }

    // Custodial demo shortcut: generate a fresh wallet and fund it from the local registrar faucet
    const wallet = ethers.Wallet.createRandom();
    await fundWalletFromRegistrar(wallet.address);

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "citizen",
      walletAddress: wallet.address,
      encryptedOrDemoPrivateKey: wallet.privateKey,
    });

    const token = signToken(user);
    res.status(201).json({
      message: "Citizen account created and demo wallet funded.",
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      throw new AppError("Email and password are required.", 400);
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      throw new AppError("Invalid email or password.", 401);
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError("Invalid email or password.", 401);
    }

    const token = signToken(user);
    res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get("/me", authenticate, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
