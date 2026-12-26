// Unified Transactional Email Service
// Priority: 1) Free Gmail SMTP App Password (nodemailer)  2) Resend HTTP API  3) Graceful log queue

const SMTP_HOST = () => String(process.env.SMTP_HOST || "smtp.gmail.com").trim();
const SMTP_PORT = () => Number(process.env.SMTP_PORT || 465);
const SMTP_USER = () => String(process.env.SMTP_USER || "").trim();
const SMTP_PASS = () => String(process.env.SMTP_PASS || "").replace(/\s+/g, "").trim();
const RESEND_API_KEY = () => String(process.env.RESEND_API_KEY || "").trim();
const EMAIL_FROM = () =>
  String(
    process.env.EMAIL_FROM ||
      (SMTP_USER() ? `Aayush Fashion <${SMTP_USER()}>` : "Aayush Fashion <onboarding@resend.dev>")
  ).trim();

function isEmailConfigured() {
  return Boolean((SMTP_USER() && SMTP_PASS()) || RESEND_API_KEY());
}

function getEmailProvider() {
  if (SMTP_USER() && SMTP_PASS()) return "gmail-smtp";
  if (RESEND_API_KEY()) return "resend";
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

  // Lazy-require so unit tests run cleanly even before SMTP is configured
  const nodemailer = require("nodemailer");
  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
  cachedTransporterKey = key;
  return cachedTransporter;
}

async function sendEmail({ to, subject, html, text }) {
  // 1. Free Gmail SMTP App Password (works for any recipient email, ~500/day free!)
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
      return {
        sent: false,
        provider: "gmail-smtp",
        status: `SMTP delivery failed: ${err.message}`
      };
    }
  }

  // 2. Resend HTTP API fallback (3,000/mo free)
  const key = RESEND_API_KEY();
  if (key) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: EMAIL_FROM(),
          to: [to],
          subject,
          html,
          text
        })
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return {
          sent: false,
          provider: "resend",
          status: `Email delivery failed (${res.status}): ${errText.slice(0, 120)}`
        };
      }
      const data = await res.json().catch(() => ({}));
      return {
        sent: true,
        provider: "resend",
        messageId: data.id || null,
        status: `Delivered via Resend (${data.id || "ok"}).`
      };
    } catch (err) {
      return {
        sent: false,
        provider: "resend",
        status: `Email error: ${err.message}`
      };
    }
  }

  return {
    sent: false,
    provider: "none",
    status: `Queued for ${to} (configure SMTP_USER + SMTP_PASS or RESEND_API_KEY for live delivery).`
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

module.exports = {
  isEmailConfigured,
  getEmailProvider,
  sendEmail,
  sendOtpEmail,
  sendOrderConfirmationEmail,
  sendProductAlertEmail
};
