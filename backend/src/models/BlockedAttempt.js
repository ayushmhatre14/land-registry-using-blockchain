const mongoose = require("mongoose");

const blockedAttemptSchema = new mongoose.Schema({
  plotId: {
    type: Number,
    required: true,
  },
  attemptedByName: {
    type: String,
    required: true,
  },
  reason: {
    type: String,
    required: true,
  },
  friendlyMessage: {
    type: String,
    default: "",
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("BlockedAttempt", blockedAttemptSchema);
