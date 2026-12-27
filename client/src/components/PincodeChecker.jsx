import React, { useState } from "react";
import { MapPin, CheckCircle2, Truck } from "lucide-react";
import { apiRequest } from "../api";
import Spinner from "./Spinner";

export default function PincodeChecker({ compact = false }) {
  const [pin, setPin] = useState(() => {
    try {
      return localStorage.getItem("af_last_pincode") || "";
    } catch {
      return "";
    }
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");

  const check = async (e) => {
    e?.preventDefault();
    const clean = pin.replace(/\D/g, "").slice(0, 6);
    setPin(clean);
    setErr("");
    setResult(null);
    if (clean.length !== 6) {
      setErr("Enter a valid 6-digit pincode");
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest(`/api/shipping/pincode/${clean}`);
      setResult(data);
      try {
        localStorage.setItem("af_last_pincode", clean);
      } catch {}
    } catch (error) {
      setErr(error.message || "Could not check pincode.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`pincode-box ${compact ? "compact" : ""}`}>
      <form className="pincode-row" onSubmit={check}>
        <MapPin size={14} className="pincode-ico" />
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="Check delivery pincode (e.g. 400050)"
        />
        <button type="submit" className="btn btn-outline btn-xs" disabled={loading}>
          {loading ? <Spinner size={12} /> : "Check"}
        </button>
      </form>
      {err && <p className="pincode-err">{err}</p>}
      {result && (
        <div className="pincode-result">
          <CheckCircle2 size={13} color="var(--success)" />
          <div>
            <strong>
              Est. Delivery: {result.etaRange} ({result.zone})
            </strong>
            <span>
              <Truck size={11} /> {result.courier} &middot;{" "}
              {result.codAvailable ? "COD Available" : "Prepaid Only"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
