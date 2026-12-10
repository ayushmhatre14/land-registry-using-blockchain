const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { AppError } = require("../utils/revertParser");

async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      throw new AppError("Authentication required. Please log in.", 401);
    }

    const token = authHeader.slice(7).trim();
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(payload.sub)
      .select("_id name email role walletAddress createdAt")
      .lean();

    if (!user) {
      throw new AppError("Session is no longer valid. Please log in again.", 401);
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      walletAddress: user.walletAddress,
    };

    next();
  } catch (err) {
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
      return next(new AppError("Invalid or expired session token. Please log in again.", 401));
    }
    return next(err);
  }
}

function requireRole(role) {
  return (req, _res, next) => {
    if (!req.user || req.user.role !== role) {
      return next(new AppError(`Access denied. ${role} role required.`, 403));
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireRole,
};
