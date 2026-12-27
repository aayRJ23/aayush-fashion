import React, { useState, useEffect } from "react";
import { Zap } from "lucide-react";

function formatLeft(ms) {
  if (ms <= 0) return null;
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function FlashSaleBanner({ sale, onShopNow }) {
  const [left, setLeft] = useState(() =>
    sale?.endsAt ? new Date(sale.endsAt).getTime() - Date.now() : 0
  );

  useEffect(() => {
    if (!sale?.endsAt) {
      setLeft(0);
      return;
    }
    const tick = () => setLeft(new Date(sale.endsAt).getTime() - Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sale?.endsAt]);

  const timer = formatLeft(left);
  if (!sale || !timer) return null;

  return (
    <div className="flash-sale-bar" role="status" aria-live="polite">
      <div className="container flash-sale-inner">
        <div className="flash-sale-copy">
          <Zap size={14} fill="currentColor" />
          <strong>{sale.title}</strong>
          <span className="flash-sale-pct">EXTRA {sale.discountPercent}% OFF</span>
          <span className="flash-sale-sub">Applied automatically at checkout</span>
        </div>
        <div className="flash-sale-right">
          <span className="flash-timer">{timer}</span>
          {onShopNow && (
            <button type="button" className="flash-cta" onClick={onShopNow}>
              Shop Drop &rarr;
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
