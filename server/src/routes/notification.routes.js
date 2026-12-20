const express = require("express");
const { protect, adminOnly, adminOrSubadminOnly } = require("../middleware/auth");
const Notification = require("../models/Notification");
const { sendPushToUser, sendPushToUsers } = require("../services/push.service");
const { sendGrandOpeningEmail, isGrandOpeningEmailConfigured } = require("../services/email");
const { adminOnly } = require("../middleware/auth");

const router = express.Router();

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
router.post("/broadcast/grand-opening", protect, adminOnly, async (req, res) => {
  const dispatchType = "celebration.grand-opening-2026";
  try {
    if (!isGrandOpeningEmailConfigured()) {
      return res.status(503).json({ message: "Email delivery is not configured on the server, so the celebration broadcast was not sent." });
    }
    const User = require("../models/User");
    const existing = await Notification.find({ type: dispatchType, isGlobal: true }).select("userId data").lean();
    if (existing.length && existing.every((notification) => notification.data?.emailSent === true)) {
      return res.status(409).json({ message: "The Grand Opening Week broadcast has already been sent." });
    }

    const isRetry = existing.length > 0;
    const users = await User.find(isRetry
      ? { _id: { $in: existing.filter((item) => item.data?.emailSent !== true).map((item) => item.userId) }, isDeleted: { $ne: true }, isSuspended: { $ne: true } }
      : { isDeleted: { $ne: true }, isSuspended: { $ne: true } })
      .select("_id name email").lean();
    if (!users.length) return res.status(400).json({ message: "No active registered users were found." });

    if (!isRetry) await Notification.insertMany(users.map((user) => ({
      userId: user._id,
      type: dispatchType,
      title: "EASYLIFE Grand Opening & Birthday Celebration",
      body: "We’re celebrating the opening of EASYLIFE WELLNESS HUB and Dr. Chinaza Nwaka’s birthday. Join Grand Opening Week and share your experience.",
      link: "/testimonials#share-review",
      data: { campaign: "grand-opening-week-2026", emailSent: false },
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
      body: "We’re celebrating our grand opening and Dr. Chinaza Nwaka’s birthday. Share your EASYLIFE experience.",
      link: "/testimonials#share-review",
      data: { campaign: "grand-opening-week-2026" },
    }).catch((error) => { console.error("Grand opening push failed:", error.message); return null; });

    let emailsSent = 0;
    let emailFailures = 0;
    for (let start = 0; start < users.length; start += 5) {
      const batch = users.slice(start, start + 5);
      const results = await Promise.allSettled(batch.map(async (user) => {
        await sendGrandOpeningEmail({ to: user.email, name: user.name });
        await Notification.updateOne({ type: dispatchType, userId: user._id, isGlobal: true }, { $set: { "data.emailSent": true } });
      }));
      emailsSent += results.filter((result) => result.status === "fulfilled").length;
      emailFailures += results.filter((result) => result.status === "rejected").length;
    }

    return res.json({ message: "Grand Opening Week broadcast completed.", recipientCount: isRetry ? existing.length : users.length, emailsSent, emailFailures, pushResult: Boolean(pushResult) });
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
