"use client";

/**
 * Terron arayüz kiti — yalnızca tema değişkenlerini (--t-*) kullanır.
 * Amaç: az bilgi, net etiket, tek ana eylem, her yerde aynı görünüm.
 */
import React from "react";

export const fmtTRY = (n: number, digits = 0) =>
  new Intl.NumberFormat("tr-TR", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(
    Number.isFinite(n) ? n : 0
  );

export const fmtM2 = (n: number) => `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(n)} m²`;

export const fmtPct = (n: number, digits = 2) => `${n >= 0 ? "+" : ""}${n.toFixed(digits).replace(".", ",")}%`;

/* ------------------------------------------------------------------ */
export function Card({
  children,
  style,
  padding = 18,
  className,
  as = "div",
  onClick,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  padding?: number | string;
  className?: string;
  as?: "div" | "section" | "button";
  onClick?: () => void;
}) {
  const Comp = as as "div";
  return (
    <Comp
      className={className}
      onClick={onClick}
      style={{
        background: "var(--t-surface)",
        border: "1px solid var(--t-line)",
        borderRadius: 20,
        padding,
        boxShadow: "var(--t-shadow)",
        color: "var(--t-text)",
        textAlign: "left",
        ...style,
      }}
    >
      {children}
    </Comp>
  );
}

export function Eyebrow({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 0.6,
        textTransform: "uppercase",
        color: "var(--t-text-3)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Delta({ value, size = 13, soft = false }: { value: number; size?: number; soft?: boolean }) {
  const up = value >= 0;
  // Değişim yoksa yeşil/kırmızı ok göstermek yanıltıcı: nötr renk, ok yerine çizgi.
  const flat = Math.abs(value) < 0.005;
  const color = flat ? "var(--t-text-2)" : up ? "var(--t-up)" : "var(--t-down)";
  const bg = flat ? "var(--t-surface-3)" : up ? "var(--t-up-soft)" : "var(--t-down-soft)";
  return (
    <span
      className="t-num"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 3,
        fontSize: size,
        fontWeight: 650,
        color,
        background: soft ? bg : "transparent",
        padding: soft ? "3px 7px" : 0,
        borderRadius: 8,
        whiteSpace: "nowrap",
      }}
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 10 10" aria-hidden>
        <path d={flat ? "M1 4.2h8v1.6H1z" : up ? "M5 1.5 9 8H1z" : "M5 8.5 1 2h8z"} fill="currentColor" />
      </svg>
      {fmtPct(value).replace(/^[+-]/, "")}
    </span>
  );
}

export function Pill({
  children,
  active,
  onClick,
  style,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}) {
  return (
    <button
      onClick={onClick}
      className="t-press t-focus"
      style={{
        flexShrink: 0,
        height: 32,
        padding: "0 13px",
        borderRadius: 999,
        border: `1px solid ${active ? "transparent" : "var(--t-line-2)"}`,
        background: active ? "var(--t-text)" : "transparent",
        color: active ? "var(--t-bg)" : "var(--t-text-2)",
        fontSize: 12.5,
        fontWeight: 600,
        cursor: "pointer",
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function Button({
  children,
  onClick,
  disabled,
  variant = "primary",
  style,
  full,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "ghost";
  style?: React.CSSProperties;
  full?: boolean;
  type?: "button" | "submit";
}) {
  const base: React.CSSProperties = {
    height: 48,
    padding: "0 20px",
    borderRadius: 14,
    fontSize: 14.5,
    fontWeight: 650,
    cursor: disabled ? "not-allowed" : "pointer",
    width: full ? "100%" : undefined,
    letterSpacing: 0.1,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    opacity: disabled ? 0.45 : 1,
  };
  const v: Record<string, React.CSSProperties> = {
    primary: { background: "var(--t-accent)", color: "var(--t-accent-ink)", border: "1px solid transparent" },
    secondary: { background: "var(--t-surface-2)", color: "var(--t-text)", border: "1px solid var(--t-line-2)" },
    ghost: { background: "transparent", color: "var(--t-text-2)", border: "1px solid transparent" },
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className="t-press t-focus" style={{ ...base, ...v[variant], ...style }}>
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/** Küçük çizgi grafik. values boşsa hiçbir şey çizmez. */
export function Sparkline({
  values,
  width = 96,
  height = 32,
  strokeWidth = 1.6,
  fill = true,
  color,
}: {
  values: number[];
  width?: number;
  height?: number;
  strokeWidth?: number;
  fill?: boolean;
  color?: string;
}) {
  const id = React.useId().replace(/:/g, "");
  if (values.length < 2) return <svg width={width} height={height} aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = strokeWidth + 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = pad + (1 - (v - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const up = values[values.length - 1]! >= values[0]!;
  const c = color ?? (up ? "var(--t-up)" : "var(--t-down)");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden style={{ display: "block", overflow: "visible" }}>
      {fill && (
        <>
          <defs>
            <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={c} stopOpacity={0.22} />
              <stop offset="100%" stopColor={c} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={`${d} L${width},${height} L0,${height} Z`} fill={`url(#g${id})`} />
        </>
      )}
      <path d={d} fill="none" stroke={c} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Büyük, etkileşimli alan grafiği (fareyle üzerine gelince değer gösterir). */
export function AreaChart({
  values,
  height = 200,
  labels,
  format = (v: number) => v.toFixed(2),
  color,
  markerIndex,
  markerLabel,
}: {
  values: number[];
  height?: number;
  labels?: string[];
  format?: (v: number) => string;
  /** Verilmezse yükseliş/düşüşe göre yeşil/kırmızı. */
  color?: string;
  /** Dikey işaret (ör. alım tarihi). */
  markerIndex?: number;
  markerLabel?: string;
}) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [w, setW] = React.useState(600);
  const [hover, setHover] = React.useState<number | null>(null);
  const id = React.useId().replace(/:/g, "");

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 600));
    ro.observe(el);
    setW(el.clientWidth || 600);
    return () => ro.disconnect();
  }, []);

  if (values.length < 2) return <div ref={ref} style={{ height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const top = 14;
  const bottom = 10;
  const ys = (v: number) => top + (1 - (v - min) / span) * (height - top - bottom);
  const xs = (i: number) => (i / (values.length - 1)) * w;
  const d = values.map((v, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(" ");
  const up = values[values.length - 1]! >= values[0]!;
  const c = color ?? (up ? "var(--t-up)" : "var(--t-down)");
  const hi = hover != null ? Math.max(0, Math.min(values.length - 1, hover)) : null;

  return (
    <div
      ref={ref}
      style={{ position: "relative", height, width: "100%", minWidth: 0, overflow: "hidden", touchAction: "pan-y" }}
      onMouseLeave={() => setHover(null)}
      onMouseMove={(e) => {
        const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
        setHover(Math.round(((e.clientX - r.left) / r.width) * (values.length - 1)));
      }}
    >
      <svg width={w} height={height} style={{ position: "absolute", inset: 0, display: "block" }} aria-hidden>
        <defs>
          <linearGradient id={`a${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={c} stopOpacity={0.2} />
            <stop offset="100%" stopColor={c} stopOpacity={0} />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={w} y1={top + f * (height - top - bottom)} y2={top + f * (height - top - bottom)} stroke="var(--t-line)" strokeDasharray="2 4" />
        ))}
        <path d={`${d} L${w},${height} L0,${height} Z`} fill={`url(#a${id})`} />
        <path d={d} fill="none" stroke={c} strokeWidth={2} strokeLinejoin="round" />
        {markerIndex != null && markerIndex >= 0 && markerIndex < values.length && (
          <>
            <line x1={xs(markerIndex)} x2={xs(markerIndex)} y1={top} y2={height} stroke="var(--t-accent)" strokeDasharray="3 3" />
            <circle cx={xs(markerIndex)} cy={ys(values[markerIndex]!)} r={4} fill="var(--t-accent)" />
            {markerLabel && markerIndex < values.length - 6 ? (
              <text x={xs(markerIndex) + 6} y={top + 10} textAnchor="start" fontSize={11} fill="var(--t-accent)" fontWeight={600}>
                {markerLabel}
              </text>
            ) : null}
          </>
        )}
        {hi != null && (
          <>
            <line x1={xs(hi)} x2={xs(hi)} y1={0} y2={height} stroke="var(--t-line-2)" />
            <circle cx={xs(hi)} cy={ys(values[hi]!)} r={4.5} fill="var(--t-bg)" stroke={c} strokeWidth={2} />
          </>
        )}
      </svg>
      {hi != null && (
        <div
          className="t-num"
          style={{
            position: "absolute",
            top: 0,
            left: Math.min(Math.max(0, xs(hi) - 60), w - 120),
            width: 120,
            textAlign: "center",
            fontSize: 12,
            fontWeight: 600,
            color: "var(--t-text)",
            background: "var(--t-surface-3)",
            border: "1px solid var(--t-line-2)",
            borderRadius: 8,
            padding: "4px 6px",
            pointerEvents: "none",
          }}
        >
          {format(values[hi]!)}
          {labels?.[hi] ? <span style={{ color: "var(--t-text-3)", fontWeight: 500 }}> · {labels[hi]}</span> : null}
        </div>
      )}
    </div>
  );
}

/** Doluluk çubuğu (satılan / toplam m²). */
export function FillBar({ ratio, height = 6, color = "var(--t-accent)" }: { ratio: number; height?: number; color?: string }) {
  const r = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    <div style={{ height, borderRadius: height, background: "var(--t-surface-3)", overflow: "hidden" }}>
      <div style={{ width: `${(r * 100).toFixed(1)}%`, height: "100%", background: color, borderRadius: height, transition: "width .4s ease" }} />
    </div>
  );
}

/** Arsanın m² parselleri — satılan hücreler dolu. Küçük, sakin bir "parsel" görseli. */
export function ParcelGrid({ ratio, cols = 20, rows = 6, cell = 9, gap = 3 }: { ratio: number; cols?: number; rows?: number; cell?: number; gap?: number }) {
  const total = cols * rows;
  const filled = Math.round(Math.max(0, Math.min(1, ratio)) * total);
  const cells = [];
  for (let i = 0; i < total; i++) {
    // Doluluk soldan sağa, alttan üste — tapu parsellenmesi gibi düzenli
    const col = Math.floor(i / rows);
    const row = rows - 1 - (i % rows);
    const on = i < filled;
    cells.push(
      <rect
        key={i}
        x={col * (cell + gap)}
        y={row * (cell + gap)}
        width={cell}
        height={cell}
        rx={2}
        fill={on ? "var(--t-accent)" : "var(--t-surface-3)"}
        opacity={on ? 0.9 : 1}
      />
    );
  }
  const w = cols * (cell + gap) - gap;
  const h = rows * (cell + gap) - gap;
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} style={{ display: "block", maxWidth: w * 1.6 }} aria-label={`Doluluk %${Math.round(ratio * 100)}`}>
      {cells}
    </svg>
  );
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "warn" | "accent" }) {
  const map = {
    neutral: { bg: "var(--t-surface-3)", fg: "var(--t-text-2)" },
    good: { bg: "var(--t-up-soft)", fg: "var(--t-up)" },
    warn: { bg: "var(--t-down-soft)", fg: "var(--t-down)" },
    accent: { bg: "var(--t-accent-soft)", fg: "var(--t-accent)" },
  }[tone];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        height: 22,
        padding: "0 8px",
        borderRadius: 7,
        background: map.bg,
        color: map.fg,
        fontSize: 11,
        fontWeight: 650,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

export function Row({ label, value, strong, hint }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; hint?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, padding: "7px 0" }}>
      <span style={{ fontSize: 13, color: "var(--t-text-2)" }}>
        {label}
        {hint ? <span style={{ display: "block", fontSize: 11.5, color: "var(--t-text-3)", marginTop: 2 }}>{hint}</span> : null}
      </span>
      <span className="t-num" style={{ fontSize: strong ? 15 : 13.5, fontWeight: strong ? 700 : 600, color: "var(--t-text)" }}>
        {value}
      </span>
    </div>
  );
}

export function Divider({ style }: { style?: React.CSSProperties }) {
  return <div style={{ height: 1, background: "var(--t-line)", ...style }} />;
}

/** Şehir/arsa amblemi: baş harf, sakin tek renk. */
export function Monogram({ text, size = 40 }: { text: string; size?: number }) {
  const ch = (text?.trim()?.[0] ?? "T").toLocaleUpperCase("tr-TR");
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        background: "var(--t-surface-3)",
        border: "1px solid var(--t-line-2)",
        display: "grid",
        placeItems: "center",
        fontSize: size * 0.4,
        fontWeight: 700,
        color: "var(--t-accent)",
        flexShrink: 0,
      }}
    >
      {ch}
    </div>
  );
}

export function Skeleton({ h = 16, w = "100%", style }: { h?: number; w?: number | string; style?: React.CSSProperties }) {
  return <div className="t-skeleton" style={{ height: h, width: w, ...style }} />;
}

/** Sayfa iskeleti: tema arka planı + ortalanmış içerik + kaydırma. AppShell içinde kullanılır. */
export function Page({ children, max = 1080 }: { children: React.ReactNode; max?: number }) {
  return (
    <div
      className="t-scroll"
      style={{
        position: "absolute",
        inset: 0,
        overflowY: "auto",
        background: "var(--t-glow), var(--t-bg)",
        color: "var(--t-text)",
      }}
    >
      <div style={{ maxWidth: max, margin: "0 auto", padding: "22px 18px 56px" }}>{children}</div>
    </div>
  );
}

export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, marginBottom: 18, flexWrap: "wrap" }}>
      <div>
        <h1 className="t-display" style={{ margin: 0, fontSize: 34, fontWeight: 500, letterSpacing: -0.6, lineHeight: 1.08, color: "var(--t-text)" }}>{title}</h1>
        {subtitle ? <div style={{ marginTop: 4, fontSize: 13.5, color: "var(--t-text-2)" }}>{subtitle}</div> : null}
      </div>
      {right}
    </div>
  );
}
