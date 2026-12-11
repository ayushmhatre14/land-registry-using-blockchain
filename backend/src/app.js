const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const errorHandler = require("./utils/errorHandler");

const authRoutes = require("./routes/auth");
const publicRoutes = require("./routes/public");
const plotsRoutes = require("./routes/plots");
const meRoutes = require("./routes/me");
const adminRoutes = require("./routes/admin");

const app = express();

app.use(helmet());

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow server-to-server / REST client calls (no Origin header) or configured frontend origins
      if (!origin || allowedOrigins.includes(origin) || origin.startsWith("http://localhost:")) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting on public endpoints
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests from this IP. Please try again shortly." },
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "landchain-backend" });
});

app.use("/api/public", publicLimiter);
app.use("/api/verify-document", publicLimiter);
app.use("/api/transactions", publicLimiter);
app.use("/api/plots", (req, res, next) => {
  if (req.method === "GET") {
    return publicLimiter(req, res, next);
  }
  return next();
});

app.use("/api/auth", authRoutes);
app.use("/api/plots", plotsRoutes);
app.use("/api/me", meRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", publicRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

app.use(errorHandler);

module.exports = app;
