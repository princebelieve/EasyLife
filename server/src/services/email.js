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

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function encodeMimeBody(value) {
  return Buffer.from(String(value || ""), "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") || "";
}

function brandedEmailLayout({ title, preheader = "A message from EASYLIFE WELLNESS HUB", content, siteUrl = "https://easylifewellnesshub.com" }) {
  const baseUrl = siteUrl.replace(/\/$/, "");
  const logoUrl = `${baseUrl}/logo.png`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f3f0e8;color:#20372a;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f0e8"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#fffdf8;border:1px solid #e8dfc9;border-radius:16px;overflow:hidden"><tr><td style="padding:22px 28px;background:#0b321e;color:#fffdf4"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td width="56" valign="middle"><img src="${logoUrl}" width="46" height="46" alt="EASYLIFE" style="display:block;width:46px;height:46px;border-radius:50%;object-fit:cover;background:#fffdf4"></td><td valign="middle" style="padding-left:12px"><div style="font-size:17px;font-weight:bold;letter-spacing:.4px">EASYLIFE WELLNESS HUB</div><div style="padding-top:4px;font-size:12px;color:#e7cb79">WELLNESS &middot; COMMUNITY &middot; CARE</div></td></tr></table></td></tr><tr><td style="height:4px;background:#d6b34e;font-size:0;line-height:0">&nbsp;</td></tr><tr><td style="padding:30px 30px 26px"><h1 style="margin:0 0 22px;color:#0b321e;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25">${escapeHtml(title)}</h1>${content}</td></tr><tr><td style="padding:18px 28px;background:#f8f4e9;border-top:1px solid #ece4d1;color:#647367;font-size:12px;line-height:1.6;text-align:center">EASYLIFE WELLNESS HUB<br><a href="${baseUrl}" style="color:#0b6538;text-decoration:underline">Visit easylifewellnesshub.com</a><br><span style="color:#879187">This message was sent to you by EASYLIFE WELLNESS HUB.</span></td></tr></table></td></tr></table></body></html>`;
}

function emailParagraph(text) {
  return `<p style="margin:0 0 18px;font-size:16px;line-height:1.65;color:#34463a">${escapeHtml(text)}</p>`;
}

function emailButton(label, url) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0"><tr><td bgcolor="#0b6538" style="border-radius:8px"><a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 22px;border:1px solid #0b6538;border-radius:8px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">${escapeHtml(label)}</a></td></tr></table>`;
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
  const boundary = `easylife_${crypto.randomBytes(12).toString("hex")}`;
  messageLines.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
  messageLines.push(...extraHeaders);
  messageLines.push("");
  messageLines.push(`--${boundary}`);
  messageLines.push('Content-Type: text/plain; charset="UTF-8"');
  messageLines.push("Content-Transfer-Encoding: base64");
  messageLines.push("");
  messageLines.push(encodeMimeBody(text || "This message is best viewed in an HTML-capable email app."));
  messageLines.push(`--${boundary}`);
  messageLines.push('Content-Type: text/html; charset="UTF-8"');
  messageLines.push("Content-Transfer-Encoding: base64");
  messageLines.push("");
  messageLines.push(encodeMimeBody(html || `<p>${escapeHtml(text || "")}</p>`));
  messageLines.push(`--${boundary}--`);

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
  const html = brandedEmailLayout({
    title: "Reset your password",
    preheader: "Use the secure link to reset your EASYLIFE password.",
    content: `${emailParagraph("You requested a password reset for your EASYLIFE account.")}${emailParagraph("This secure link can be used to choose a new password:")}${emailButton("Reset password", resetUrl)}<p style="font-size:13px;line-height:1.6;color:#647367">If you did not request this change, you can ignore this email.</p>`,
  });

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
  const html = brandedEmailLayout({
    title: "Password updated",
    preheader: "Your EASYLIFE account password was changed.",
    content: `${emailParagraph("Your EASYLIFE password was reset successfully.")}${emailParagraph("If you did not make this change, please contact EASYLIFE support immediately so we can help secure your account.")}`,
  });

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
  const html = brandedEmailLayout({
    title: "Verify your email address",
    preheader: "Confirm your email to finish setting up your EASYLIFE account.",
    content: `${emailParagraph("Welcome to EASYLIFE WELLNESS HUB. Please confirm this email address to finish setting up your account.")}${emailButton("Verify email address", verificationUrl)}<p style="font-size:13px;line-height:1.6;color:#647367">If the button does not work, copy this link into your browser:<br><a href="${escapeHtml(verificationUrl)}" style="color:#0b6538;word-break:break-all">${escapeHtml(verificationUrl)}</a></p>`,
  });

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
  const safeBody = String(body || "").split(/\n{2,}/).map((part) => emailParagraph(part.replace(/\n/g, " "))).join("");
  const html = brandedEmailLayout({
    title: subject,
    preheader: String(body || "An update from EASYLIFE WELLNESS HUB").slice(0, 140),
    content: `${safeBody}${link ? emailButton("View announcement", link) : ""}`,
  });
  return sendViaGmail({ to, subject, text: `${body}\n\n${link || ""}`, html });
}

async function sendGrandOpeningEmail({ to, name = "friend", siteUrl = "https://easylifewellnesshub.com", unsubscribeUrl = "" }) {
  if (!isGrandOpeningEmailConfigured()) {
    throw new Error("Gmail delivery is not configured on the API server.");
  }
  const subject = "You're invited: EASYLIFE Grand Opening & Birthday Celebration";
  const siteBase = siteUrl.replace(/\/$/, "");
  const cardUrl = `${siteBase}/grand-opening-birthday-card.jpg`;
  const text = `Dear ${name},\n\nToday is a very special day for me and for EASYLIFE. First, I give thanks to God for life, guidance, strength, and the opportunity to bring this vision to life.\n\nI warmly invite you to join us for the Grand Opening of EASYLIFE WELLNESS HUB, celebrated together with my birthday, today, Sunday, December 20, at 1:00 PM at No. 97 Akpakpava Road, Benin City.\n\nTo my dedicated EASYLIFE team: thank you for your hard work, loyalty, prayers, and belief in this vision. To our customers and supporters: thank you for choosing us, encouraging us, and growing with us. This milestone belongs to all of us.\n\nI look forward to welcoming you as we begin this new chapter together.\n\nWith gratitude,\nDr. Comfort Chinaza Nwaka\nCEO, EASYLIFE WELLNESS HUB\n\nShare your EASYLIFE experience: ${siteBase}/share-review`;
  const unsubscribeLink = unsubscribeUrl
    ? `<p style="margin-top:24px;font-size:12px;line-height:1.5;color:#647367">If you no longer wish to receive EASYLIFE email invitations, <a href="${escapeHtml(unsubscribeUrl)}" style="color:#0b6538">unsubscribe here</a>.</p>`
    : "";
  const content = `<p style="margin:0 0 20px"><img src="${cardUrl}" width="536" alt="EASYLIFE Grand Opening and Birthday Celebration invitation" style="display:block;width:100%;max-width:536px;height:auto;border:1px solid #e8dfc9;border-radius:12px"></p>${emailParagraph(`Dear ${name},`)}${emailParagraph("Today is a very special day for me and for EASYLIFE. First, I give thanks to God for life, guidance, strength, and the opportunity to bring this vision to life.")}${emailParagraph("I warmly invite you to join us for the Grand Opening of EASYLIFE WELLNESS HUB, celebrated together with my birthday, today, Sunday, December 20, at 1:00 PM at No. 97 Akpakpava Road, Benin City.")}${emailParagraph("To my dedicated EASYLIFE team: thank you for your hard work, loyalty, prayers, and belief in this vision. To our customers and supporters: thank you for choosing us, encouraging us, and growing with us. This milestone belongs to all of us.")}${emailParagraph("I look forward to welcoming you as we begin this new chapter together.")}<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#34463a">With gratitude,<br><strong>Dr. Comfort Chinaza Nwaka</strong><br>CEO, EASYLIFE WELLNESS HUB</p>${emailButton("Share your EASYLIFE experience", `${siteBase}/share-review`)}${unsubscribeLink}`;
  const html = brandedEmailLayout({
    title: "Grand Opening & Birthday Celebration",
    preheader: "A personal invitation from Dr. Comfort Chinaza Nwaka.",
    content,
    siteUrl: siteBase,
  });
  const extraHeaders = unsubscribeUrl
    ? [`List-Unsubscribe: <${unsubscribeUrl}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click"]
    : [];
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
