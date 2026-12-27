import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Send, Check, CheckCheck, Headphones } from "lucide-react";
import { apiRequest } from "../api";
import { getSocket } from "../socket";

function getGuestCid() {
  try {
    let cid = localStorage.getItem("af_support_guest_cid");
    if (!cid) {
      cid = `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem("af_support_guest_cid", cid);
    }
    return cid;
  } catch {
    return `guest-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export default function LiveSupportModal({ open, onClose, user, initialOrderCode = "" }) {
  const cid = user?.id ? `user-${user.id}` : getGuestCid();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [orderTag, setOrderTag] = useState(initialOrderCode || "");
  const [peerTyping, setPeerTyping] = useState(false);
  const [connected, setConnected] = useState(false);
  const endRef = useRef(null);
  const typingTimerRef = useRef(null);

  useEffect(() => {
    setOrderTag(initialOrderCode || "");
  }, [initialOrderCode]);

  useEffect(() => {
    if (!open) return;
    apiRequest(`/api/support/messages/${encodeURIComponent(cid)}`)
      .then((d) => setMessages(d.messages || []))
      .catch(() => setMessages([]));
    apiRequest("/api/support/read", {
      method: "POST",
      body: { conversationId: cid }
    }).catch(() => {});

    const socket = getSocket();
    setConnected(Boolean(socket.connected));
    socket.emit("support:join", cid);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onMsg = ({ conversationId, message }) => {
      if (conversationId !== cid || !message) return;
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      if (message.senderRole === "admin") {
        apiRequest("/api/support/read", {
          method: "POST",
          body: { conversationId: cid }
        }).catch(() => {});
      }
    };
    const onTyping = ({ conversationId, isTyping, senderRole }) => {
      if (conversationId === cid && senderRole === "admin") {
        setPeerTyping(Boolean(isTyping));
      }
    };
    const onRead = ({ conversationId, readerRole }) => {
      if (conversationId === cid && readerRole === "admin") {
        setMessages((prev) => prev.map((m) => ({ ...m, readByAdmin: true })));
      }
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("support:message", onMsg);
    socket.on("support:typing", onTyping);
    socket.on("support:read", onRead);

    return () => {
      socket.emit("support:leave", cid);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("support:message", onMsg);
      socket.off("support:typing", onTyping);
      socket.off("support:read", onRead);
    };
  }, [open, cid]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, peerTyping, open]);

  const handleTyping = (val) => {
    setText(val);
    const socket = getSocket();
    socket.emit("support:typing", {
      conversationId: cid,
      isTyping: val.trim().length > 0,
      senderName: user?.name || "Shopper",
      senderRole: "customer"
    });
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.emit("support:typing", {
        conversationId: cid,
        isTyping: false,
        senderName: user?.name || "Shopper",
        senderRole: "customer"
      });
    }, 1500);
  };

  const send = async (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    setText("");
    const socket = getSocket();
    socket.emit("support:typing", {
      conversationId: cid,
      isTyping: false,
      senderName: user?.name || "Shopper",
      senderRole: "customer"
    });
    try {
      const res = await apiRequest("/api/support/messages", {
        method: "POST",
        body: {
          conversationId: cid,
          text: clean,
          orderCode: orderTag.trim() || undefined,
          customerName: user?.name || "Guest Shopper"
        }
      });
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
    } catch {
      // ignore
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            className="side-drawer support-drawer"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 290 }}
          >
            <div className="drawer-header">
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                <div className="support-avatar">
                  <Headphones size={17} />
                </div>
                <div>
                  <h2 className="drawer-title" style={{ fontSize: "1.15rem" }}>Live Concierge</h2>
                  <span className="drawer-sub">
                    {connected ? "Connected • Real-Time Support" : "Reconnecting..."}
                  </span>
                </div>
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close live concierge">
                <X size={20} />
              </button>
            </div>

            <div className="support-tag-bar">
              <input
                value={orderTag}
                onChange={(e) => setOrderTag(e.target.value.toUpperCase())}
                placeholder="Optional order ID (e.g. AF-854210)"
              />
            </div>

            <div className="support-messages">
              {messages.length === 0 ? (
                <div className="support-empty">
                  <Headphones size={28} />
                  <strong>Speak directly with our Atelier Team</strong>
                  <p>Ask about sizing, express dispatch, custom styling, or any order update — our team replies live.</p>
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.senderRole === "customer";
                  return (
                    <div key={m.id} className={`support-bubble-row ${mine ? "mine" : "theirs"}`}>
                      <div className="support-bubble">
                        {m.orderCode && <span className="support-order-chip">#{m.orderCode}</span>}
                        <p>{m.text}</p>
                        <div className="support-bubble-meta">
                          <span>
                            {new Date(m.createdAt).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit"
                            })}
                          </span>
                          {mine &&
                            (m.readByAdmin ? (
                              <CheckCheck size={12} color="var(--accent)" />
                            ) : (
                              <Check size={12} />
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              {peerTyping && (
                <div className="support-typing">Concierge is typing...</div>
              )}
              <div ref={endRef} />
            </div>

            <form className="support-input-bar" onSubmit={send}>
              <input
                value={text}
                onChange={(e) => handleTyping(e.target.value)}
                placeholder="Type your message to our concierge..."
              />
              <button type="submit" className="btn btn-primary btn-sm" aria-label="Send">
                <Send size={15} />
              </button>
            </form>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
