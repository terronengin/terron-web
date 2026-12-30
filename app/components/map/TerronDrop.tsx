/**
 * Rev.03/01: Terron damlası — simetrik form; üstü yumuşak yuvarlak, altı ince bir noktaya daralır.
 * Mat bej (Gündüz) / grafit (Gece) yüzey, ince altın kontur, okunaklı sayı. Neon, parlama, uzun çubuk ve taşkın gölge yok.
 * label null → tekil arsa (küçük nokta); label → küme sayısı. Tam adet ve bölge adı hover/tap kartında gösterilir.
 */
import React from "react";

export const DROP_TOKENS = {
  gunduz: { fill: "#f3ecdc", stroke: "#a9823b", text: "#172b32", dot: "#8a6a2b", shadow: "rgba(23,43,50,0.22)" },
  gece: { fill: "#26323a", stroke: "#d9b868", text: "#f1f4f4", dot: "#d9b868", shadow: "rgba(0,0,0,0.45)" },
} as const;

/** 1.000+ için kısaltma: 1.240 → "1,2B", 12.400 → "12B". */
export function compactCount(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return (k < 10 ? k.toFixed(1).replace(".", ",").replace(",0", "") : String(Math.round(k))) + "B";
}

/** SVG path (28×36 kutu): uç noktası (14,35). */
export const DROP_PATH = "M14 35 C10.5 29 2 22.5 2 13.5 A12 12 0 0 1 26 13.5 C26 22.5 17.5 29 14 35 Z";

export function TerronDrop({
  label,
  tema = "gunduz",
  size = 30,
  selected = false,
}: {
  label: string | null;
  tema?: "gunduz" | "gece";
  size?: number;
  selected?: boolean;
}) {
  const t = DROP_TOKENS[tema];
  const h = (size * 36) / 28;
  const fs = label && label.length >= 3 ? 9 : 10.5;
  return (
    <svg width={size} height={h} viewBox="0 0 28 36" aria-hidden style={{ display: "block", filter: `drop-shadow(0 1.5px 2px ${t.shadow})`, overflow: "visible" }}>
      <path d={DROP_PATH} fill={t.fill} stroke={t.stroke} strokeWidth={selected ? 2 : 1.15} />
      {label ? (
        <text x="14" y="17.3" textAnchor="middle" fontSize={fs} fontWeight={700} fill={t.text} style={{ fontFamily: "inherit", fontVariantNumeric: "tabular-nums" }}>
          {label}
        </text>
      ) : (
        <circle cx="14" cy="13.5" r="3.4" fill={t.dot} />
      )}
    </svg>
  );
}
