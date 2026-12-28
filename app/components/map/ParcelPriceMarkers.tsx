"use client";

import React, { useEffect, useState } from "react";
import { getCachedProperties } from "@/lib/propertiesCache";
import { Marker } from "react-map-gl/mapbox";
import { getTerronSalePricePerM2, type TerronPropertyPricingInput } from "@/lib/propertySalePrice";
import { parsePropertyCoords, stableMapItemId } from "./map.data";
import type { MapItem } from "./map.types";

function shortTRY(v: number) {
  return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(Math.round(v));
}

/**
 * Parsel seviyesinde her arsanın üstünde m² fiyatını gösteren, tıklanabilir etiket.
 * Gerçek parsel şekilleri yakın zoomda bile birkaç piksel kaldığı için kullanıcı arsayı
 * bulamıyordu; etiket hem yeri işaret eder hem de fiyatı haritadan okutur.
 */
export function ParcelPriceMarkers({
  items,
  selectedId,
  onPick,
}: {
  items: readonly MapItem[];
  selectedId?: string | null;
  onPick: (parcelKey: string) => void;
}) {
  // Haritaya giden kısa kayıtta gelişim / 30 gün alanları yok; fiyatı sunucunun kullandığı tam ilan satırından hesapla.
  const [full, setFull] = useState<Record<string, TerronPropertyPricingInput>>({});
  useEffect(() => {
    let alive = true;
    getCachedProperties()
      .then((rows) => {
        if (!alive) return;
        const m: Record<string, TerronPropertyPricingInput> = {};
        for (const r of rows) m[String(r.id)] = r as unknown as TerronPropertyPricingInput;
        setFull(m);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return (
    <>
      {items.map((it) => {
        const c = parsePropertyCoords(it);
        if (!c) return null;
        const id = stableMapItemId(it);
        const row = full[String(it.propertyId ?? it.id)] ?? full[id] ?? (it as unknown as TerronPropertyPricingInput);
        const price = getTerronSalePricePerM2(row, "global");
        const on = selectedId != null && (selectedId === id || selectedId === it.id || selectedId === it.propertyId);
        return (
          <Marker
            key={id}
            longitude={c.lng}
            latitude={c.lat}
            anchor="bottom"
            onClick={(e) => {
              e.originalEvent.stopPropagation();
              onPick(`parcel:${id}`);
            }}
          >
            <button
              type="button"
              aria-label={`${it.title}, m² fiyatı ₺${shortTRY(price)}`}
              title={it.title}
              className="t-press"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
              }}
            >
              <span
                className="t-num"
                style={{
                  padding: "5px 10px",
                  borderRadius: 999,
                  fontSize: 12.5,
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  background: on ? "var(--t-accent)" : "rgba(10,12,18,0.86)",
                  color: on ? "var(--t-accent-ink)" : "#f6e7bf",
                  border: on ? "1px solid var(--t-accent)" : "1px solid rgba(233,204,133,0.55)",
                  boxShadow: "0 6px 18px rgba(0,0,0,0.45)",
                  backdropFilter: "blur(6px)",
                }}
              >
                ₺{shortTRY(price)}
                <span style={{ fontWeight: 500, opacity: 0.7, fontSize: 11 }}>/m²</span>
              </span>
              <span
                aria-hidden
                style={{
                  width: 2,
                  height: 8,
                  background: on ? "var(--t-accent)" : "rgba(233,204,133,0.8)",
                }}
              />
              <span
                aria-hidden
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 8,
                  background: on ? "var(--t-accent)" : "#e9cc85",
                  boxShadow: "0 0 0 3px rgba(233,204,133,0.25)",
                }}
              />
            </button>
          </Marker>
        );
      })}
    </>
  );
}
