// Server-Sent Events (SSE) hub for real-time order tracking & admin studio notifications
const clients = new Set();

function registerSSE(req, res, filter = {}) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // prevents Nginx/Render proxy buffering
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  const client = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    res,
    orderCode: filter.orderCode ? String(filter.orderCode).replace(/^#/, "").toUpperCase() : null,
    userId: filter.userId ? String(filter.userId) : null,
    role: filter.role || "public"
  };

  clients.add(client);
  sendToClient(client, "connected", {
    clientId: client.id,
    connectedAt: new Date().toISOString(),
    subscribers: clients.size
  });

  const keepAlive = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(keepAlive);
      clients.delete(client);
    }
  }, 25_000);
  if (typeof keepAlive.unref === "function") keepAlive.unref();

  req.on("close", () => {
    clearInterval(keepAlive);
    clients.delete(client);
  });
}

function sendToClient(client, event, payload) {
  try {
    client.res.write(`event: ${event}\n`);
    client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    clients.delete(client);
  }
}

function broadcastOrderEvent(event, orderData) {
  const code = String(orderData?.orderCode || "").replace(/^#/, "").toUpperCase();
  const payload = {
    event,
    orderCode: code,
    status: orderData?.status,
    paymentStatus: orderData?.paymentStatus,
    total: orderData?.total,
    shippingCity: orderData?.shippingCity,
    updatedAt: new Date().toISOString(),
    order: orderData
  };

  for (const client of clients) {
    const matchesOrder = client.orderCode && client.orderCode === code;
    const isAdmin = client.role === "admin";
    const isAllListener = !client.orderCode && client.role !== "admin";
    // Send specific order updates to matching trackers, all to admins, and summary to user stream if user matches
    if (isAdmin || matchesOrder || (isAllListener && client.userId && String(orderData?.userId || "") === client.userId)) {
      sendToClient(client, event, payload);
    }
  }
}

function broadcastAdminAlert(event, data) {
  for (const client of clients) {
    if (client.role === "admin") {
      sendToClient(client, event, { ...data, timestamp: new Date().toISOString() });
    }
  }
}

function getSSEClientCount() {
  return clients.size;
}

module.exports = {
  registerSSE,
  broadcastOrderEvent,
  broadcastAdminAlert,
  getSSEClientCount
};
