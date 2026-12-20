const express = require("express");
const EmailSuppression = require("../models/EmailSuppression");
const { verifyEmailUnsubscribeToken } = require("../services/email");

const router = express.Router();

router.get("/unsubscribe", (req, res) => {
  const token = String(req.query.token || "").replace(/[&<>"']/g, "");
  res.type("html").send(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Email preferences · EASYLIFE</title><body style="margin:0;padding:32px;background:#f5f1e7;color:#173723;font:16px/1.6 Arial,sans-serif"><main style="max-width:520px;margin:8vh auto;padding:28px;border-radius:16px;background:#fffdf7;box-shadow:0 12px 36px #17372320"><h1 style="font-family:Georgia,serif">Email preferences</h1><p>Stop receiving EASYLIFE celebration and invitation emails at this address.</p><form method="post" action="/api/email/unsubscribe?token=${token}"><button style="padding:12px 18px;border:0;border-radius:8px;background:#11663b;color:white;font-weight:bold">Unsubscribe from email invitations</button></form></main></body></html>`);
});

router.post("/unsubscribe", express.urlencoded({ extended: false }), async (req, res) => {
  try {
    const token = String(req.query.token || req.body?.token || "");
    const email = verifyEmailUnsubscribeToken(token);
    if (!email) return res.status(400).send("This unsubscribe link is invalid or has expired.");
    await EmailSuppression.updateOne({ email }, { $setOnInsert: { email, reason: "unsubscribe", unsubscribedAt: new Date() } }, { upsert: true });
    res.type("html").send("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>Unsubscribed · EASYLIFE</title><body style=\"margin:0;padding:40px;background:#f5f1e7;color:#173723;font:16px/1.6 Arial,sans-serif\"><main style=\"max-width:520px;margin:10vh auto;padding:28px;border-radius:16px;background:#fffdf7\"><h1 style=\"font-family:Georgia,serif\">You’re unsubscribed</h1><p>We’ll no longer send EASYLIFE email invitations to this address.</p></main></body></html>");
  } catch (error) {
    console.error("Email unsubscribe failed:", error.message);
    res.status(500).send("We couldn’t update your email preferences. Please try again.");
  }
});

module.exports = router;
