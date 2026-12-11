const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    default: "",
  },
  role: {
    type: String,
    enum: ["registrar", "citizen"],
    default: "citizen",
  },
  authMethod: {
    type: String,
    enum: ["metamask", "custodial"],
    default: "custodial",
  },
  walletAddress: {
    type: String,
    required: true,
    unique: true,
  },
  // DEMO ONLY: Optional custodial private key for seed/REST demo fallback.
  // MetaMask users do not store any private key on the server.
  encryptedOrDemoPrivateKey: {
    type: String,
    default: "",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("User", userSchema);
