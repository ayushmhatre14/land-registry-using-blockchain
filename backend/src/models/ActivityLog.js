const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: [
      "registered",
      "proposed",
      "buyer_accepted",
      "buyer_declined",
      "approved",
      "rejected",
      "dispute",
      "blocked",
    ],
    required: true,
  },
  plotId: {
    type: Number,
    required: true,
  },
  actorName: {
    type: String,
    required: true,
  },
  actorRole: {
    type: String,
    required: true,
  },
  txHash: {
    type: String,
    default: "",
  },
  message: {
    type: String,
    required: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("ActivityLog", activityLogSchema);
