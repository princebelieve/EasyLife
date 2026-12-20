const express = require("express");
const mongoose = require("mongoose");
const { protect, adminOnly, adminOrSubadminOnly } = require("../middleware/auth");
const Notification = require("../models/Notification");
const CampaignEmailRecipient = require("../models/CampaignEmailRecipient");
const EmailSuppression = require("../models/EmailSuppression");
const { sendPushToUser, sendPushToUsers } = require("../services/push.service");
const { sendGrandOpeningEmail, isGrandOpeningEmailConfigured, createEmailUnsubscribeToken } = require("../services/email");

const router = express.Router();

function maskEmail(email = "") {
  const [local = "", domain = ""] = String(email).split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

router.get("/", protect, async (req, res) => {
  try {
    const filter = {
      userId: req.user.id,
      status: "approved",
    };

    if (typeof req.query.archived !== "undefined") {
      filter.archived = req.query.archived === "true";
    }

    if (typeof req.query.read !== "undefined") {
      filter.read = req.query.read === "true";
    }

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    res.json({ notifications });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch notifications" });
  }
});

router.get("/requests", protect, adminOrSubadminOnly, async (req, res) => {
  try {
    const filter = { status: "pending" };

    if (req.user.role === "subadmin") {
      filter.senderId = req.user.id;
    }

    const requests = await Notification.find(filter).sort({
      createdAt: -1,
    });

    res.json({ requests });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch notification requests" });
  }
});

router.post("/", protect, async (req, res) => {
  try {
    const { userId, type, title, body, link, data } = req.body;

    if (req.user.role !== "admin" && req.user.role !== "subadmin") {
      return res.status(403).json({ message: "Admin access required" });
    }

    const isSubadmin = req.user.role === "subadmin";

    const notification = await Notification.create({
      userId: userId || undefined,
      type,
      title,
      body,
      link,
      data,
      senderId: req.user._id,
      senderName: req.user.name,
      senderRole: req.user.role,
      status: isSubadmin ? "pending" : "approved",
      requestedAt: isSubadmin ? Date.now() : undefined,
      reviewedAt: isSubadmin ? undefined : Date.now(),
      reviewedBy: isSubadmin ? undefined : req.user._id,
    });

    if (!isSubadmin && notification.userId) {
      await sendPushToUser(notification.userId, {
        title: notification.title,
        body: notification.body,
        link: notification.link,
        data: notification.data,
      });
    }

    res.status(isSubadmin ? 202 : 201).json(notification);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to create notification" });
  }
});

// Broadcast notification to all users
router.post("/broadcast/all", protect, async (req, res) => {
  try {
    const { type, title, body, link, data } = req.body;

    if (req.user.role !== "admin" && req.user.role !== "subadmin") {
      return res.status(403).json({ message: "Admin access required" });
    }

    const User = require("../models/User");
    const isSubadmin = req.user.role === "subadmin";

    // Get all active (non-deleted, non-suspended) users
    const users = await User.find({
      isDeleted: false,
      isSuspended: false,
    }).select("_id");

    if (users.length === 0) {
      return res
        .status(400)
        .json({ message: "No active users to send notifications to" });
    }

    // Create individual notifications for each user
    const notificationData = users.map((user) => ({
      userId: user._id,
      type,
      title,
      body,
      link,
      data,
      senderId: req.user._id,
      senderName: req.user.name,
      senderRole: req.user.role,
      status: isSubadmin ? "pending" : "approved",
      requestedAt: isSubadmin ? Date.now() : undefined,
      reviewedAt: isSubadmin ? undefined : Date.now(),
      reviewedBy: isSubadmin ? undefined : req.user._id,
      isGlobal: true,
    }));

    const notifications = await Notification.insertMany(notificationData);

    if (!isSubadmin) {
      await sendPushToUsers(users.map((user) => user._id), { title, body, link, data });
    }

    res.status(isSubadmin ? 202 : 201).json({
      message: `Notification sent to ${notifications.length} users`,
      notificationCount: notifications.length,
      notifications: notifications,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to broadcast notification" });
  }
});

// One-time Grand Opening Week broadcast. This sends an in-app notification,
// web push (where subscribed), and a decorative HTML email to active accounts.
router.get("/broadcast/grand-opening/preview", protect, adminOnly, async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ message: "The API is waking up or reconnecting to the user database." });
  }
  try {
    const User = require("../models/User");
    const activeRegisteredAccounts = await User.countDocuments({ isDeleted: { $ne: true }, isSuspended: { $ne: true } }).maxTimeMS(10000);
    res.set("Cache-Control", "no-store");
    return res.json({ ready: true, activeRegisteredAccounts });
  } catch (error) {
    console.error("Grand opening recipient preview failed:", error.message);
    return res.status(503).json({ message: "The user database is not ready yet. Please wait while it reconnects." });
  }
});

router.get("/broadcast/grand-opening/status", protect, adminOnly, async (req, res) => {
  try {
    const notifications = await Notification.find({ type: "celebration.grand-opening-2026", isGlobal: true }).select("data.emailSent data.emailStatus").lean();
    const guests = await CampaignEmailRecipient.find({ campaignKey: "grand-opening-week-2026" }).select("status").lean();
    const statuses = notifications.map((item) => item.data?.emailStatus || (item.data?.emailSent ? "accepted" : "not-confirmed"));
    res.json({
      registered: {
        total: notifications.length,
        accepted: statuses.filter((status) => status === "accepted").length,
        failed: statuses.filter((status) => status === "failed").length,
        suppressed: statuses.filter((status) => status === "suppressed").length,
        notConfirmed: statuses.filter((status) => status === "not-confirmed" || status === "pending").length,
      },
      guests: {
        total: guests.length,
        accepted: guests.filter((item) => item.status === "sent").length,
        suppressed: guests.filter((item) => item.status === "suppressed").length,
        notConfirmed: guests.filter((item) => item.status === "pending").length,
      },
    });
  } catch (error) {
    console.error("Grand opening email report failed:", error.message);
    res.status(500).json({ message: "Unable to load the Grand Opening email report." });
  }
});

router.post("/broadcast/grand-opening", protect, adminOnly, async (req, res) => {
  const dispatchType = "celebration.grand-opening-2026";
  const campaignKey = "grand-opening-week-2026";
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: "The user database is not ready. No celebration messages were sent." });
    }
    if (!isGrandOpeningEmailConfigured()) {
      return res.status(503).json({ message: "Email delivery is not configured on the server, so the celebration broadcast was not sent." });
    }
    const User = require("../models/User");
    const { guestRecipientsText = "", guestConsentConfirmed = false } = req.body || {};
    const guestLines = String(guestRecipientsText).replace(/^\uFEFF/, "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (guestLines.length > 100) return res.status(400).json({ message: "Please add no more than 100 guest email addresses at a time." });

    const importedGuests = [];
    const seenEmails = new Set();
    for (const line of guestLines) {
      if (/^(?:(?:email(?: address)?\s*,\s*name)|(?:name\s*,\s*email(?: address)?))(?:\s*,|$)/i.test(line)) continue;
      const match = line.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      if (!match) return res.status(400).json({ message: `This line does not contain a valid email address: ${line.slice(0, 100)}` });
      const email = match[0].trim().toLowerCase();
      if (seenEmails.has(email)) continue;
      seenEmails.add(email);
      const name = line.replace(match[0], "").replace(/[<>\",]/g, " ").trim();
      importedGuests.push({ email, name: name.slice(0, 80) });
    }
    if (importedGuests.length && guestConsentConfirmed !== true) {
      return res.status(400).json({ message: "Confirm that these guest recipients opted in to receive EASYLIFE email invitations." });
    }

    const existing = await Notification.find({ type: dispatchType, isGlobal: true }).select("userId data").lean();
    const isRetry = existing.length > 0;
    const users = await User.find(isRetry
      ? { _id: { $in: existing.filter((item) => item.data?.emailSent !== true).map((item) => item.userId) }, isDeleted: { $ne: true }, isSuspended: { $ne: true } }
      : { isDeleted: { $ne: true }, isSuspended: { $ne: true } })
      .select("_id name email").lean();
    if (!users.length && !isRetry && !importedGuests.length) {
      return res.status(409).json({ message: "No active registered accounts were found, so the campaign was not sent. Wait for the user database to finish loading and check the recipient preview." });
    }
    const allActiveEmails = await User.distinct("email", { isDeleted: { $ne: true }, isSuspended: { $ne: true } });

    const previousGuests = await CampaignEmailRecipient.find({ campaignKey }).select("_id email status").lean();
    const suppressions = await EmailSuppression.find({ email: { $in: [...allActiveEmails, ...importedGuests.map((guest) => guest.email), ...previousGuests.map((guest) => guest.email)] } }).select("email").lean();
    const suppressedEmails = new Set(suppressions.map((item) => item.email));
    const registeredEmails = new Set(allActiveEmails.map((email) => email.toLowerCase()));
    const eligibleGuests = importedGuests.filter((guest) => !registeredEmails.has(guest.email) && !suppressedEmails.has(guest.email));
    const alreadyImported = new Set(previousGuests.map((item) => item.email));
    const newGuests = eligibleGuests.filter((guest) => !alreadyImported.has(guest.email));
    if (newGuests.length) {
      await CampaignEmailRecipient.insertMany(newGuests.map((guest) => ({ ...guest, campaignKey, consentConfirmedAt: new Date() })), { ordered: false });
    }
    const newlySuppressedGuestIds = previousGuests.filter((guest) => guest.status === "pending" && suppressedEmails.has(guest.email)).map((guest) => guest._id);
    if (newlySuppressedGuestIds.length) await CampaignEmailRecipient.updateMany({ _id: { $in: newlySuppressedGuestIds } }, { $set: { status: "suppressed" } });
    const pendingGuests = await CampaignEmailRecipient.find({ campaignKey, status: "pending" }).lean();

    if (existing.length && existing.every((notification) => notification.data?.emailSent === true) && !pendingGuests.length && !newGuests.length) {
      return res.status(409).json({ message: "The Grand Opening Week broadcast has already been sent to these recipients." });
    }
    if (!users.length && !pendingGuests.length) {
      return res.status(400).json({ message: "No registered users or eligible guest recipients are available to email." });
    }

    if (!isRetry) await Notification.insertMany(users.map((user) => ({
      userId: user._id,
      type: dispatchType,
      title: "EASYLIFE Grand Opening & Birthday Celebration",
      body: "Join us for Grand Opening Week: EASYLIFE WELLNESS HUB opened on the birthday of our CEO, Dr. Comfort Chinaza Nwaka. Share your experience.",
      link: "/share-review",
      data: { campaign: campaignKey, emailSent: suppressedEmails.has(user.email.toLowerCase()), emailStatus: suppressedEmails.has(user.email.toLowerCase()) ? "suppressed" : "pending" },
      senderId: req.user._id,
      senderName: req.user.name,
      senderRole: "admin",
      status: "approved",
      reviewedAt: new Date(),
      reviewedBy: req.user._id,
      isGlobal: true,
    })));

    const pushResult = isRetry ? null : await sendPushToUsers(users.map((user) => user._id), {
      title: "EASYLIFE Grand Opening Week",
      body: "Grand Opening Week celebrates EASYLIFE’s opening on the birthday of our CEO, Dr. Comfort Chinaza Nwaka. Share your experience.",
      link: "/share-review",
      data: { campaign: "grand-opening-week-2026" },
    }).catch((error) => { console.error("Grand opening push failed:", error.message); return null; });

    let emailsSent = 0;
    let emailFailures = 0;
    const siteUrl = "https://easylifewellnesshub.com";
    for (let start = 0; start < users.length; start += 5) {
      const batch = users.slice(start, start + 5);
      const results = await Promise.allSettled(batch.map(async (user) => {
        if (suppressedEmails.has(user.email.toLowerCase())) {
          await Notification.updateOne({ type: dispatchType, userId: user._id, isGlobal: true }, { $set: { "data.emailSent": true, "data.emailStatus": "suppressed" } });
          return false;
        }
        const unsubscribeToken = createEmailUnsubscribeToken(user.email);
        const unsubscribeUrl = `${siteUrl}/api/email/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
        await sendGrandOpeningEmail({ to: user.email, name: user.name, unsubscribeUrl });
        await Notification.updateOne({ type: dispatchType, userId: user._id, isGlobal: true }, { $set: { "data.emailSent": true, "data.emailStatus": "accepted" } });
        return true;
      }));
      emailsSent += results.filter((result) => result.status === "fulfilled" && result.value === true).length;
      emailFailures += results.filter((result) => result.status === "rejected").length;
      for (let index = 0; index < results.length; index += 1) {
        const result = results[index];
        if (result.status !== "rejected") continue;
        const user = batch[index];
        await Notification.updateOne({ type: dispatchType, userId: user._id, isGlobal: true }, { $set: { "data.emailStatus": "failed" } });
        console.error(`Grand opening email failed for ${maskEmail(user.email)}:`, result.reason?.message || "Unknown Gmail API error");
      }
    }

    for (let start = 0; start < pendingGuests.length; start += 5) {
      const batch = pendingGuests.slice(start, start + 5);
      const results = await Promise.allSettled(batch.map(async (recipient) => {
        const unsubscribeToken = createEmailUnsubscribeToken(recipient.email);
        const unsubscribeUrl = `${siteUrl}/api/email/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
        await sendGrandOpeningEmail({ to: recipient.email, name: recipient.name || "EASYLIFE family", unsubscribeUrl });
        await CampaignEmailRecipient.updateOne({ _id: recipient._id }, { $set: { status: "sent", sentAt: new Date() } });
      }));
      emailsSent += results.filter((result) => result.status === "fulfilled").length;
      emailFailures += results.filter((result) => result.status === "rejected").length;
      for (let index = 0; index < results.length; index += 1) {
        const result = results[index];
        if (result.status === "rejected") console.error(`Grand opening guest email failed for ${maskEmail(batch[index].email)}:`, result.reason?.message || "Unknown Gmail API error");
      }
    }

    const totalSuppressed = [...suppressedEmails].length;
    return res.json({ message: "Grand Opening Week broadcast completed.", registeredRecipientCount: isRetry ? existing.length : users.length, guestRecipientCount: alreadyImported.size + newGuests.length, emailsAcceptedByGmail: emailsSent, emailFailures, suppressedCount: totalSuppressed, pushResult: Boolean(pushResult) });
  } catch (error) {
    console.error("Grand opening broadcast failed:", error.message);
    return res.status(500).json({ message: "Failed to send the Grand Opening Week broadcast." });
  }
});

router.put("/:id/read", protect, async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id, status: "approved" },
      { read: req.body.read !== undefined ? req.body.read : true },
      { new: true },
    );

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }

    res.json(notification);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to update notification" });
  }
});

router.put("/mark-all-read", protect, async (req, res) => {
  try {
    await Notification.updateMany(
      { userId: req.user.id, read: false, status: "approved" },
      { read: true },
    );

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to mark notifications read" });
  }
});

router.get("/:id", protect, async (req, res) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      userId: req.user.id,
      status: "approved",
    }).lean();

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }

    res.json({ notification });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch notification" });
  }
});

router.delete("/:id", protect, async (req, res) => {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
      status: "approved",
    });

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to dismiss notification" });
  }
});

module.exports = router;
