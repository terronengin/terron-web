"use client";

import React from "react";

/**
 * TERRON MARKA DİLİ
 * İmza öğe "m² karosu": Terron'da arsanın tamamı değil, kareleri (m²) alınır.
 * Logo da bu fikirden çıkar — 3×3 karo ızgarasında altın karolar bir "T" çizer.
 */

const T_CELLS = new Set([0, 1, 2, 4, 7]); // üst sıra + orta sütun = T

export function TerronMark({ size = 22, muted = false }: { size?: number; muted?: boolean }) {
  const g = 1.6; // karo arası boşluk
  const c = (24 - g * 2) / 3;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ display: "block", flexShrink: 0 }}>
      {Array.from({ length: 9 }).map((_, i) => {
        const x = (i % 3) * (c + g);
        const y = Math.floor(i / 3) * (c + g);
        const on = T_CELLS.has(i);
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={c}
            height={c}
            rx={1.4}
            fill={on ? (muted ? "currentColor" : "var(--t-accent)") : "none"}
            stroke={on ? "none" : "var(--t-line-2)"}
            strokeWidth={0.9}
          />
        );
      })}
    </svg>
  );
}

export function TerronLogo({ size = 22, wordSize = 20 }: { size?: number; wordSize?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 9, color: "var(--t-text)" }}>
      <TerronMark size={size} />
      <span className="t-display" style={{ fontSize: wordSize, fontWeight: 560, letterSpacing: -0.2, lineHeight: 1 }}>
        Terron
      </span>
    </span>
  );
}

/** Alınacak m² miktarını gösterecek en uygun "bir kare" birimi: 100 kareyi aşmasın. */
export function tileUnit(m2: number) {
  for (const u of [1, 5, 10, 50, 100, 500, 1000, 5000]) if (m2 / u <= 100) return u;
  return 10000;
}

/**
 * "Sizin parçanız": 20×5 karolu alan. Seçilen m² kadar kare altınla yanar (her kare = `unit` m²).
 * Kullanıcı miktarı değiştirdikçe kareler tek tek yanıp söner — ne aldığını görerek anlar.
 */
export function M2Tiles({ m2, cols = 20, rows = 5, max }: { m2: number; cols?: number; rows?: number; max?: number }) {
  const total = cols * rows;
  const unit = tileUnit(Math.max(1, m2));
  const lit = Math.min(total, Math.ceil(Math.max(0, m2) / unit));
  const capCells = max != null ? Math.min(total, Math.floor(max / unit)) : total;
  return (
    <div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gap: 3,
        }}
        aria-label={`${m2} m² seçildi`}
      >
        {Array.from({ length: total }).map((_, i) => {
          const on = i < lit;
          const blocked = i >= capCells;
          return (
            <span
              key={i}
              style={{
                aspectRatio: "1 / 1",
                borderRadius: 3,
                background: on ? "var(--t-accent)" : "transparent",
                border: `1px solid ${on ? "var(--t-accent)" : blocked ? "transparent" : "var(--t-line-2)"}`,
                boxShadow: on ? "0 0 10px color-mix(in srgb, var(--t-accent) 45%, transparent)" : "none",
                opacity: blocked ? 0.25 : 1,
                transition: "background .18s ease, box-shadow .18s ease, border-color .18s ease",
                transitionDelay: on ? `${Math.min(i, 40) * 6}ms` : "0ms",
              }}
            />
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 7, fontSize: 11.5, color: "var(--t-text-3)" }}>
        <span>
          Her kare = <b style={{ color: "var(--t-text-2)" }}>{unit.toLocaleString("tr-TR")} m²</b>
        </span>
        <span className="t-num">{lit} kare</span>
      </div>
    </div>
  );
}

/**
 * Arsanın gerçek konumunu gösteren mini uydu görüntüsü (Mapbox Static Images, satellite-v9), hafif koyulaştırılmış.
 * Ortada Terron'un altın konum işareti. Koordinat yoksa topografik doku gösterilir.
 */
export function LandThumb({
  lat,
  lng,
  width,
  height,
  zoom = 14.6,
  radius = 14,
  style,
}: {
  lat?: number | null;
  lng?: number | null;
  width: number;
  height: number;
  zoom?: number;
  radius?: number;
  style?: React.CSSProperties;
}) {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const ok = token && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && lat != null && lng != null;
  const w = Math.min(1280, Math.round(width));
  const h = Math.min(1280, Math.round(height));
  const src = ok
    ? `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static/${Number(lng).toFixed(5)},${Number(lat).toFixed(5)},${zoom},0/${w}x${h}@2x?attribution=false&logo=false&access_token=${token}`
    : null;
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        aspectRatio: `${w} / ${h}`,
        borderRadius: radius,
        overflow: "hidden",
        background: "#0b0b0c",
        border: "1px solid var(--t-line)",
        flexShrink: 0,
        ...style,
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", filter: "saturate(0.7) brightness(0.82) contrast(1.06)" }}
        />
      ) : (
        <ContourBackdrop opacity={0.35} />
      )}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(circle at 50% 50%, transparent 45%, rgba(0,0,0,0.38) 100%)" }} />
      <span className="t-pin" style={{ position: "absolute", left: "50%", top: "50%" }} />
    </div>
  );
}

/** Topografik eş yükselti çizgileri — markanın arka plan dokusu (arsa / toprak çağrışımı). */
export function ContourBackdrop({ opacity = 0.5 }: { opacity?: number }) {
  const lines = [];
  for (let k = 0; k < 14; k++) {
    const r = 40 + k * 34;
    const wob = 10 + k * 1.6;
    let d = "";
    for (let a = 0; a <= 360; a += 10) {
      const rad = (a * Math.PI) / 180;
      const rr = r + Math.sin(rad * 3 + k * 0.7) * wob + Math.cos(rad * 5 - k) * wob * 0.45;
      const x = 520 + Math.cos(rad) * rr * 1.25;
      const y = 300 + Math.sin(rad) * rr;
      d += `${a === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    lines.push(<path key={k} d={d + "Z"} fill="none" stroke="var(--t-accent)" strokeWidth={k % 4 === 0 ? 1 : 0.6} opacity={k % 4 === 0 ? 0.5 : 0.25} />);
  }
  return (
    <svg
      viewBox="0 0 1040 600"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity, pointerEvents: "none" }}
    >
      {lines}
    </svg>
  );
}
