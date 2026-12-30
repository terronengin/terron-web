/**
 * Rev.03/01: Terron damlası — premium sürüm.
 * Simetrik form: üstü yumuşak yuvarlak, altı ince bir noktaya daralır.
 * Katmanlar: yere düşen yumuşak gölge · ışık alan mat gövde (dikey degrade) · altın degrade kontur ·
 * iç madalyon (ince altın halka) · üst-sol ince parlama · okunaklı sayı (ya da tekil arsa için altın elmas).
 * Neon, taşkın parlama ve uzun çubuk yok. Gündüz/Gece ayrı renk tokenları.
 */
import React, { useId } from "react";

export const DROP_TOKENS = {
  gunduz: {
    top: "#fffaf0",
    bottom: "#e9dcc0",
    medal: "#f6efdf",
    goldA: "#e9d39a",
    goldB: "#9a7430",
    text: "#1d2f35",
    gloss: "rgba(255,255,255,0.75)",
    shadow: "rgba(40,30,10,0.32)",
    fill: "#fbf6ea",
    stroke: "#a9823b",
  },
  gece: {
    top: "#3a4851",
    bottom: "#161f25",
    medal: "#202b32",
    goldA: "#f0dca3",
    goldB: "#b08a3e",
    text: "#f6efdc",
    gloss: "rgba(255,255,255,0.16)",
    shadow: "rgba(0,0,0,0.6)",
    fill: "#1d2830",
    stroke: "#d9b868",
  },
} as const;

/** 1.000+ için kısaltma: 1.240 → "1,2B", 12.400 → "12B". */
export function compactCount(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return (k < 10 ? k.toFixed(1).replace(".", ",").replace(",0", "") : String(Math.round(k))) + "B";
}

/** 28×38 kutu; uç noktası (14,35). */
export const DROP_PATH = "M14 35.2 C11.2 30.4 3 23.6 3 13.8 A11 11 0 0 1 25 13.8 C25 23.6 16.8 30.4 14 35.2 Z";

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
  const uid = useId().replace(/:/g, "");
  const body = `tdb-${uid}`;
  const gold = `tdg-${uid}`;
  const medal = `tdm-${uid}`;
  const h = (size * 38) / 28;
  const fs = !label ? 0 : label.length >= 4 ? 7.6 : label.length === 3 ? 8.6 : 9.8;

  return (
    <svg width={size} height={h} viewBox="0 0 28 38" aria-hidden style={{ display: "block", overflow: "visible" }}>
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={t.top} />
          <stop offset="100%" stopColor={t.bottom} />
        </linearGradient>
        <linearGradient id={gold} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor={t.goldA} />
          <stop offset="55%" stopColor={t.goldB} />
          <stop offset="100%" stopColor={t.goldA} />
        </linearGradient>
        <radialGradient id={medal} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0%" stopColor={t.top} />
          <stop offset="100%" stopColor={t.medal} />
        </radialGradient>
      </defs>

      {/* yere düşen gölge */}
      <ellipse cx="14" cy="36" rx={selected ? 5.2 : 4.4} ry="1.25" fill={t.shadow} opacity={0.55} />

      {/* seçili: dışta ikinci ince altın kontur */}
      {selected ? <path d={DROP_PATH} fill="none" stroke={`url(#${gold})`} strokeWidth={1} transform="translate(14 14) scale(1.13) translate(-14 -14)" opacity={0.7} /> : null}

      {/* gövde */}
      <path d={DROP_PATH} fill={`url(#${body})`} stroke={`url(#${gold})`} strokeWidth={selected ? 1.6 : 1.15} strokeLinejoin="round" />

      {/* iç madalyon */}
      <circle cx="14" cy="13.8" r="8.3" fill={`url(#${medal})`} stroke={`url(#${gold})`} strokeWidth={0.55} opacity={0.98} />

      {/* üst-sol ince parlama */}
      <path d="M7.2 9.6 A8.2 8.2 0 0 1 13.2 5.2" fill="none" stroke={t.gloss} strokeWidth={1.1} strokeLinecap="round" />

      {label ? (
        <text
          x="14"
          y="13.8"
          dy="0.36em"
          textAnchor="middle"
          fontSize={fs}
          fontWeight={700}
          fill={t.text}
          style={{ fontFamily: "inherit", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}
        >
          {label}
        </text>
      ) : (
        /* tekil arsa: altın elmas */
        <path d="M14 9.6 L17.6 13.8 L14 18 L10.4 13.8 Z" fill={`url(#${gold})`} />
      )}
    </svg>
  );
}
