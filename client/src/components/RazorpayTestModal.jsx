import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import QRCode from "qrcode";
import {
  X,
  QrCode,
  CreditCard,
  Landmark,
  Wallet,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  Clock
} from "lucide-react";
import { apiRequest, formatINR } from "../api";

const TABS = [
  { id: "qr", label: "UPI / QR", icon: QrCode },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "netbanking", label: "Netbanking", icon: Landmark },
  { id: "wallet", label: "Wallet", icon: Wallet }
];

const BANKS = ["HDFC Bank", "ICICI Bank", "State Bank of India", "Axis Bank", "Kotak Mahindra", "Yes Bank"];
const WALLETS = ["PayZapp", "Amazon Pay", "PhonePe Wallet", "Freecharge"];

export default function RazorpayTestModal({
  session,
  onClose,
  onVerified,
  onFailed,
  onSwitchCod
}) {
  const [tab, setTab] = useState("qr");
  const [qrUrl, setQrUrl] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [upiId, setUpiId] = useState("success@razorpay");
  const [cardNumber, setCardNumber] = useState("4111 1111 1111 1111");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvv, setCardCvv] = useState("123");
  const [cardName, setCardName] = useState("");
  const [cardOtpStep, setCardOtpStep] = useState(false);
  const [otp, setOtp] = useState("123456");
  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [selectedWallet, setSelectedWallet] = useState(WALLETS[0]);
  const [phase, setPhase] = useState("idle"); // idle | processing | failed
  const [stageText, setStageText] = useState("");
  const [failMessage, setFailMessage] = useState("");

  useEffect(() => {
    if (!session) return;
    setTab("qr");
    setPhase("idle");
    setFailMessage("");
    setCardOtpStep(false);
    setSecondsLeft(300);
    setUpiId("success@razorpay");
    setCardName(session.order?.customerName || "Aayush Demo");

    const payload =
      session.qrPayload ||
      `AAYUSH-FASHION-TEST-RECEIPT|ORDER:${session.order?.orderCode}|AMT:INR ${session.order?.total}|MODE:TEST`;

    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#161412", light: "#FFFFFF" }
    })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(""));
  }, [session]);

  useEffect(() => {
    if (!session || phase !== "idle") return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [session, phase]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const runVerification = async ({ channel, simulateStatus = "success" }) => {
    if (!session?.order) return;
    setPhase("processing");
    setFailMessage("");
    setStageText(
      simulateStatus === "success"
        ? "Authorizing test transaction..."
        : "Contacting test bank gateway..."
    );

    await new Promise((r) => setTimeout(r, 650));
    setStageText("Verifying HMAC-SHA256 signature with server...");
    await new Promise((r) => setTimeout(r, 550));

    try {
      const data = await apiRequest("/api/payments/razorpay/verify", {
        method: "POST",
        body: {
          orderCode: session.order.orderCode,
          razorpayOrderId: session.razorpayOrderId,
          paymentChannel: channel,
          simulateStatus
        }
      });
      onVerified(data.order);
    } catch (err) {
      setPhase("failed");
      setFailMessage(err.message || "Simulated payment failure recorded.");
      onFailed?.(err.message);
    }
  };

  const handleUpiSubmit = (e) => {
    e.preventDefault();
    const clean = upiId.trim().toLowerCase();
    const isFail = clean.startsWith("fail");
    runVerification({
      channel: "upi",
      simulateStatus: isFail ? "failed" : "success"
    });
  };

  const handleCancel = async () => {
    if (phase === "processing") return;
    if (session?.order && phase === "idle") {
      try {
        await apiRequest("/api/payments/razorpay/failed", {
          method: "POST",
          body: {
            orderCode: session.order.orderCode,
            razorpayOrderId: session.razorpayOrderId,
            reason: "Checkout closed by customer"
          }
        });
      } catch {
        // ignore cancel error
      }
    }
    onClose();
  };

  return (
    <AnimatePresence>
      {session && (
        <>
          <motion.div
            className="backdrop rzp-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleCancel}
          />
          <div className="modal-center-wrap rzp-wrap">
            <motion.div
              className="rzp-modal"
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", damping: 28, stiffness: 310 }}
              role="dialog"
              aria-modal="true"
              aria-label="Razorpay Test Mode Checkout"
            >
              {/* Header */}
              <div className="rzp-header">
                <div className="rzp-brand">
                  <div className="rzp-logo">AF</div>
                  <div>
                    <div className="rzp-merchant-row">
                      <strong>Aayush Fashion</strong>
                      <span className="rzp-test-badge">TEST MODE</span>
                    </div>
                    <p className="rzp-order-sub">
                      Order #{session.order?.orderCode} &middot; {session.razorpayOrderId}
                    </p>
                  </div>
                </div>
                <div className="rzp-header-right">
                  <div className="rzp-amount">{formatINR(session.order?.total)}</div>
                  <button
                    type="button"
                    className="rzp-close-btn"
                    onClick={handleCancel}
                    aria-label="Close payment window"
                    disabled={phase === "processing"}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Body */}
              {phase === "processing" ? (
                <div className="rzp-state-box">
                  <Loader2 size={42} className="rzp-spin" />
                  <h3>Processing Payment</h3>
                  <p>{stageText}</p>
                  <span className="rzp-secure-pill">
                    <ShieldCheck size={14} /> 256-bit HMAC Test Verification
                  </span>
                </div>
              ) : phase === "failed" ? (
                <div className="rzp-state-box failed">
                  <XCircle size={46} className="rzp-fail-icon" />
                  <h3>Test Payment Failed</h3>
                  <p>{failMessage}</p>
                  <p className="rzp-fail-meta">
                    Order #{session.order?.orderCode} marked as <strong>Failed</strong> in MongoDB Atlas. Zero real money charged.
                  </p>
                  <div className="rzp-fail-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        onClose();
                      }}
                    >
                      Try Again
                    </button>
                    {onSwitchCod && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => onSwitchCod()}
                      >
                        Switch to COD
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rzp-body">
                  {/* Method sidebar */}
                  <div className="rzp-methods" role="tablist">
                    {TABS.map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={tab === id}
                        className={`rzp-method-btn ${tab === id ? "active" : ""}`}
                        onClick={() => {
                          setTab(id);
                          setCardOtpStep(false);
                        }}
                      >
                        <Icon size={17} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Active panel */}
                  <div className="rzp-panel">
                    {tab === "qr" && (
                      <div className="rzp-qr-layout">
                        <div className="rzp-qr-card">
                          <div className="rzp-qr-frame">
                            {qrUrl ? (
                              <img src={qrUrl} alt={`Test payment QR for order ${session.order?.orderCode}`} />
                            ) : (
                              <div className="rzp-qr-loading">Generating QR...</div>
                            )}
                            <span className="rzp-scan-line" aria-hidden="true" />
                          </div>
                          <div className="rzp-qr-meta">
                            <span className="rzp-timer">
                              <Clock size={13} /> {mins}:{secs}
                            </span>
                            <span className="rzp-safe-note">Safe Test QR &bull; No Real Debit</span>
                          </div>
                          <p className="rzp-qr-hint">
                            Scan with any camera to inspect test receipt payload, or click below to simulate instant payment.
                          </p>
                          <div className="rzp-sim-row">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => runVerification({ channel: "qr", simulateStatus: "success" })}
                            >
                              <CheckCircle2 size={15} /> Simulate QR Scanned &amp; Pay
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => runVerification({ channel: "qr", simulateStatus: "failed" })}
                            >
                              Simulate Fail
                            </button>
                          </div>
                        </div>

                        <div className="rzp-divider">
                          <span>or pay via UPI ID</span>
                        </div>

                        <form className="rzp-upi-form" onSubmit={handleUpiSubmit}>
                          <input
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="success@razorpay"
                            aria-label="Test UPI ID"
                            required
                          />
                          <button type="submit" className="btn btn-primary btn-sm">
                            Verify &amp; Pay
                          </button>
                        </form>
                        <div className="rzp-chip-row">
                          <button
                            type="button"
                            className="rzp-chip ok"
                            onClick={() => setUpiId("success@razorpay")}
                          >
                            success@razorpay
                          </button>
                          <button
                            type="button"
                            className="rzp-chip err"
                            onClick={() => setUpiId("failure@razorpay")}
                          >
                            failure@razorpay
                          </button>
                        </div>
                      </div>
                    )}

                    {tab === "card" && (
                      <div className="rzp-card-tab">
                        {!cardOtpStep ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              setCardOtpStep(true);
                            }}
                            style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
                          >
                            <div className="rzp-card-note">
                              Official Razorpay test card pre-filled — no real card required.
                            </div>
                            <div className="form-field">
                              <label>Card Number</label>
                              <input
                                value={cardNumber}
                                onChange={(e) => setCardNumber(e.target.value)}
                                placeholder="4111 1111 1111 1111"
                                required
                              />
                            </div>
                            <div className="rzp-two-col">
                              <div className="form-field">
                                <label>Expiry (MM/YY)</label>
                                <input
                                  value={cardExpiry}
                                  onChange={(e) => setCardExpiry(e.target.value)}
                                  placeholder="12/28"
                                  required
                                />
                              </div>
                              <div className="form-field">
                                <label>CVV</label>
                                <input
                                  value={cardCvv}
                                  onChange={(e) => setCardCvv(e.target.value)}
                                  placeholder="123"
                                  required
                                />
                              </div>
                            </div>
                            <div className="form-field">
                              <label>Name on Card</label>
                              <input
                                value={cardName}
                                onChange={(e) => setCardName(e.target.value)}
                                required
                              />
                            </div>
                            <button type="submit" className="btn btn-primary btn-block">
                              Continue to Test OTP &mdash; {formatINR(session.order?.total)}
                            </button>
                          </form>
                        ) : (
                          <div className="rzp-otp-box">
                            <p className="eyebrow" style={{ marginBottom: "0.25rem" }}>
                              Simulated Bank 3DS OTP
                            </p>
                            <h4>Enter Test OTP</h4>
                            <p className="rzp-qr-hint">
                              Use any 6-digit code (default <strong>123456</strong>) to complete test authorization.
                            </p>
                            <input
                              className="rzp-otp-input"
                              value={otp}
                              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                              maxLength={6}
                            />
                            <div className="rzp-sim-row">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => runVerification({ channel: "card", simulateStatus: "success" })}
                              >
                                Approve Payment
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => runVerification({ channel: "card", simulateStatus: "failed" })}
                              >
                                Simulate Decline
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {tab === "netbanking" && (
                      <div className="rzp-grid-tab">
                        <p className="rzp-card-note">Select a test bank to simulate instant redirect approval.</p>
                        <div className="rzp-option-grid">
                          {BANKS.map((bank) => (
                            <button
                              key={bank}
                              type="button"
                              className={`rzp-option-card ${selectedBank === bank ? "active" : ""}`}
                              onClick={() => setSelectedBank(bank)}
                            >
                              <Landmark size={15} />
                              <span>{bank}</span>
                            </button>
                          ))}
                        </div>
                        <div className="rzp-sim-row">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => runVerification({ channel: "netbanking", simulateStatus: "success" })}
                          >
                            Pay via {selectedBank}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => runVerification({ channel: "netbanking", simulateStatus: "failed" })}
                          >
                            Simulate Fail
                          </button>
                        </div>
                      </div>
                    )}

                    {tab === "wallet" && (
                      <div className="rzp-grid-tab">
                        <p className="rzp-card-note">Select a test wallet to simulate one-tap approval.</p>
                        <div className="rzp-option-grid">
                          {WALLETS.map((w) => (
                            <button
                              key={w}
                              type="button"
                              className={`rzp-option-card ${selectedWallet === w ? "active" : ""}`}
                              onClick={() => setSelectedWallet(w)}
                            >
                              <Wallet size={15} />
                              <span>{w}</span>
                            </button>
                          ))}
                        </div>
                        <div className="rzp-sim-row">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => runVerification({ channel: "wallet", simulateStatus: "success" })}
                          >
                            Pay via {selectedWallet}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => runVerification({ channel: "wallet", simulateStatus: "failed" })}
                          >
                            Simulate Fail
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="rzp-footer">
                <span>
                  <ShieldCheck size={13} /> Secured by Razorpay Test Mode Flow (Zero KYC Sandbox)
                </span>
                <span>No real funds deducted</span>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
