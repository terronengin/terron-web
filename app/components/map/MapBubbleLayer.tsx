"use client";

import type { Feature, FeatureCollection, Point } from "geojson";
import { useEffect, useMemo, useState } from "react";
import { Marker, useMap } from "react-map-gl/mapbox";
import type { CountPointProps, MapLevel } from "./map.types";
import { DROP_TOKENS, TerronDrop, compactCount } from "./TerronDrop";

type DeclutterPoint = { key: string; x: number; y: number; count: number };

/**
 * Coğrafi olarak yakın baloncuklar (örn. birbirine yakın iller) ekranda üst üste
 * binmesin diye piksel uzayında hafif itme uygular. Gerçek lng/lat değişmez —
 * sadece görsel (CSS transform) offset üretir, önemli (sayısı büyük) baloncuk yerinde kalır.
 */
function computeDeclutterOffsets(
  points: DeclutterPoint[],
  minDist: number
): Map<string, { dx: number; dy: number }> {
  const offsets = new Map<string, { dx: number; dy: number }>();
  if (points.length < 2 || minDist <= 0) return offsets;

  const placed: { x: number; y: number }[] = [];
  const sorted = [...points].sort((a, b) => b.count - a.count);

  for (const p of sorted) {
    let x = p.x;
    let y = p.y;
    for (let iter = 0; iter < 6; iter++) {
      let moved = false;
      for (const q of placed) {
        const dx = x - q.x;
        const dy = y - q.y;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) {
          moved = true;
          const angle = dist > 0.001 ? Math.atan2(dy, dx) : (p.x + p.y) % (Math.PI * 2);
          const push = minDist - dist + 1;
          x += Math.cos(angle) * push;
          y += Math.sin(angle) * push;
        }
      }
      if (!moved) break;
    }
    placed.push({ x, y });
    if (x !== p.x || y !== p.y) {
      offsets.set(p.key, { dx: x - p.x, dy: y - p.y });
    }
  }
  return offsets;
}

function markerKeyFor(f: Feature<Point, CountPointProps>): string {
  return String(f.properties?.id ?? f.id ?? f.geometry.coordinates.join(","));
}

/** Sadece bölge/il/ilçe/mahalle baloncukları için (parsel zaten gerçek şekiller kullanıyor). */
function useDeclutterOffsets(
  features: Feature<Point, CountPointProps>[],
  level: MapLevel,
  zoom: number
): Map<string, { dx: number; dy: number }> {
  const maps = useMap();
  const mapInstance = maps.current;

  return useMemo(() => {
    if (level === "parcel" || !mapInstance || features.length < 2) return new Map();
    try {
      const map = mapInstance.getMap();
      const size = orbPixelSize(level, zoom);
      const minDist = size * 1.05;
      const points: DeclutterPoint[] = features.map((f) => {
        const [lng, lat] = f.geometry.coordinates;
        const p = map.project([lng, lat]);
        return { key: markerKeyFor(f), x: p.x, y: p.y, count: Number(f.properties?.count ?? 0) };
      });
      return computeDeclutterOffsets(points, minDist);
    } catch {
      return new Map();
    }
  }, [features, level, zoom, mapInstance]);
}

export type MapBubbleLayerProps = {
  data: FeatureCollection<Point, CountPointProps>;
  level: MapLevel;
  onMarkerClick?: (payload: {
    properties: CountPointProps;
    longitude: number;
    latitude: number;
  }) => void;
};

const INNER_BG =
  "radial-gradient(circle at 35% 30%, rgba(255,240,180,0.16), rgba(12,14,20,0.88) 42%, rgba(8,10,16,0.94) 100%)";

const SHADOW_REST = [
  "0 0 0 1px rgba(255,215,0,0.22)",
  "0 0 10px rgba(255,215,0,0.28)",
  "0 0 24px rgba(255,215,0,0.14)",
].join(", ");

const SHADOW_HOVER = [
  "0 0 0 1px rgba(255,235,140,0.55)",
  "0 0 14px rgba(255,215,0,0.45)",
  "0 0 28px rgba(255,215,0,0.32)",
  "0 0 42px rgba(255,200,90,0.2)",
].join(", ");

const BORDER_REST = "2px solid rgba(255,215,0,0.95)";
const BORDER_HOVER = "2px solid rgba(255,248,210,1)";

/** Parsel damlacık — yalnızca ParcelDropletMarker */
const PARCEL_SHADOW_REST = [
  "0 0 0 1px rgba(255,215,0,0.22)",
  "0 0 8px rgba(255,215,0,0.24)",
  "0 0 16px rgba(255,215,0,0.10)",
].join(", ");

const PARCEL_SHADOW_HOVER = [
  "0 0 0 1px rgba(255,235,160,0.42)",
  "0 0 12px rgba(255,215,0,0.32)",
  "0 0 22px rgba(255,215,0,0.14)",
  "0 0 32px rgba(255,200,90,0.09)",
].join(", ");

/** Premium mini map pin (24×24 viewBox); ölçek 20–24px ile kalın stroke net görünür. */
const PIN_DROPLET_PATH =
  "M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z";

function baseOrbPx(level: MapLevel): number {
  switch (level) {
    case "region":
      return 44;
    case "city":
      return 34;
    case "district":
      return 26;
    case "neighborhood":
      return 20;
    case "parcel":
      return 8;
    default:
      return 26;
  }
}

/** Düşük zoom’da hafif büyük, yüksek zoom’da hafif küçük — sınırlı aralık */
function zoomScale(zoom: number): number {
  if (zoom < 5) return 1.06;
  if (zoom < 7) return 1.03;
  if (zoom < 9) return 1;
  if (zoom < 11) return 0.97;
  return 0.94;
}

function orbPixelSize(level: MapLevel, zoom: number): number {
  const raw = baseOrbPx(level) * zoomScale(zoom);
  if (level === "parcel") {
    return Math.round(Math.min(10, Math.max(6, raw)));
  }
  return Math.round(raw);
}

/** Parsel damlacık yüksekliği ~20–24px (yalnızca ParcelDropletMarker) */
function parcelDropletHeightPx(zoom: number): number {
  const raw = 22 * zoomScale(zoom);
  return Math.round(Math.min(24, Math.max(20, raw)));
}

function countFontSizePx(orbPx: number, level: MapLevel): number {
  if (level === "parcel") return 0;
  const t = Math.round(orbPx * 0.28);
  return Math.min(16, Math.max(9, t));
}

function useMapZoom(): number {
  const maps = useMap();
  const mapRef = maps.current;
  const [zoom, setZoom] = useState(5);

  useEffect(() => {
    if (!mapRef) return;
    const m = mapRef.getMap();
    const tick = () => setZoom(mapRef.getZoom());
    tick();
    m.on("zoom", tick);
    m.on("moveend", tick);
    return () => {
      m.off("zoom", tick);
      m.off("moveend", tick);
    };
  }, [mapRef]);

  return zoom;
}

type OrbMarkerProps = {
  feature: Feature<Point, CountPointProps>;
  level: MapLevel;
  zoom: number;
  onMarkerClick?: MapBubbleLayerProps["onMarkerClick"];
  offsetX?: number;
  offsetY?: number;
};

function useTema(): "gunduz" | "gece" {
  const [t, setT] = useState<"gunduz" | "gece">("gece");
  useEffect(() => {
    const read = () => setT(document.documentElement.getAttribute("data-tema") === "gece" ? "gece" : "gunduz");
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
    return () => mo.disconnect();
  }, []);
  return t;
}

/** Rev.03/02: görsel 28–40 px, dokunma hedefi en az 44 px. */
function dropPx(level: MapLevel): number {
  switch (level) {
    case "region":
      return 38;
    case "city":
      return 34;
    case "district":
      return 31;
    case "neighborhood":
      return 28;
    default:
      return 22;
  }
}

/**
 * Rev.03/01–02: Terron damlası. 1 arsa → küçük işaret, 2+ → sayı damlası (1.000+ kısaltılır).
 * Bölge adı ve tam adet yalnızca üzerine gelince / odaklanınca kartta görünür; haritada kalın çizgi ve büyük rakam yok.
 */
function OrbMarker({ feature, level, onMarkerClick, offsetX = 0, offsetY = 0 }: OrbMarkerProps) {
  const [lng, lat] = feature.geometry.coordinates;
  const props = feature.properties;
  const count = Number(props?.count ?? 0);
  const name = String(props?.name ?? "").trim();
  const tema = useTema();
  const [hover, setHover] = useState(false);
  const size = dropPx(level);
  const single = level === "parcel" || count <= 1;
  const label = single ? null : compactCount(count);
  const full = `${count.toLocaleString("tr-TR")} arsa`;
  const t = DROP_TOKENS[tema];

  return (
    <Marker
      longitude={lng}
      latitude={lat}
      anchor="bottom"
      style={{ background: "transparent", border: "none", padding: 0, boxShadow: "none", outline: "none", zIndex: hover ? 5 : undefined }}
      onClick={(e) => {
        e.originalEvent.stopPropagation();
        onMarkerClick?.({ properties: props, longitude: lng, latitude: lat });
      }}
    >
      <div style={{ transform: `translate(${offsetX}px, ${offsetY}px)`, transition: "transform 0.25s ease", position: "relative" }}>
        <button
          type="button"
          aria-label={name ? `${name}: ${full}` : full}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          onFocus={() => setHover(true)}
          onBlur={() => setHover(false)}
          style={{
            width: 44,
            minHeight: 44,
            padding: 0,
            border: "none",
            background: "transparent",
            display: "grid",
            placeItems: "end center",
            cursor: "pointer",
            transform: hover ? "scale(1.06)" : "scale(1)",
            transformOrigin: "center bottom",
            transition: "transform 0.18s ease",
          }}
        >
          <TerronDrop label={label} tema={tema} size={size} selected={hover} />
        </button>
        {hover && (
          <div
            role="tooltip"
            style={{
              position: "absolute",
              left: "50%",
              bottom: "100%",
              transform: "translate(-50%, -6px)",
              whiteSpace: "nowrap",
              padding: "7px 12px 8px",
              borderRadius: 12,
              background: tema === "gece" ? "rgba(22,31,37,0.82)" : "rgba(255,250,240,0.86)",
              backdropFilter: "blur(10px) saturate(1.2)",
              WebkitBackdropFilter: "blur(10px) saturate(1.2)",
              color: t.text,
              border: `1px solid ${tema === "gece" ? "rgba(217,184,104,0.45)" : "rgba(154,116,48,0.4)"}`,
              pointerEvents: "none",
              boxShadow: `0 8px 22px ${t.shadow}`,
              textAlign: "center",
            }}
          >
            {name ? (
              <div style={{ fontSize: 9.5, letterSpacing: "0.16em", textTransform: "uppercase", opacity: 0.7, fontWeight: 600 }}>{name}</div>
            ) : null}
            <div style={{ fontSize: 13.5, fontWeight: 700, fontVariantNumeric: "tabular-nums", marginTop: name ? 1 : 0 }}>
              {count.toLocaleString("tr-TR")} <span style={{ fontWeight: 500, opacity: 0.75, fontSize: 12 }}>arsa</span>
            </div>
          </div>
        )}
      </div>
    </Marker>
  );
}

/**
 * Bölge–mahalle: neon orb; parsel: mini SVG damlacık (altın stroke, koyu dolgu).
 */
export function MapBubbleLayer({ data, level, onMarkerClick }: MapBubbleLayerProps) {
  const z = useMapZoom();
  const maps = useMap();
  const raw = (data.features ?? []) as Feature<Point, CountPointProps>[];
  // Rev.03/02: dünya ölçeğinde ülke kümesi — iç içe sayı kümeleri gösterilmez; tek "Türkiye" damlası (aynı tekil ilanların toplamı).
  const countryMode = level === "region" && z < 3.8 && raw.length > 1;
  const features = useMemo<Feature<Point, CountPointProps>[]>(() => {
    if (!countryMode) return raw;
    const total = raw.reduce((s, f) => s + Number(f.properties?.count ?? 0), 0);
    const base = raw[0]!.properties;
    return [
      {
        type: "Feature",
        id: "country-tr",
        geometry: { type: "Point", coordinates: [35.2, 39.0] },
        properties: { ...base, id: "country-tr", name: "Türkiye", count: total } as CountPointProps,
      },
    ];
  }, [countryMode, raw]);
  const onClick: MapBubbleLayerProps["onMarkerClick"] = countryMode
    ? () => maps.current?.flyTo({ center: [35.2, 39.0], zoom: 5.2, duration: 1400, essential: true })
    : onMarkerClick;
  const declutterOffsets = useDeclutterOffsets(features, level, z);

  /** Baloncuk üstündeki sayı: GeoJSON `properties.count` (kaynak: `buildHierarchyIndex` + `buildVisibleCountGeoFromHierarchy`). */
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const list = data.features ?? [];
    if (list.length === 0) return;
    const nums = list.map((f) => Number((f as Feature<Point, CountPointProps>).properties?.count ?? 0));
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const unique = new Set(nums).size;
    console.log("[COUNT TRACE UI] summary", { level, markers: list.length, uniqueCountValues: unique, min, max });
    for (let i = 0; i < Math.min(12, list.length); i++) {
      const f = list[i] as Feature<Point, CountPointProps>;
      const p = f.properties;
      console.log("[COUNT TRACE UI]", {
        level,
        name: p?.name,
        count: p?.count,
        id: p?.id,
        district: p?.district,
        city: p?.city,
      });
    }
  }, [data, level]);

  return (
    <>
      {features.map((feat) => {
        const key = markerKeyFor(feat);
        const offset = declutterOffsets.get(key);
        return (
          <OrbMarker
            key={key}
            feature={feat}
            level={level}
            zoom={z}
            onMarkerClick={onClick}
            offsetX={offset?.dx}
            offsetY={offset?.dy}
          />
        );
      })}
    </>
  );
}
