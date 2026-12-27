import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MessageCircle, X, RotateCcw, Send, Sparkles, ChevronRight, Mic, MicOff } from "lucide-react";
import { apiRequest, formatINR } from "../api";
import useVoiceInput from "../hooks/useVoiceInput";

export default function Chatbot({ onQuickView, onJumpCategory, onApplyPromo, onNavigate, onAddBundle, onOpenLiveSupport }) {
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [aiStatus, setAiStatus] = useState("Personal Fashion Concierge");
  const [messages, setMessages] = useState([
    {
      id: "greet",
      sender: "bot",
      text: "Welcome to Aayush Fashion! I'm your personal stylist.\nAsk me for outfit ideas (\"Black party outfit under 8000\"), seasonal offers, sizing help, or live order tracking (#AF-854210).",
      actions: [
        { label: "Build Party Look", type: "prompt", value: "Build a black party outfit under 8000" },
        { label: "Best Offers", type: "prompt", value: "Show best offers" },
        { label: "Track #AF-854210", type: "prompt", value: "Track #AF-854210" }
      ]
    }
  ]);

  const endRef = useRef(null);

  const { listening, toggleVoice } = useVoiceInput({
    onResult: (transcript) => {
      setInput(transcript);
      sendMessage(transcript);
    },
    onUnsupported: (msg) =>
      setMessages((prev) => [...prev, { id: Date.now() + "v", sender: "bot", text: msg }])
  });

  useEffect(() => {
    const t = setTimeout(() => {
      if (!open) setTeaser(true);
    }, 3200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing, open]);

  const sendMessage = async (text) => {
    const clean = text.trim();
    if (!clean) return;
    setInput("");
    setMessages((prev) => [...prev, { id: Date.now() + "u", sender: "user", text: clean }]);
    setTyping(true);
    try {
      const data = await apiRequest("/api/chat", {
        method: "POST",
        timeoutMs: 22000,
        body: { message: clean }
      });
      await new Promise((r) => setTimeout(r, 340));
      if (data.aiMode === "gemini") setAiStatus("AI Personal Stylist • Online");
      else setAiStatus("Personal Fashion Concierge");
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + "b",
          sender: "bot",
          text: (data.reply || "").replace(/\*\*/g, ""),
          products: data.products || [],
          actions: data.actions || [],
          toolUsed: data.toolUsed || null
        }
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + "e",
          sender: "bot",
          text: "Server se connect nahi ho paya — ek second mein phir try karo!"
        }
      ]);
    } finally {
      setTyping(false);
    }
  };

  const handleAction = (act) => {
    if (act.type === "prompt") sendMessage(act.value);
    else if (act.type === "promo") {
      onApplyPromo(act.value);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + "p",
          sender: "bot",
          text: `Promo code ${act.value} aapke shopping bag mein apply ho gaya!`
        }
      ]);
    } else if (act.type === "category") {
      setOpen(false);
      onJumpCategory(act.value);
    } else if (act.type === "add_bundle" && onAddBundle) {
      onAddBundle(act.value);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + "bd",
          sender: "bot",
          text: "Complete look ke saare matching pieces aapke Shopping Bag mein add kar diye!"
        }
      ]);
    } else if (act.type === "view") {
      setOpen(false);
      onNavigate(act.value);
    }
  };

  return (
    <div className="chatbot-widget">
      <AnimatePresence>
        {teaser && !open && (
          <motion.button
            initial={{ opacity: 0, y: 10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.94 }}
            className="chatbot-teaser"
            onClick={() => {
              setTeaser(false);
              setOpen(true);
            }}
          >
            <span>
              Ask <strong>Aayush Stylist</strong>
            </span>
            <Sparkles size={13} color="var(--accent)" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.88 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="chatbot-window"
            role="dialog"
            aria-label="Aayush Stylist Live Concierge"
          >
            <div className="chatbot-header">
              <div className="chatbot-agent">
                <div className="chatbot-avatar">
                  AF
                  <i className="status-dot" />
                </div>
                <div>
                  <h3 className="chatbot-name">Aayush Stylist</h3>
                  <p className="chatbot-status">{aiStatus}</p>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.2rem" }}>
                <button
                  className="icon-btn"
                  style={{ color: "#faf8f5", width: 32, height: 32 }}
                  title="Reset chat"
                  onClick={() =>
                    setMessages([
                      {
                        id: "reset",
                        sender: "bot",
                        text: "Fresh start! Batao kya dhundh rahe ho — Offers, Men, Women, Kids, Footwear, ya Order Tracking?"
                      }
                    ])
                  }
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  className="icon-btn"
                  style={{ color: "#faf8f5", width: 32, height: 32 }}
                  title="Close"
                  onClick={() => setOpen(false)}
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="chatbot-demo-strip" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
              <span>Personal Styling &bull; Outfit Bundles</span>
              {onOpenLiveSupport && (
                <button
                  type="button"
                  className="chatbot-live-esc"
                  onClick={() => {
                    setOpen(false);
                    onOpenLiveSupport();
                  }}
                >
                  Live Concierge &rarr;
                </button>
              )}
            </div>

            <div className="chatbot-messages">
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`chat-msg ${m.sender}`}
                >
                  <div className="chat-bubble">
                    {m.text}
                    {m.products?.length > 0 && (
                      <div className="chat-products">
                        {m.products.map((p) => (
                          <button
                            key={p.id}
                            className="chat-product-card"
                            onClick={() => {
                              setOpen(false);
                              onQuickView(p);
                            }}
                          >
                            <img src={p.image} alt={p.name} />
                            <div className="chat-product-meta">
                              <strong>{p.name}</strong>
                              <span>
                                {formatINR(p.price)} &middot; &#9733; {Number(p.rating).toFixed(1)}
                              </span>
                            </div>
                            <ChevronRight size={15} color="var(--accent)" />
                          </button>
                        ))}
                      </div>
                    )}
                    {m.actions?.length > 0 && (
                      <div className="chat-inline-actions">
                        {m.actions.map((a, i) => (
                          <button
                            key={i}
                            className="chat-action-btn"
                            onClick={() => handleAction(a)}
                          >
                            {a.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
              {typing && (
                <div className="chat-msg bot">
                  <div className="chat-bubble">
                    <div className="typing-dots">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            <div className="chatbot-chips">
              {["Shaadi outfit", "Party look", "Offers", "Footwear", "Size help", "Track #AF-854210"].map((chip) => (
                <button key={chip} onClick={() => sendMessage(chip)}>
                  {chip}
                </button>
              ))}
            </div>

            <form
              className="chatbot-input-bar"
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={listening ? "Listening..." : "Ask styles, offers, #AF-854210..."}
              />
              <button
                className={`chatbot-mic-btn ${listening ? "listening" : ""}`}
                type="button"
                onClick={toggleVoice}
                aria-label="Voice input"
                title={listening ? "Stop listening" : "Speak to stylist"}
              >
                {listening ? <MicOff size={15} /> : <Mic size={15} />}
              </button>
              <button className="chatbot-send-btn" type="submit" aria-label="Send">
                <Send size={15} />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        whileHover={{ scale: 1.07, y: -2 }}
        whileTap={{ scale: 0.93 }}
        className="chatbot-fab"
        onClick={() => {
          setTeaser(false);
          setOpen((v) => !v);
        }}
        aria-label="Toggle Aayush Stylist chat"
      >
        {!open && <span className="fab-ring" />}
        <AnimatePresence mode="wait">
          <motion.span
            key={open ? "close" : "chat"}
            initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: 90, opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.2 }}
            style={{ display: "flex" }}
          >
            {open ? <X size={24} /> : <MessageCircle size={24} />}
          </motion.span>
        </AnimatePresence>
        <span className="fab-online-dot" />
      </motion.button>
    </div>
  );
}
