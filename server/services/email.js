// Optional transactional email service using Resend HTTP API (zero extra dependencies).
// Set RESEND_API_KEY (and optional EMAIL_FROM) in server/.env to deliver real emails.

const RESEND_API_KEY = () => String(process.env.RESEND_API_KEY || "").trim();
const EMAIL_FROM = () => String(process.env.EMAIL_FROM || "Aayush Fashion <onboarding@resend.dev>").trim();

async function sendEmail({ to, subject, html, text }) {
  const key = RESEND_API_KEY();
  if (!key) {
    return {
      sent: false,
      provider: "none",
      status: `Queued for ${to} (configure RESEND_API_KEY to enable live email delivery).`
    };
  }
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
  sendEmail,
  sendOrderConfirmationEmail,
  sendProductAlertEmail
};
