// Unified Transactional Email Service
// Priority (HTTPS port 443 first so Render Free Tier never blocks it!):
//   1) Brevo HTTPS API (BREVO_API_KEY — FREE 300/day to ANY email, works on Render!)
//   2) Resend HTTPS API (RESEND_API_KEY — FREE 100/day, works on Render!)
//   3) Free Gmail SMTP App Password (SMTP_USER + SMTP_PASS — fast timeout if host blocks port 465/587)

const BREVO_API_KEY = () => String(process.env.BREVO_API_KEY || "").trim();
const RESEND_API_KEY = () => String(process.env.RESEND_API_KEY || "").trim();
const SMTP_HOST = () => String(process.env.SMTP_HOST || "smtp.gmail.com").trim();
const SMTP_PORT = () => Number(process.env.SMTP_PORT || 465);
const SMTP_USER = () => String(process.env.SMTP_USER || "").trim();
const SMTP_PASS = () => String(process.env.SMTP_PASS || "").replace(/\s+/g, "").trim();
const SENDER_EMAIL = () =>
  String(process.env.EMAIL_FROM_ADDRESS || SMTP_USER() || "onboarding@resend.dev").trim();
const SENDER_NAME = () => String(process.env.EMAIL_FROM_NAME || "Aayush Fashion").trim();
const EMAIL_FROM = () =>
  String(process.env.EMAIL_FROM || `${SENDER_NAME()} <${SENDER_EMAIL()}>`).trim();

function isEmailConfigured() {
  return Boolean(BREVO_API_KEY() || RESEND_API_KEY() || (SMTP_USER() && SMTP_PASS()));
}

function getEmailProvider() {
  if (BREVO_API_KEY()) return "brevo-https";
  if (RESEND_API_KEY()) return "resend-https";
  if (SMTP_USER() && SMTP_PASS()) return "gmail-smtp";
  return "none";
}

let cachedTransporter = null;
let cachedTransporterKey = "";

function getSmtpTransporter() {
  const user = SMTP_USER();
  const pass = SMTP_PASS();
  const host = SMTP_HOST();
  const port = SMTP_PORT();
  const key = `${host}:${port}:${user}:${pass.slice(0, 4)}`;
  if (cachedTransporter && cachedTransporterKey === key) return cachedTransporter;

  const nodemailer = require("nodemailer");
  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000
  });
  cachedTransporterKey = key;
  return cachedTransporter;
}

async function sendEmail({ to, subject, html, text }) {
  // 1. Brevo HTTPS API (port 443 — FREE 300/day to ANY email, works on Render Free Tier!)
  const brevoKey = BREVO_API_KEY();
  if (brevoKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
          accept: "application/json"
        },
        body: JSON.stringify({
          sender: { name: SENDER_NAME(), email: SENDER_EMAIL() },
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text
        }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return {
          sent: false,
          provider: "brevo-https",
          status: `Brevo delivery failed (${res.status}): ${errText.slice(0, 140)}`
        };
      }
      const data = await res.json().catch(() => ({}));
      return {
        sent: true,
        provider: "brevo-https",
        messageId: data.messageId || null,
        status: `Delivered via Brevo HTTPS (${data.messageId || "ok"}).`
      };
    } catch (err) {
      return {
        sent: false,
        provider: "brevo-https",
        status: `Brevo error: ${err.message}`
      };
    }
  }

  // 2. Resend HTTPS API (port 443 — works on Render Free Tier)
  const resendKey = RESEND_API_KEY();
  if (resendKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: EMAIL_FROM(),
          to: [to],
          subject,
          html,
          text
        }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return {
          sent: false,
          provider: "resend-https",
          status: `Email delivery failed (${res.status}): ${errText.slice(0, 120)}`
        };
      }
      const data = await res.json().catch(() => ({}));
      return {
        sent: true,
        provider: "resend-https",
        messageId: data.id || null,
        status: `Delivered via Resend (${data.id || "ok"}).`
      };
    } catch (err) {
      return {
        sent: false,
        provider: "resend-https",
        status: `Email error: ${err.message}`
      };
    }
  }

  // 3. Free Gmail SMTP App Password (fast fail if cloud host blocks outbound SMTP ports 465/587)
  if (SMTP_USER() && SMTP_PASS()) {
    try {
      const transporter = getSmtpTransporter();
      const info = await transporter.sendMail({
        from: EMAIL_FROM(),
        to,
        subject,
        html,
        text
      });
      return {
        sent: true,
        provider: "gmail-smtp",
        messageId: info.messageId || null,
        status: `Delivered via Gmail SMTP (${info.messageId || "ok"}).`
      };
    } catch (err) {
      const isBlocked = /timeout|ETIMEDOUT|ECONNREFUSED|ENETUNREACH/i.test(String(err.message || ""));
      return {
        sent: false,
        provider: "gmail-smtp",
        status: isBlocked
          ? "This server blocks outbound SMTP ports (465/587). Use Google Sign-In, or add free BREVO_API_KEY (HTTPS) to enable Email OTP on cloud hosting."
          : `SMTP delivery failed: ${err.message}`
      };
    }
  }

  return {
    sent: false,
    provider: "none",
    status: `Queued for ${to} (configure BREVO_API_KEY, RESEND_API_KEY, or SMTP credentials).`
  };
}

async function sendOtpEmail(to, code, ttlMinutes = 5) {
  const html = `
    <div style="font-family:'Helvetica Neue',Arial,sans-serif;max-width:460px;margin:0 auto;background:#faf8f5;padding:32px;border:1px solid #e6dfd4;border-radius:14px;color:#161412">
      <div style="font-family:Georgia,serif;font-size:22px;letter-spacing:0.14em;margin-bottom:18px">
        AAYUSH <span style="color:#a67c46">FASHION</span>
      </div>
      <p style="font-size:14px;color:#6b6259;margin:0 0 18px">Your one-time verification code to sign in:</p>
      <div style="background:#161412;color:#d4ad75;font-size:32px;font-weight:700;letter-spacing:0.32em;text-align:center;padding:18px 12px;border-radius:10px;margin-bottom:18px">
        ${code}
      </div>
      <p style="font-size:13px;color:#6b6259;margin:0 0 8px">This code expires in <strong>${ttlMinutes} minutes</strong>. Never share it with anyone.</p>
      <p style="font-size:11px;color:#8f857b;margin:0">If you didn't request this code, you can safely ignore this email.</p>
    </div>
  `;
  return sendEmail({
    to,
    subject: `${code} is your Aayush Fashion sign-in code`,
    html,
    text: `Your Aayush Fashion sign-in OTP is ${code}. It expires in ${ttlMinutes} minutes.`
  });
}

async function sendOrderConfirmationEmail(order) {
  if (!order?.customerEmail) return { sent: false, status: "No customer email." };
  const itemsHtml = (order.items || [])
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${i.name} (${i.size}) &times; ${i.quantity}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right">₹${(
          i.unitPrice * i.quantity
        ).toLocaleString("en-IN")}</td></tr>`
    )
    .join("");

  const html = `
    <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#161412;padding:24px;border:1px solid #eee">
      <h2 style="letter-spacing:0.12em;margin:0 0 8px">AAYUSH <span style="color:#a67c46">FASHION</span></h2>
      <p style="font-family:sans-serif;color:#6b6259;margin:0 0 20px">Thank you, ${order.customerName}. Your order <strong>#${order.orderCode}</strong> is confirmed.</p>
      <table style="width:100%;font-family:sans-serif;font-size:14px;border-collapse:collapse">${itemsHtml}</table>
      <p style="font-family:sans-serif;font-size:15px;margin-top:16px;text-align:right"><strong>Total: ₹${Number(
        order.total || 0
      ).toLocaleString("en-IN")}</strong></p>
      <p style="font-family:sans-serif;font-size:12px;color:#8f857b;margin-top:20px">Shipping to: ${order.shippingAddress}, ${order.shippingCity}</p>
    </div>
  `;

  return sendEmail({
    to: order.customerEmail,
    subject: `Order Confirmed — #${order.orderCode} | Aayush Fashion`,
    html,
    text: `Your Aayush Fashion order #${order.orderCode} (Total ₹${order.total}) is confirmed and being prepared for dispatch.`
  });
}

async function sendProductAlertEmail(alert, product, oldPrice) {
  const isPriceDrop = alert.alertType === "price_drop";
  const subject = isPriceDrop
    ? `Price Drop Alert: ${product.name} is now ₹${product.price.toLocaleString("en-IN")}`
    : `Back in Stock: ${product.name} | Aayush Fashion`;
  const text = isPriceDrop
    ? `${product.name} dropped from ₹${oldPrice.toLocaleString("en-IN")} to ₹${product.price.toLocaleString("en-IN")}.`
    : `${product.name} is back in stock (${product.stock} available now).`;
  const html = `
    <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#161412;padding:24px;border:1px solid #eee">
      <h2 style="font-family:Georgia,serif;letter-spacing:0.1em;margin:0 0 10px">AAYUSH <span style="color:#a67c46">FASHION</span></h2>
      <p style="font-size:15px;margin:0 0 12px">${text}</p>
      <p style="font-size:12px;color:#8f857b">You received this because you enabled an alert for ${product.name}.</p>
    </div>
  `;
  return sendEmail({ to: alert.email, subject, html, text });
}

async function sendAbandonedCartEmail(userEmail, userName, items = []) {
  const listHtml = items
    .slice(0, 5)
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${i.name} (${i.size || "One Size"}) &times; ${i.qty || 1}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right">₹${Number(
          (i.price || 0) * (i.qty || 1)
        ).toLocaleString("en-IN")}</td></tr>`
    )
    .join("");

  const html = `
    <div style="font-family:'Helvetica Neue',Arial,sans-serif;max-width:520px;margin:0 auto;background:#faf8f5;padding:30px;border:1px solid #e6dfd4;border-radius:14px;color:#161412">
      <div style="font-family:Georgia,serif;font-size:22px;letter-spacing:0.14em;margin-bottom:12px">AAYUSH <span style="color:#a67c46">FASHION</span></div>
      <p style="font-size:15px;margin:0 0 12px">Hi ${userName || "there"}, you left ${items.length} curated piece(s) waiting in your bag.</p>
      <table style="width:100%;font-size:13px;border-collapse:collapse;margin-bottom:16px">${listHtml}</table>
      <p style="font-size:13px;color:#6b6259;margin:0 0 18px">Use code <strong>AAYUSH20</strong> for 20% off or complete your look across 3+ categories for automatic 10% savings.</p>
      <a href="https://aayush-fashion.onrender.com" style="display:inline-block;background:#161412;color:#faf8f5;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:13px;font-weight:600">Return to Your Bag</a>
    </div>
  `;
  return sendEmail({
    to: userEmail,
    subject: "Your curated pieces are waiting | Aayush Fashion",
    html,
    text: `Hi ${userName || "there"}, you left ${items.length} piece(s) in your Aayush Fashion bag. Visit https://aayush-fashion.onrender.com to complete your order.`
  });
}

module.exports = {
  isEmailConfigured,
  getEmailProvider,
  sendEmail,
  sendOtpEmail,
  sendOrderConfirmationEmail,
  sendProductAlertEmail,
  sendAbandonedCartEmail
};
