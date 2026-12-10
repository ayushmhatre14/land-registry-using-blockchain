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
    required: true,
  },
  role: {
    type: String,
    enum: ["registrar", "citizen"],
    default: "citizen",
  },
  walletAddress: {
    type: String,
    required: true,
    unique: true,
  },
  // DEMO ONLY: Custodial private key stored for educational demo convenience so the backend
  // can sign transactions on behalf of users without MetaMask.
  // Real production systems MUST NEVER store raw user private keys on the server.
  encryptedOrDemoPrivateKey: {
    type: String,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("User", userSchema);
