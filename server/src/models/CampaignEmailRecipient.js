const mongoose = require("mongoose");

const campaignEmailRecipientSchema = new mongoose.Schema({
  campaignKey: { type: String, required: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  name: { type: String, default: "", trim: true, maxlength: 80 },
  status: { type: String, enum: ["pending", "sent", "suppressed"], default: "pending" },
  consentConfirmedAt: { type: Date, required: true },
  sentAt: { type: Date },
}, { timestamps: true });

campaignEmailRecipientSchema.index({ campaignKey: 1, email: 1 }, { unique: true });

module.exports = mongoose.model("CampaignEmailRecipient", campaignEmailRecipientSchema);
