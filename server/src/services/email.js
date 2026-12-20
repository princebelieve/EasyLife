//server/src/services/email.js
//server/src/services/email.js
const { google } = require("googleapis");
const crypto = require("crypto");

// OAuth2 setup
const oauth2Client = new google.auth.OAuth2(
  process.env.GMAIL_CLIENT_ID,
  process.env.GMAIL_CLIENT_SECRET,
  "https://developers.google.com/oauthplayground",
);

oauth2Client.setCredentials({
  refresh_token: process.env.GMAIL_REFRESH_TOKEN,
});

// Gmail REST API sender using googleapis
function createGmailClient() {
  return google.gmail({ version: "v1", auth: oauth2Client });
}

function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function encodeMimeHeader(value) {
  const headerValue = String(value || "");
  if (/^[\x20-\x7e]*$/.test(headerValue)) return headerValue;
  return `=?UTF-8?B?${Buffer.from(headerValue, "utf8").toString("base64")}?=`;
}

async function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("Gmail API request timed out")),
      ms,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaGmail({ to, subject, text, html, extraHeaders = [] }) {
  const gmail = createGmailClient();

  const messageLines = [];
  messageLines.push(`From: ${process.env.EMAIL_USER}`);
  messageLines.push(`To: ${to}`);
  messageLines.push(`Subject: ${encodeMimeHeader(subject)}`);
  messageLines.push("MIME-Version: 1.0");
  messageLines.push('Content-Type: text/html; charset="UTF-8"');
  messageLines.push(...extraHeaders);
  messageLines.push("");
  messageLines.push(html || text || "");

  const raw = base64UrlEncode(messageLines.join("\r\n"));

  // Wrap the API call with a timeout so the server won't hang indefinitely
  return withTimeout(
    gmail.users.messages.send({ userId: "me", requestBody: { raw } }),
    10000,
  );
}

console.log("EMAIL CONFIG");
console.log("EMAIL_USER =", process.env.EMAIL_USER);
console.log("GMAIL CLIENT ID =", process.env.GMAIL_CLIENT_ID ? "YES" : "NO");
console.log(
  "GMAIL REFRESH TOKEN =",
  process.env.GMAIL_REFRESH_TOKEN ? "YES" : "NO",
);

// SEND RESET EMAIL
async function sendResetPasswordEmail({ to, resetUrl }) {
  if (!process.env.GMAIL_REFRESH_TOKEN || !process.env.EMAIL_USER) {
    console.warn("OAuth2 not configured. Reset link:", resetUrl);
    return;
  }
  const subject = "Password reset request";
  const text = `You requested a password reset. Use the link below:\n\n${resetUrl}`;
  const html = `<p>You requested a password reset.</p><p><a href="${resetUrl}">${resetUrl}</a></p>`;

  try {
    await sendViaGmail({ to, subject, text, html });
    console.log(`Password reset email sent to ${to}`);
    return true;
  } catch (err) {
    console.error("Reset email send failed:", err?.message || err);
    throw err;
  }
}

async function sendPasswordResetSuccessEmail({ to }) {
  if (!process.env.GMAIL_REFRESH_TOKEN || !process.env.EMAIL_USER) {
    console.warn("OAuth2 not configured. Password reset success email skipped for:", to);
    return;
  }

  const subject = "Your password has been reset";
  const text = "Your EASYLIFE password was reset successfully. If you did not do this, please contact support immediately.";
  const html = `
    <p>Your EASYLIFE password was reset successfully.</p>
    <p>If you did not do this, please contact support immediately.</p>
  `;

  try {
    await sendViaGmail({ to, subject, text, html });
    console.log(`Password reset confirmation sent to ${to}`);
    return true;
  } catch (err) {
    console.error("Password reset success email failed:", err?.message || err);
    throw err;
  }
}

// SEND VERIFICATION EMAIL
async function sendEmailVerification({ to, verificationUrl }) {
  if (!process.env.GMAIL_REFRESH_TOKEN || !process.env.EMAIL_USER) {
    console.warn("OAuth2 not configured. Verification link:", verificationUrl);
    return;
  }
  const subject = "Verify your email address";
  const text = `Please verify your email:\n\n${verificationUrl}`;
  const html = `<p>Please verify your email:</p><p><a href="${verificationUrl}">${verificationUrl}</a></p>`;

  console.log(`Sending verification email to ${to}`);

  try {
    await sendViaGmail({ to, subject, text, html });
    console.log(`Verification email sent to ${to}`);
  } catch (err) {
    console.error("Email send failed:", err?.message || err);
    throw err;
  }
}

async function sendAnnouncementEmail({ to, title, body, link }) {
  if (!process.env.GMAIL_REFRESH_TOKEN || !process.env.EMAIL_USER) return;
  const subject = title || "New EASYLIFE announcement";
  const html = `<h2>${subject}</h2><p>${body}</p>${link ? `<p><a href="${link}">View announcement</a></p>` : ""}`;
  return sendViaGmail({ to, subject, text: `${body}\n\n${link || ""}`, html });
}

async function sendGrandOpeningEmail({ to, name = "friend", siteUrl = "https://easylifewellnesshub.com", unsubscribeUrl = "" }) {
  if (!isGrandOpeningEmailConfigured()) {
    throw new Error("Gmail delivery is not configured on the API server.");
  }
  const subject = "You're invited: EASYLIFE Grand Opening & Birthday Celebration";
  const safeName = String(name).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const cardUrl = `${siteUrl.replace(/\/$/, "")}/grand-opening-birthday-card.jpg`;
  const siteBase = siteUrl.replace(/\/$/, "");
  const text = `Dear ${name},\n\nToday is a very special day for me and for EASYLIFE. First, I give thanks to God for life, guidance, strength, and the opportunity to bring this vision to life.\n\nI warmly invite you to join us for the Grand Opening of EASYLIFE WELLNESS HUB, celebrated together with my birthday, today, Sunday, December 20, at 1:00 PM at No. 97 Akpakpava Road, Benin City.\n\nTo my dedicated EASYLIFE team: thank you for your hard work, loyalty, prayers, and belief in this vision. To our customers and supporters: thank you for choosing us, encouraging us, and growing with us. This milestone belongs to all of us.\n\nI look forward to welcoming you as we begin this new chapter together.\n\nWith gratitude,\nDr. Comfort Chinaza Nwaka\nCEO, EASYLIFE WELLNESS HUB\n\nShare your EASYLIFE experience: ${siteBase}/share-review`;
  const unsubscribeLink = unsubscribeUrl ? `<p style="text-align:center;color:#65766a;font-size:12px;line-height:1.5">If you no longer wish to receive EASYLIFE email invitations, <a href="${unsubscribeUrl}" style="color:#486b54">unsubscribe here</a>.</p>` : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f5f1e7;font-family:Arial,sans-serif;color:#173723"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f1e7;padding:28px 12px"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;overflow:hidden;border-radius:18px;background:#fffdf7;box-shadow:0 10px 34px rgba(15,40,24,.14)"><tr><td style="padding:24px 26px 18px;text-align:center;background:#0b321e;color:#fff8e6"><div style="font-size:12px;letter-spacing:3px;color:#e8c66a;font-weight:bold">A MESSAGE FROM OUR CEO</div><h1 style="font-family:Georgia,serif;font-size:30px;line-height:1.15;margin:14px 0 8px">A new chapter begins</h1><p style="margin:0;color:#e8eddf">Grand Opening &amp; Birthday Celebration</p></td></tr><tr><td style="padding:20px 22px 0"><img src="${cardUrl}" width="556" alt="EASYLIFE Grand Opening and Birthday Celebration invitation" style="display:block;width:100%;height:auto;border-radius:12px;border:1px solid #e8c66a"></td></tr><tr><td style="padding:22px 28px 28px"><p style="font-size:16px;line-height:1.6">Dear ${safeName},</p><p style="font-size:16px;line-height:1.65">Today is a very special day for me and for EASYLIFE. First, I give thanks to God for life, guidance, strength, and the opportunity to bring this vision to life.</p><p style="font-size:16px;line-height:1.65">I warmly invite you to join us for the Grand Opening of EASYLIFE WELLNESS HUB, celebrated together with my birthday, today, Sunday, December 20, at 1:00 PM at No. 97 Akpakpava Road, Benin City.</p><p style="font-size:15px;line-height:1.65"><strong>To my dedicated EASYLIFE team:</strong> thank you for your hard work, loyalty, prayers, and belief in this vision. <strong>To our customers and supporters:</strong> thank you for choosing us, encouraging us, and growing with us. This milestone belongs to all of us.</p><p style="font-size:16px;line-height:1.65">I look forward to welcoming you as we begin this new chapter together.</p><p style="font-size:15px;line-height:1.6">With gratitude,<br><strong>Dr. Comfort Chinaza Nwaka</strong><br>CEO, EASYLIFE WELLNESS HUB</p><p style="text-align:center;margin:26px 0 8px"><a href="${siteBase}/share-review" style="display:inline-block;padding:13px 20px;border-radius:9px;background:#11663b;color:#fff;text-decoration:none;font-weight:bold">Share your EASYLIFE experience</a></p><p style="text-align:center;color:#65766a;font-size:12px;line-height:1.5">EASYLIFE WELLNESS HUB · No. 97 Akpakpava Road, Benin City</p>${unsubscribeLink}</td></tr></table></td></tr></table></body></html>`;
  const extraHeaders = unsubscribeUrl ? [`List-Unsubscribe: <${unsubscribeUrl}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click"] : [];
  return sendViaGmail({ to, subject, html, text, extraHeaders });
}

function createEmailUnsubscribeToken(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const payload = Buffer.from(normalizedEmail).toString("base64url");
  const secret = process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error("Email unsubscribe signing secret is not configured.");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function verifyEmailUnsubscribeToken(token) {
  if (typeof token !== "string") return null;
  const [payload, suppliedSignature] = token.split(".");
  if (!payload || !suppliedSignature) return null;
  const secret = process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.JWT_SECRET;
  if (!secret) return null;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  const supplied = Buffer.from(suppliedSignature, "base64url");
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return null;
  const email = Buffer.from(payload, "base64url").toString("utf8").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function isGrandOpeningEmailConfigured() {
  return Boolean(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN && process.env.EMAIL_USER && (process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.JWT_SECRET));
}

module.exports = {
  sendResetPasswordEmail,
  sendPasswordResetSuccessEmail,
  sendEmailVerification,
  sendAnnouncementEmail,
  sendGrandOpeningEmail,
  isGrandOpeningEmailConfigured,
  createEmailUnsubscribeToken,
  verifyEmailUnsubscribeToken,
};
