import { computeTrendSeries, getDailyChangePct } from "@/lib/priceTrend";
import { getDemandPressure, getTerronSalePricePerM2 } from "@/lib/propertySalePrice";
import type { PropertyRow } from "@/lib/terron/propertyRow";

export const SEED = "market";

export function clamp01(x: number) {
  return Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
}

export function soldRatio(p: PropertyRow) {
  const total = Number(p.total_area_m2 ?? 0);
  if (total <= 0) return 0;
  return clamp01(Number(p.sold_m2 ?? 0) / total);
}

export function availableM2(p: PropertyRow) {
  const total = Number(p.total_area_m2 ?? 0);
  return Math.max(0, p.available_m2 != null ? Number(p.available_m2) : total - Number(p.sold_m2 ?? 0));
}

/** İl bazında ortalama doluluk (bölgesel talep). */
export function cityDemandMap(items: PropertyRow[]) {
  const sums = new Map<string, { s: number; n: number }>();
  for (const it of items) {
    const k = it.city ?? "";
    const cur = sums.get(k) ?? { s: 0, n: 0 };
    cur.s += soldRatio(it);
    cur.n += 1;
    sums.set(k, cur);
  }
  const out = new Map<string, number>();
  for (const [k, v] of sums) out.set(k, v.n ? v.s / v.n : 0);
  return out;
}

export type Enriched = {
  p: PropertyRow;
  price: number;
  daily: number;
  /** Son 90 günün m² fiyatı (ölçeklenmiş), grafikler için. */
  series: number[];
  change30: number;
  change90: number;
  change365: number;
  fill: number;
  demand: number;
};

/** Bir ilanın son `days` günlük m² fiyat serisi — bugünkü fiyata ölçeklenmiş endeks. */
export function priceSeries(p: PropertyRow, regionDemand: number, days: number): number[] {
  const price = getTerronSalePricePerM2(p, SEED);
  const ts = computeTrendSeries(p, SEED, regionDemand);
  const idx = ts.index;
  const last = idx[idx.length - 1] || 1;
  const n = Math.min(idx.length, days + 1);
  return idx.slice(idx.length - n).map((v) => (v / last) * price);
}

export function enrich(items: PropertyRow[]): Enriched[] {
  const cd = cityDemandMap(items);
  return items.map((p) => {
    const rd = cd.get(p.city ?? "") ?? 0;
    const price = getTerronSalePricePerM2(p, SEED);
    const ts = computeTrendSeries(p, SEED, rd);
    const idx = ts.index;
    const last = idx[idx.length - 1] || 1;
    const series = idx.slice(Math.max(0, idx.length - 91)).map((v) => (v / last) * price);
    return {
      p,
      price,
      daily: getDailyChangePct(p, SEED, rd),
      series,
      // Fiyat geçmişi tablosu yok: "30 gün" olarak ilanın kayıtlı bölge eğilimi gösterilir (fiyat formülüne de giren değer).
      change30: Number(p.last_30d_change ?? 0),
      change90: ts.changeOver(90),
      change365: ts.changeOver(365),
      fill: soldRatio(p),
      demand: getDemandPressure(p),
    };
  });
}

/**
 * Fiyat eğrisi — GERÇEK formül, simülasyon değil: arsanın doluluğu (satılan m² oranı) `fill` olsaydı
 * m² fiyatı ne olurdu? Sunucudaki terron_sale_price_per_m2 ile aynı hesap; yalnız sold_m2 değişir.
 * Elimizde fiyat geçmişi tablosu olmadığı için "geçmiş grafiği" yerine bu gösterilir.
 */
export function priceAtFill(p: PropertyRow, fill: number) {
  const total = Math.max(1, Number(p.total_area_m2 ?? 1));
  const sold = clamp01(fill) * total;
  return getTerronSalePricePerM2({ ...p, sold_m2: sold, available_m2: total - sold } as PropertyRow, SEED);
}

export function priceCurve(p: PropertyRow, steps = 41) {
  const pts: { fill: number; price: number }[] = [];
  for (let i = 0; i < steps; i++) {
    const f = i / (steps - 1);
    pts.push({ fill: f, price: priceAtFill(p, f) });
  }
  return pts;
}

/**
 * Fiyatın bileşenleri — lib/propertySalePrice.ts ve sunucudaki terron_sale_price_per_m2 ile aynı formül.
 * Ekranda "Bu fiyat nasıl oluşuyor?" bölümü için.
 */
export function priceBreakdown(p: PropertyRow) {
  const total = Math.max(1, Number(p.total_area_m2 ?? 1));
  const sold = Math.max(0, Number(p.sold_m2 ?? 0));
  const fromSold = (sold / total) * 0.65;
  const fromDev = clamp01(Number(p.development_score ?? 50) / 100) * 0.22;
  const fromTrend = clamp01((Number(p.last_30d_change ?? 0) + 12) / 24) * 0.13;
  const pressure = clamp01(fromSold + fromDev + fromTrend);
  const price = getTerronSalePricePerM2(p, SEED);
  const premium = pressure * 0.16;
  const penalty = pressure < 0.22 ? (0.22 - pressure) * 0.1 : 0;
  const base = price / ((1 + premium) * (1 - penalty));
  return {
    base,
    price,
    pressure,
    premiumPct: premium * 100,
    penaltyPct: penalty * 100,
    factors: [
      { key: "satis", label: "Satış hızı", hint: "Satılan m² / toplam m²", weight: 0.65, value: fromSold / 0.65 },
      { key: "gelisim", label: "Bölge gelişimi", hint: "Altyapı, imar ve çevre puanı", weight: 0.22, value: fromDev / 0.22 },
      { key: "momentum", label: "Son 30 gün eğilimi", hint: "Bölgedeki fiyat hareketi", weight: 0.13, value: fromTrend / 0.13 },
    ],
  };
}
