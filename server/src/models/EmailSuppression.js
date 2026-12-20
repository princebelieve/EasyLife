const mongoose = require("mongoose");

const emailSuppressionSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  reason: { type: String, default: "unsubscribe" },
  unsubscribedAt: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model("EmailSuppression", emailSuppressionSchema);
