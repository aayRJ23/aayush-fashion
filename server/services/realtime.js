// Unified Real-Time Hub: Socket.IO (bidirectional rooms + presence) + SSE fallback
const { Server } = require("socket.io");

const sseClients = new Set();
let ioInstance = null;

function initSocketIO(httpServer, { verifyToken } = {}) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: true,
      credentials: true
    },
    transports: ["websocket", "polling"]
  });

  ioInstance.use((socket, next) => {
    try {
      const token =
        socket.handshake?.auth?.token ||
        String(socket.handshake?.headers?.authorization || "").replace(/^Bearer\s+/i, "");
      if (token && typeof verifyToken === "function") {
        const payload = verifyToken(token);
        if (payload?.sub) {
          socket.user = {
            id: String(payload.sub),
            role: payload.role || "customer"
          };
        }
      }
    } catch {
      // Allow anonymous guest shoppers to connect for live catalog/presence
    }
    next();
  });

  const emitPresence = () => {
    if (!ioInstance) return;
    const online = ioInstance.engine?.clientsCount || 0;
    ioInstance.emit("presence:count", { online, sseClients: sseClients.size });
  };

  const emitProductViewers = (productId) => {
    if (!ioInstance || !productId) return;
    const room = ioInstance.sockets.adapter.rooms.get(`product:${productId}`);
    const count = room ? room.size : 0;
    ioInstance.to(`product:${productId}`).emit("product:viewers", { productId, count });
    ioInstance.to("global").emit("product:viewers_summary", { productId, count });
  };

  ioInstance.on("connection", (socket) => {
    socket.join("global");
    socket.watchedProducts = new Set();
    if (socket.user?.id) socket.join(`user:${socket.user.id}`);
    if (socket.user?.role === "admin") socket.join("admin");

    emitPresence();

    socket.on("order:subscribe", (orderCode) => {
      const clean = String(orderCode || "").replace(/^#/, "").trim().toUpperCase();
      if (/^AF-\d{4,6}$/.test(clean)) {
        socket.join(`order:${clean}`);
      }
    });

    socket.on("order:unsubscribe", (orderCode) => {
      const clean = String(orderCode || "").replace(/^#/, "").trim().toUpperCase();
      if (clean) socket.leave(`order:${clean}`);
    });

    socket.on("product:join", (productId) => {
      const pid = String(productId || "").trim().slice(0, 40);
      if (!pid) return;
      socket.join(`product:${pid}`);
      socket.watchedProducts.add(pid);
      emitProductViewers(pid);
    });

    socket.on("product:leave", (productId) => {
      const pid = String(productId || "").trim().slice(0, 40);
      if (!pid) return;
      socket.leave(`product:${pid}`);
      socket.watchedProducts.delete(pid);
      emitProductViewers(pid);
    });

    socket.on("support:join", (conversationId) => {
      const cid = String(conversationId || "").trim().slice(0, 80);
      if (!cid) return;
      socket.join(`support:${cid}`);
    });

    socket.on("support:leave", (conversationId) => {
      const cid = String(conversationId || "").trim().slice(0, 80);
      if (!cid) return;
      socket.leave(`support:${cid}`);
    });

    socket.on("support:typing", ({ conversationId, isTyping, senderName, senderRole }) => {
      const cid = String(conversationId || "").trim().slice(0, 80);
      if (!cid) return;
      socket.to(`support:${cid}`).emit("support:typing", {
        conversationId: cid,
        isTyping: Boolean(isTyping),
        senderName: String(senderName || "Concierge").slice(0, 40),
        senderRole: senderRole === "admin" ? "admin" : "customer"
      });
      if (senderRole !== "admin") {
        ioInstance.to("admin").emit("support:typing", {
          conversationId: cid,
          isTyping: Boolean(isTyping),
          senderName: String(senderName || "Customer").slice(0, 40),
          senderRole: "customer"
        });
      }
    });

    socket.on("disconnect", () => {
      const watched = Array.from(socket.watchedProducts || []);
      setTimeout(() => {
        emitPresence();
        for (const pid of watched) emitProductViewers(pid);
      }, 150);
    });
  });

  return ioInstance;
}

function getRealtimeRoomStats() {
  if (!ioInstance) return { sockets: 0, sseClients: sseClients.size, rooms: 0, activeProducts: [] };
  const rooms = ioInstance.sockets.adapter.rooms;
  const activeProducts = [];
  let customRooms = 0;
  for (const [name, members] of rooms.entries()) {
    if (name.includes(":")) customRooms += 1;
    if (name.startsWith("product:") && members.size > 0) {
      activeProducts.push({ productId: name.slice(8), viewers: members.size });
    }
  }
  return {
    sockets: ioInstance.engine?.clientsCount || 0,
    sseClients: sseClients.size,
    rooms: customRooms,
    activeProducts: activeProducts.sort((a, b) => b.viewers - a.viewers).slice(0, 10)
  };
}

function getIO() {
  return ioInstance;
}

function getOnlineCount() {
  return (ioInstance?.engine?.clientsCount || 0) + sseClients.size;
}

function getSSEClientCount() {
  return sseClients.size + (ioInstance?.engine?.clientsCount || 0);
}

// Legacy SSE support (kept for zero-downtime backwards compatibility)
function registerSSE(req, res, filter = {}) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  const client = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    res,
    orderCode: filter.orderCode ? String(filter.orderCode).replace(/^#/, "").toUpperCase() : null,
    userId: filter.userId ? String(filter.userId) : null,
    role: filter.role || "public"
  };

  sseClients.add(client);
  sendSSE(client, "connected", {
    clientId: client.id,
    connectedAt: new Date().toISOString(),
    subscribers: getOnlineCount()
  });

  const keepAlive = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(client);
    }
  }, 25_000);
  if (typeof keepAlive.unref === "function") keepAlive.unref();

  req.on("close", () => {
    clearInterval(keepAlive);
    sseClients.delete(client);
  });
}

function sendSSE(client, event, payload) {
  try {
    client.res.write(`event: ${event}\n`);
    client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    sseClients.delete(client);
  }
}

// ---- Broadcast helpers across BOTH Socket.IO rooms & SSE ----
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

  if (ioInstance) {
    const socketEvent = event.replace("_", ":"); // order_created -> order:created
    ioInstance.to("admin").emit(socketEvent, payload);
    if (code) ioInstance.to(`order:${code}`).emit(socketEvent, payload);
    if (orderData?.userId) ioInstance.to(`user:${String(orderData.userId)}`).emit(socketEvent, payload);
  }

  for (const client of sseClients) {
    const matchesOrder = client.orderCode && client.orderCode === code;
    const isAdmin = client.role === "admin";
    const isUser = client.userId && String(orderData?.userId || "") === client.userId;
    if (isAdmin || matchesOrder || isUser) {
      sendSSE(client, event, payload);
    }
  }
}

function broadcastAdminAlert(event, data) {
  const payload = { ...data, timestamp: new Date().toISOString() };
  if (ioInstance) {
    ioInstance.to("admin").emit(`admin:${event}`, payload);
  }
  for (const client of sseClients) {
    if (client.role === "admin") sendSSE(client, event, payload);
  }
}

function broadcastCatalogChanged(reason = "updated", product = null) {
  if (ioInstance) {
    ioInstance.to("global").emit("catalog:changed", {
      reason,
      product,
      timestamp: new Date().toISOString()
    });
  }
}

function broadcastStockUpdate(items = []) {
  if (ioInstance && items.length) {
    ioInstance.to("global").emit("catalog:stock_updated", {
      items,
      timestamp: new Date().toISOString()
    });
  }
}

function broadcastReviewCreated(review) {
  if (ioInstance && review) {
    ioInstance.to("global").emit("review:created", { review });
    ioInstance.to("admin").emit("admin:review_created", { review });
  }
}

function broadcastPromosChanged() {
  if (ioInstance) {
    ioInstance.to("global").emit("promos:changed", { timestamp: new Date().toISOString() });
  }
}

function broadcastToUser(userId, event, payload) {
  if (ioInstance && userId) {
    ioInstance.to(`user:${String(userId)}`).emit(event, payload);
  }
}

function broadcastNotification(notification) {
  if (!ioInstance || !notification) return;
  const payload = { notification };
  if (notification.recipientRole === "all") {
    ioInstance.to("global").emit("notification:new", payload);
  } else if (notification.recipientRole === "admin") {
    ioInstance.to("admin").emit("notification:new", payload);
  } else if (notification.recipientId) {
    ioInstance.to(`user:${String(notification.recipientId)}`).emit("notification:new", payload);
  }
}

function broadcastNotificationSync(userId, event, payload = {}) {
  if (ioInstance && userId) {
    ioInstance.to(`user:${String(userId)}`).emit(event, payload);
  }
}

function broadcastFlashSale(sale) {
  if (ioInstance) {
    ioInstance.to("global").emit("flash_sale:updated", { sale: sale || null });
  }
}

function broadcastSupportMessage(conversationId, message) {
  if (!ioInstance || !message) return;
  ioInstance.to(`support:${conversationId}`).emit("support:message", { conversationId, message });
  ioInstance.to("admin").emit("support:message", { conversationId, message });
}

function broadcastSupportRead(conversationId, readerRole) {
  if (!ioInstance) return;
  ioInstance.to(`support:${conversationId}`).emit("support:read", { conversationId, readerRole });
  ioInstance.to("admin").emit("support:read", { conversationId, readerRole });
}

function broadcastReviewHelpful(reviewId, helpfulCount, helpfulVotes) {
  if (ioInstance) {
    ioInstance.to("global").emit("review:helpful", { reviewId, helpfulCount, helpfulVotes });
  }
}

module.exports = {
  initSocketIO,
  getIO,
  getOnlineCount,
  getSSEClientCount,
  getRealtimeRoomStats,
  registerSSE,
  broadcastOrderEvent,
  broadcastAdminAlert,
  broadcastCatalogChanged,
  broadcastStockUpdate,
  broadcastReviewCreated,
  broadcastReviewHelpful,
  broadcastPromosChanged,
  broadcastToUser,
  broadcastNotification,
  broadcastNotificationSync,
  broadcastFlashSale,
  broadcastSupportMessage,
  broadcastSupportRead
};
