"use client";

/**
 * Rev.03/03: WebGL (3B harita) çalışmadığında hata ekranı yerine hafif 2B Türkiye haritası.
 * - Zemin: Mapbox Static Images (tek resim, WebGL gerekmez). Tema: Gündüz açık, Gece koyu.
 * - İşaretçi: il başına Terron damlası (Rev.03/01); sayı = o ildeki tekil ilan adedi (aynı veri kümesi, çift sayım yok).
 * - Damlaya tıklanınca Market o ille filtrelenmiş açılır. Konumu Türkiye sınırı dışında kalan ilan çizilmez.
 */
import React, { useEffect, useMemo, useState } from "react";
import { getCachedProperties } from "@/lib/propertiesCache";
import type { PropertyRow } from "@/lib/terron/propertyRow";
import { TerronDrop, compactCount } from "./TerronDrop";

const W = 1000;
const H = 560;
const Z = 4.85;
const C_LNG = 35.25;
const C_LAT = 38.9;
const TR = { minLat: 35.8, maxLat: 42.2, minLng: 25.6, maxLng: 44.9 };

function project(lng: number, lat: number) {
  const ws = 512 * Math.pow(2, Z);
  const mx = (l: number) => ((l + 180) / 360) * ws;
  const my = (φ: number) => {
    const r = (φ * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * ws;
  };
  return { x: mx(lng) - mx(C_LNG) + W / 2, y: my(lat) - my(C_LAT) + H / 2 };
}

type Cluster = { city: string; n: number; lng: number; lat: number; x: number; y: number };

export function FlatTurkeyMap({ title, body, onRetry, retryLabel }: { title: string; body: string; onRetry?: () => void; retryLabel?: string }) {
  const [items, setItems] = useState<PropertyRow[] | null>(null);
  const [dark, setDark] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    getCachedProperties().then(setItems).catch(() => setItems([]));
    const read = () => setDark(document.documentElement.getAttribute("data-tema") === "gece");
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
    return () => mo.disconnect();
  }, []);

  const clusters = useMemo<Cluster[]>(() => {
    const m = new Map<string, { n: number; sx: number; sy: number }>();
    const seen = new Set<string>();
    for (const p of items ?? []) {
      const lat = Number(p.latitude);
      const lng = Number(p.longitude);
      if (!p.city || seen.has(String(p.id))) continue;
      if (!(lat >= TR.minLat && lat <= TR.maxLat && lng >= TR.minLng && lng <= TR.maxLng)) continue;
      seen.add(String(p.id));
      const c = m.get(p.city) ?? { n: 0, sx: 0, sy: 0 };
      c.n += 1;
      c.sx += lng;
      c.sy += lat;
      m.set(p.city, c);
    }
    return Array.from(m.entries())
      .map(([city, c]) => {
        const lng = c.sx / c.n;
        const lat = c.sy / c.n;
        return { city, n: c.n, lng, lat, ...project(lng, lat) };
      })
      .sort((a, b) => b.n - a.n)
      .reduce<Cluster[]>((acc, c) => {
        // Üst üste binmeyi engelle: çok yakın damlayı yana kaydır (büyük küme yerinde kalır).
        let { x, y } = c;
        for (let k = 0; k < 6 && acc.some((o) => Math.hypot(o.x - x, o.y - y) < 30); k++) x += 26;
        acc.push({ ...c, x, y });
        return acc;
      }, [])
      .sort((a, b) => a.y - b.y);
  }, [items]);

  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const style = dark ? "dark-v11" : "light-v11";
  const bg = token
    ? `https://api.mapbox.com/styles/v1/mapbox/${style}/static/${C_LNG},${C_LAT},${Z},0/${W}x${H}@2x?attribution=false&logo=false&access_token=${token}`
    : null;
  const total = clusters.reduce((s, c) => s + c.n, 0);
  const hc = clusters.find((c) => c.city === hover) ?? null;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "auto",
        background: dark ? "#101820" : "#f4f0e6",
        color: dark ? "#f1f4f4" : "#172b32",
        padding: "16px 12px 100px",
      }}
    >
      <div style={{ maxWidth: 1040, margin: "0 auto", display: "grid", gap: 12 }}>
        <div role="status" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "10px 14px", borderRadius: 14, border: `1px solid ${dark ? "rgba(217,184,104,0.3)" : "rgba(138,106,43,0.3)"}`, background: dark ? "#18242c" : "#ffffff" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>{title}{title === "Hafif harita" ? "" : " — 2B harita gösteriliyor"}</div>
            <div style={{ fontSize: 12.5, opacity: 0.75, lineHeight: 1.45 }}>{body}</div>
          </div>
          {onRetry && (
            <button type="button" onClick={onRetry} style={{ minHeight: 44, padding: "0 16px", borderRadius: 999, border: "none", background: dark ? "#d9b868" : "#8a6a2b", color: dark ? "#14110a" : "#fff", fontWeight: 650, cursor: "pointer" }}>
              {retryLabel ?? "3B haritayı tekrar dene"}
            </button>
          )}
          <a href="/market" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 16px", borderRadius: 999, border: `1px solid ${dark ? "rgba(241,244,244,0.25)" : "rgba(23,43,50,0.25)"}`, color: "inherit", textDecoration: "none", fontWeight: 600 }}>
            Liste görünümü
          </a>
        </div>

        <div style={{ position: "relative", width: "100%", aspectRatio: `${W} / ${H}`, borderRadius: 18, overflow: "hidden", border: `1px solid ${dark ? "rgba(241,244,244,0.12)" : "rgba(23,43,50,0.12)"}`, background: dark ? "#18242c" : "#e9e3d4" }}>
          {bg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bg} alt="Türkiye haritası (statik görüntü)" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          ) : null}
          {items == null && (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 14, opacity: 0.7 }}>Arsalar yükleniyor…</div>
          )}
          {clusters.map((c) => (
            <a
              key={c.city}
              href={`/market?il=${encodeURIComponent(c.city)}`}
              aria-label={`${c.city}: ${c.n.toLocaleString("tr-TR")} arsa — Market'te göster`}
              onMouseEnter={() => setHover(c.city)}
              onMouseLeave={() => setHover((h) => (h === c.city ? null : h))}
              onFocus={() => setHover(c.city)}
              style={{
                position: "absolute",
                left: `${(c.x / W) * 100}%`,
                top: `${(c.y / H) * 100}%`,
                width: 44,
                height: 44,
                transform: "translate(-50%, -100%)",
                display: "grid",
                placeItems: "end center",
                zIndex: hover === c.city ? 3 : 1,
              }}
            >
              <TerronDrop label={c.n > 1 ? compactCount(c.n) : null} tema={dark ? "gece" : "gunduz"} size={30} selected={hover === c.city} />
            </a>
          ))}
          {hc && (
            <div
              style={{
                position: "absolute",
                left: `${Math.min(80, Math.max(10, (hc.x / W) * 100))}%`,
                top: `calc(${(hc.y / H) * 100}% - 50px)`,
                transform: "translate(-50%, -100%)",
                zIndex: 4,
                pointerEvents: "none",
                whiteSpace: "nowrap",
                padding: "7px 11px",
                borderRadius: 10,
                background: dark ? "#1d2b33" : "#ffffff",
                border: `1px solid ${dark ? "rgba(217,184,104,0.45)" : "rgba(138,106,43,0.45)"}`,
                fontSize: 12.5,
                boxShadow: "0 6px 18px rgba(0,0,0,0.18)",
              }}
            >
              <div style={{ fontSize: 9.5, letterSpacing: "0.16em", textTransform: "uppercase", opacity: 0.7, fontWeight: 600, textAlign: "center" }}>{hc.city}</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
                {hc.n.toLocaleString("tr-TR")} <span style={{ fontWeight: 500, opacity: 0.75, fontSize: 12 }}>arsa</span>
              </div>
            </div>
          )}
        </div>
        <div style={{ fontSize: 11.5, opacity: 0.65, lineHeight: 1.5 }}>
          {total.toLocaleString("tr-TR")} arsa, {clusters.length} il · Damlaya dokununca o ildeki arsalar Market&apos;te açılır · Harita: © Mapbox © OpenStreetMap
        </div>
      </div>
    </div>
  );
}
