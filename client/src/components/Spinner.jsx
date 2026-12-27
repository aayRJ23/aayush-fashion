import React from "react";

export default function Spinner({ size = 14, label = "" }) {
  return (
    <span className="af-spinner-wrap" role="status" aria-live="polite">
      <span
        className="af-spinner"
        style={{ width: size, height: size, borderWidth: size >= 24 ? 2.5 : 2 }}
        aria-hidden="true"
      />
      {label ? <span>{label}</span> : null}
    </span>
  );
}
