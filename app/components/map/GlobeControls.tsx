"use client";

import React from "react";

export type GlobeStyleKey = "obsidyen" | "uydu";

export const GLOBE_STYLES: Record<GlobeStyleKey, { url: string; label: string }> = {
  obsidyen: { url: "mapbox://styles/mapbox/dark-v11", label: "Obsidyen" },
  uydu: { url: "mapbox://styles/mapbox/satellite-streets-v12", label: "Uydu" },
};

/** Atmosfer + uzay. Obsidyen: simsiyah uzay, kürenin kenarında ince altın bir ufuk çizgisi. */
export const GLOBE_FOG: Record<GlobeStyleKey, Record<string, unknown>> = {
  obsidyen: {
    range: [0.9, 9],
    color: "rgba(10, 10, 12, 1)",
    "high-color": "rgba(201, 168, 94, 0.14)",
    "horizon-blend": 0.025,
    "space-color": "#000000",
    "star-intensity": 0.12,
  },
  uydu: {
    range: [0.8, 8],
    color: "rgba(186, 210, 255, 0.55)",
    "high-color": "rgba(36, 92, 223, 0.9)",
    "horizon-blend": 0.05,
    "space-color": "#02040b",
    "star-intensity": 0.55,
  },
};

const btn: React.CSSProperties = {
  height: 34,
  padding: "0 12px",
  border: "none",
  background: "transparent",
  color: "var(--t-text-2)",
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
          background: "color-mix(in srgb, var(--t-surface) 86%, transparent)",
          border: "1px solid var(--t-line)",
          backdropFilter: "blur(14px)",
          boxShadow: "var(--t-shadow)",
        }}
      >
        {(Object.keys(GLOBE_STYLES) as GlobeStyleKey[]).map((k) => (
          <button
            key={k}
            onClick={() => onStyle(k)}
            style={{
              ...btn,
              background: styleKey === k ? "var(--t-accent-soft)" : "transparent",
              color: styleKey === k ? "var(--t-accent)" : btn.color,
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
          background: "color-mix(in srgb, var(--t-surface) 86%, transparent)",
          border: "1px solid var(--t-line)",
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
