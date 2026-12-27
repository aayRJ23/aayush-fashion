import React from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ShieldCheck, FileText } from "lucide-react";

export default function LegalPage({ type = "privacy", onBackHome }) {
  const isPrivacy = type === "privacy";

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="page-shell"
    >
      <div className="container" style={{ maxWidth: 820 }}>
        <div className="page-head">
          <div>
            <p className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {isPrivacy ? <ShieldCheck size={13} /> : <FileText size={13} />}
              Aayush Fashion Legal
            </p>
            <h1 className="section-title">{isPrivacy ? "Privacy Policy" : "Terms of Service"}</h1>
          </div>
          <button className="btn btn-outline btn-sm" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Store
          </button>
        </div>

        <article className="profile-card legal-body">
          {isPrivacy ? (
            <>
              <p className="legal-updated">Effective Date: December 2026</p>
              <h3>1. Information We Collect</h3>
              <p>
                When you create an account, place an order, or sign in via Google or Email OTP, we collect only
                the information required to fulfill your shopping experience: your name, verified email address,
                optional phone number, saved shipping addresses, and style/fit preferences.
              </p>
              <h3>2. How We Use Your Data</h3>
              <p>
                Your information is used strictly to process orders, send one-time verification codes, deliver
                order updates and price/restock alerts you opt into, personalize size recommendations, and sync
                your cloud wishlist across devices. We never sell personal data to third parties.
              </p>
              <h3>3. Security &amp; Authentication</h3>
              <p>
                Passwords and OTP codes are cryptographically hashed before storage. OTPs automatically expire
                after 5 minutes. Sessions are protected using signed tokens, HTTPS transport, security headers,
                and rate limiting.
              </p>
              <h3>4. AI Features &amp; Media</h3>
              <p>
                When using the Style Concierge or Visual Search, prompts and uploaded images are analyzed solely
                to return matching catalog recommendations and are not permanently stored.
              </p>
              <h3>5. Contact &amp; Data Deletion</h3>
              <p>
                You can update or remove your saved addresses and alerts anytime inside <strong>My Profile</strong>.
                For account deletion requests, email <strong>rajaayush248@gmail.com</strong>.
              </p>
            </>
          ) : (
            <>
              <p className="legal-updated">Effective Date: December 2026</p>
              <h3>1. Use of the Storefront</h3>
              <p>
                Aayush Fashion is a contemporary apparel &amp; editorial storefront. By creating an account or
                placing an order, you agree to provide accurate shipping details and keep your account credentials
                confidential.
              </p>
              <h3>2. Pricing, Promotions &amp; Rewards</h3>
              <p>
                All prices are listed in Indian Rupees (₹ INR) inclusive of applicable taxes. Promo codes and the
                automatic 10% Complete Look bundle privilege apply the single best eligible discount per order.
                Reward points (5% earned per order) may be redeemed up to 25% of an order&apos;s subtotal value.
              </p>
              <h3>3. Payments &amp; Checkout</h3>
              <p>
                Online checkout is processed via encrypted payment gateways alongside Cash on Delivery. Duplicate
                order submissions are prevented via idempotent checkout protection.
              </p>
              <h3>4. Cancellations, Returns &amp; Exchanges</h3>
              <p>
                Orders in <strong>Placed</strong> or <strong>Packed</strong> status can be cancelled directly from{" "}
                <strong>My Orders</strong> with instant inventory restoration. Delivered orders are eligible for
                return or exchange requests within 14 days subject to studio approval.
              </p>
              <h3>5. Contact</h3>
              <p>
                Questions regarding orders or these terms may be sent to{" "}
                <strong>rajaayush248@gmail.com</strong>.
              </p>
            </>
          )}
        </article>
      </div>
    </motion.section>
  );
}
