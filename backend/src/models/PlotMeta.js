const mongoose = require("mongoose");

const plotMetaSchema = new mongoose.Schema({
  plotId: {
    type: Number,
    required: true,
    unique: true,
  },
  surveyNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  ownerName: {
    type: String,
    required: true,
    trim: true,
  },
  documentFilePath: {
    type: String,
    default: "",
  },
  documentOriginalName: {
    type: String,
    default: "",
  },
  qrDataUrl: {
    type: String,
    default: "",
  },
  pendingBuyerDecision: {
    status: {
      type: String,
      enum: ["awaiting_buyer", "accepted", "declined"],
      default: "awaiting_buyer",
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    buyerNote: {
      type: String,
      default: "",
    },
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("PlotMeta", plotMetaSchema);
