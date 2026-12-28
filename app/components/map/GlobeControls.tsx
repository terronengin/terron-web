"use client";

import React from "react";

export type GlobeStyleKey = "uydu" | "gece";

export const GLOBE_STYLES: Record<GlobeStyleKey, { url: string; label: string }> = {
  uydu: { url: "mapbox://styles/mapbox/satellite-streets-v12", label: "Uydu" },
  gece: { url: "mapbox://styles/mapbox/dark-v11", label: "Gece" },
};

/** Atmosfer + uzay: küre görünümünde dünyanın kenarındaki mavi hale ve yıldızlar. */
export const GLOBE_FOG: Record<GlobeStyleKey, Record<string, unknown>> = {
  uydu: {
    range: [0.8, 8],
    color: "rgba(186, 210, 255, 0.55)",
    "high-color": "rgba(36, 92, 223, 0.9)",
    "horizon-blend": 0.05,
    "space-color": "#02040b",
    "star-intensity": 0.55,
  },
  gece: {
    range: [0.8, 8],
    color: "rgba(30, 38, 60, 0.9)",
    "high-color": "rgba(227, 195, 119, 0.35)",
    "horizon-blend": 0.06,
    "space-color": "#020308",
    "star-intensity": 0.7,
  },
};

const btn: React.CSSProperties = {
  height: 34,
  padding: "0 12px",
  border: "none",
  background: "transparent",
  color: "rgba(255,255,255,0.72)",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  borderRadius: 10,
  letterSpacing: 0.2,
};

export function GlobeControls({
  styleKey,
  onStyle,
  onWorld,
  onTurkey,
}: {
  styleKey: GlobeStyleKey;
  onStyle: (k: GlobeStyleKey) => void;
  onWorld: () => void;
  onTurkey: () => void;
}) {
  return (
    <div
      style={{
        position: "absolute",
        right: 12,
        top: 12,
        zIndex: 5,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        alignItems: "flex-end",
        pointerEvents: "auto",
      }}
    >
      <div
        style={{
          display: "flex",
          gap: 2,
          padding: 3,
          borderRadius: 13,
          background: "rgba(8,11,18,0.72)",
          border: "1px solid rgba(255,255,255,0.10)",
          backdropFilter: "blur(14px)",
          boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
        }}
      >
        {(Object.keys(GLOBE_STYLES) as GlobeStyleKey[]).map((k) => (
          <button
            key={k}
            onClick={() => onStyle(k)}
            style={{
              ...btn,
              background: styleKey === k ? "rgba(227,195,119,0.16)" : "transparent",
              color: styleKey === k ? "#E9CC85" : btn.color,
            }}
          >
            {GLOBE_STYLES[k].label}
          </button>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          gap: 2,
          padding: 3,
          borderRadius: 13,
          background: "rgba(8,11,18,0.72)",
          border: "1px solid rgba(255,255,255,0.10)",
          backdropFilter: "blur(14px)",
        }}
      >
        <button onClick={onWorld} style={btn} title="Dünyayı göster">
          🌍 Dünya
        </button>
        <button onClick={onTurkey} style={btn} title="Türkiye'ye git">
          Türkiye
        </button>
      </div>
    </div>
  );
}
