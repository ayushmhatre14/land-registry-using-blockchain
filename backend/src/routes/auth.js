const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { ethers } = require("ethers");
const User = require("../models/User");
const { authenticate } = require("../middleware/auth");
const { fundWalletFromRegistrar, getProvider } = require("../services/blockchain");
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
    authMethod: user.authMethod || "custodial",
    walletAddress: user.walletAddress,
  };
}

// GET /api/auth/nonce?address=0x... (issues a short-lived sign-in challenge for MetaMask)
router.get("/nonce", (req, res, next) => {
  try {
    const rawAddress = (req.query.address || "").trim();
    if (!ethers.isAddress(rawAddress)) {
      throw new AppError("Valid Ethereum wallet address is required.", 400);
    }

    const checksumAddress = ethers.getAddress(rawAddress);
    const nonce = crypto.randomBytes(16).toString("hex");
    const message = [
      "Sign in to LandChain: Blockchain Land Registry",
      `Wallet: ${checksumAddress}`,
      `Nonce: ${nonce}`,
    ].join("\n");

    const nonceToken = jwt.sign(
      { address: checksumAddress, message, purpose: "metamask-auth" },
      process.env.JWT_SECRET,
      { expiresIn: "5m" }
    );

    res.json({ message, nonceToken, address: checksumAddress });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/metamask (verifies MetaMask signature; logs in or registers new citizen)
router.post("/metamask", async (req, res, next) => {
  try {
    const { address, signature, nonceToken, name, email } = req.body;

    if (!ethers.isAddress(address || "")) {
      throw new AppError("Valid Ethereum wallet address is required.", 400);
    }
    if (!signature || !nonceToken) {
      throw new AppError("Signature and challenge token are required.", 400);
    }

    let payload;
    try {
      payload = jwt.verify(nonceToken, process.env.JWT_SECRET);
    } catch {
      throw new AppError("MetaMask sign-in challenge expired. Please try again.", 401);
    }

    if (payload.purpose !== "metamask-auth") {
      throw new AppError("Invalid authentication challenge.", 401);
    }

    const checksumAddress = ethers.getAddress(address);
    if (payload.address.toLowerCase() !== checksumAddress.toLowerCase()) {
      throw new AppError("Wallet address does not match challenge.", 401);
    }

    const recovered = ethers.verifyMessage(payload.message, signature);
    if (recovered.toLowerCase() !== checksumAddress.toLowerCase()) {
      throw new AppError("Invalid MetaMask signature.", 401);
    }

    let user = await User.findOne({
      walletAddress: { $regex: new RegExp(`^${checksumAddress}$`, "i") },
    });

    if (!user) {
      if (!name || !name.trim() || !email || !email.includes("@")) {
        return res.json({
          needsRegistration: true,
          address: checksumAddress,
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const emailExists = await User.findOne({ email: normalizedEmail });
      if (emailExists) {
        throw new AppError("An account with this email already exists.", 409);
      }

      // Auto-fund newly onboarded MetaMask citizen on local Hardhat if balance is low
      try {
        const provider = getProvider();
        const bal = await provider.getBalance(checksumAddress);
        if (bal < ethers.parseEther("0.05")) {
          await fundWalletFromRegistrar(checksumAddress);
        }
      } catch {
        // Non-fatal if user already has funds or faucet isn't applicable
      }

      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: "",
        role: "citizen",
        authMethod: "metamask",
        walletAddress: checksumAddress,
        encryptedOrDemoPrivateKey: "",
      });
    }

    const token = signToken(user);
    res.json({
      message: `Connected via MetaMask as ${user.name}`,
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/resolve?identifier=email-or-wallet (resolves email or 0x address for transfers)
router.get("/resolve", authenticate, async (req, res, next) => {
  try {
    const raw = (req.query.identifier || "").trim();
    if (!raw) {
      throw new AppError("Email or wallet address is required.", 400);
    }

    let user = null;
    if (ethers.isAddress(raw)) {
      const checksum = ethers.getAddress(raw);
      user = await User.findOne({
        walletAddress: { $regex: new RegExp(`^${checksum}$`, "i") },
      })
        .select("name email walletAddress role")
        .lean();

      if (!user) {
        return res.json({
          user: {
            name: `${checksum.slice(0, 6)}...${checksum.slice(-4)}`,
            email: "",
            walletAddress: checksum,
          },
        });
      }
    } else {
      user = await User.findOne({ email: raw.toLowerCase() })
        .select("name email walletAddress role")
        .lean();
      if (!user) {
        throw new AppError(`No registered user found for "${raw}".`, 404);
      }
    }

    res.json({ user });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/register (custodial fallback signup)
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

    const wallet = ethers.Wallet.createRandom();
    await fundWalletFromRegistrar(wallet.address);

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "citizen",
      authMethod: "custodial",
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
    if (!user.passwordHash) {
      throw new AppError("This account uses MetaMask sign-in. Click 'Sign in with MetaMask'.", 400);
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
