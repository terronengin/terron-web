"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getCachedProperties } from "@/lib/propertiesCache";
import { supabase } from "@/lib/supabaseClient";
import type { PropertyRow } from "@/lib/terron/propertyRow";
import { cityDemandMap, enrich, type Enriched } from "@/lib/ui/marketData";
import { AppShell } from "../components/AppShell";
import { PropertyDetail } from "../components/market/PropertyDetail";
import { Card, Delta, Eyebrow, FillBar, fmtTRY, Monogram, Page, PageTitle, Pill, Skeleton, Sparkline } from "../components/ui/kit";

type SortKey = "one" | "yukselen" | "uygun" | "dolu";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "one", label: "Öne çıkan" },
  { key: "yukselen", label: "En çok yükselen" },
  { key: "uygun", label: "Uygun m²" },
  { key: "dolu", label: "En çok talep" },
];

function useIsWide(min = 980) {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${min}px)`);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [min]);
  return wide;
}

export default function MarketPage() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<PropertyRow[]>([]);
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [sort, setSort] = useState<SortKey>("one");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const wide = useIsWide(960);

  useEffect(() => {
    let off = false;
    getCachedProperties()
      .then((rows) => !off && setItems(rows))
      .finally(() => !off && setLoading(false));
    supabase.auth.getUser().then(({ data }) => !off && setUserId(data.user?.id ?? null));
    return () => {
      off = true;
    };
  }, []);

  const enriched = useMemo(() => enrich(items), [items]);
  const demand = useMemo(() => cityDemandMap(items), [items]);

  const cities = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of items) if (it.city) m.set(it.city, (m.get(it.city) ?? 0) + 1);
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [items]);

  const list = useMemo(() => {
    const s = q.trim().toLocaleLowerCase("tr-TR");
    const out = enriched.filter((e) => {
      if (city && e.p.city !== city) return false;
      if (!s) return true;
      return `${e.p.title} ${e.p.city} ${e.p.district ?? ""} ${e.p.neighborhood ?? ""}`.toLocaleLowerCase("tr-TR").includes(s);
    });
    const by: Record<SortKey, (a: Enriched, b: Enriched) => number> = {
      one: (a, b) => b.demand * 2 + b.change30 / 10 - (a.demand * 2 + a.change30 / 10),
      yukselen: (a, b) => b.change30 - a.change30,
      uygun: (a, b) => a.price - b.price,
      dolu: (a, b) => b.fill - a.fill,
    };
    return out.sort(by[sort]);
  }, [enriched, q, city, sort]);

  // Geniş ekranda ilk ilan otomatik seçili olsun — sağ panel boş kalmasın.
  useEffect(() => {
    if (wide && !selectedId && list.length > 0) setSelectedId(list[0]!.p.id);
  }, [wide, selectedId, list]);

  const selected = enriched.find((e) => e.p.id === selectedId) ?? null;

  // Özet: tüm arsaların ortalama serisi = "Terron Arsa Endeksi"
  const indexSeries = useMemo(() => {
    if (enriched.length === 0) return [];
    const n = Math.min(...enriched.map((e) => e.series.length));
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (const e of enriched) s += e.series[e.series.length - n + i]! / e.series[e.series.length - 1]!;
      out.push((s / enriched.length) * 100);
    }
    return out;
  }, [enriched]);
  const index30 = indexSeries.length > 31 ? (indexSeries[indexSeries.length - 1]! / indexSeries[indexSeries.length - 31]! - 1) * 100 : 0;
  const avgPrice = enriched.length ? enriched.reduce((s, e) => s + e.price, 0) / enriched.length : 0;
  const topCity = useMemo(() => {
    let best: [string, number] | null = null;
    for (const [c, v] of demand) if (c && (!best || v > best[1])) best = [c, v];
    return best;
  }, [demand]);

  function onBought(id: string, m2: number) {
    setItems((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const total = Number(p.total_area_m2 ?? 0);
        const avail = p.available_m2 != null ? Number(p.available_m2) : total;
        return { ...p, available_m2: Math.max(0, avail - m2), sold_m2: Number(p.sold_m2 ?? 0) + m2 };
      })
    );
  }

  const cols = wide ? "minmax(0,1fr) 96px 92px" : "minmax(0,1fr) 92px";

  return (
    <AppShell>
      <Page max={1240}>
        <PageTitle
          title="Market"
          subtitle={loading ? "Arsalar yükleniyor…" : `${items.length} arsa · ${cities.length} il · fiyatlar m² başına`}
          right={
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                height: 42,
                minWidth: 260,
                padding: "0 14px",
                borderRadius: 14,
                border: "1px solid var(--t-line-2)",
                background: "var(--t-surface)",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                <circle cx="11" cy="11" r="7" stroke="var(--t-text-3)" strokeWidth="2" />
                <path d="m20 20-3.5-3.5" stroke="var(--t-text-3)" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Arsa, il veya ilçe ara"
                style={{ flex: 1, border: "none", outline: "none", background: "transparent", color: "var(--t-text)", fontSize: 14 }}
              />
            </div>
          }
        />

        {/* Özet kartları */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12, marginBottom: 18 }}>
          <Card padding={16}>
            <Eyebrow>Terron Arsa Endeksi · 30 gün</Eyebrow>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 8, gap: 10 }}>
              <div>
                <div className="t-num" style={{ fontSize: 24, fontWeight: 700, color: index30 >= 0 ? "var(--t-up)" : "var(--t-down)" }}>
                  {loading || !indexSeries.length ? "—" : `${index30 >= 0 ? "+" : ""}${index30.toFixed(2).replace(".", ",")}%`}
                </div>
                <div style={{ marginTop: 2, fontSize: 12.5, color: "var(--t-text-3)" }}>Tüm arsaların ortalama değer değişimi</div>
              </div>
              <Sparkline values={indexSeries.slice(-31)} width={110} height={40} />
            </div>
          </Card>
          <Card padding={16}>
            <Eyebrow>Ortalama m² fiyatı</Eyebrow>
            <div className="t-num" style={{ fontSize: 24, fontWeight: 700, marginTop: 8 }}>
              {loading ? "—" : `₺${fmtTRY(avgPrice)}`}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--t-text-3)", marginTop: 2 }}>Tüm aktif ilanlar</div>
          </Card>
          <Card padding={16}>
            <Eyebrow>En çok talep gören il</Eyebrow>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 8 }}>{topCity?.[0] ?? "—"}</div>
            <div style={{ fontSize: 12.5, color: "var(--t-text-3)", marginTop: 2 }}>
              {topCity ? `Ortalama doluluk %${(topCity[1] * 100).toFixed(1).replace(".", ",")}` : "Henüz satış yok"}
            </div>
          </Card>
        </div>

        {/* Filtreler */}
        <div className="t-scroll" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8 }}>
          <Pill active={!city} onClick={() => setCity("")}>
            Tüm iller
          </Pill>
          {cities.map(([c, n]) => (
            <Pill key={c} active={city === c} onClick={() => setCity(city === c ? "" : c)}>
              {c} <span style={{ opacity: 0.55, marginLeft: 4 }}>{n}</span>
            </Pill>
          ))}
        </div>
        <div style={{ display: "flex", overflowX: "auto", margin: "6px 0 14px" }}>
          {SORTS.map((s) => (
            <button
              key={s.key}
              onClick={() => setSort(s.key)}
              className="t-press"
              style={{
                border: "none",
                background: "transparent",
                padding: "6px 2px",
                marginRight: 18,
                fontSize: 13.5,
                fontWeight: sort === s.key ? 700 : 500,
                color: sort === s.key ? "var(--t-text)" : "var(--t-text-3)",
                borderBottom: `2px solid ${sort === s.key ? "var(--t-accent)" : "transparent"}`,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: wide ? "minmax(0, 1.25fr) minmax(380px, 1fr)" : "1fr", gap: 18, alignItems: "start" }}>
          {/* Liste */}
          <Card padding={0} style={{ overflow: "hidden" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: cols,
                gap: 12,
                padding: "12px 16px",
                borderBottom: "1px solid var(--t-line)",
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: 0.5,
                color: "var(--t-text-3)",
                textTransform: "uppercase",
              }}
            >
              <span>Arsa</span>
              {wide && <span>30 gün</span>}
              <span style={{ textAlign: "right" }}>m² fiyatı</span>
            </div>

            {loading ? (
              Array.from({ length: 7 }).map((_, i) => (
                <div key={i} style={{ display: "flex", gap: 12, padding: "14px 16px", alignItems: "center" }}>
                  <Skeleton w={40} h={40} />
                  <div style={{ flex: 1, display: "grid", gap: 6 }}>
                    <Skeleton h={13} w="55%" />
                    <Skeleton h={11} w="35%" />
                  </div>
                </div>
              ))
            ) : list.length === 0 ? (
              <div style={{ padding: 36, textAlign: "center", color: "var(--t-text-2)", fontSize: 14 }}>Aramanızla eşleşen arsa bulunamadı.</div>
            ) : (
              list.map((e) => {
                const active = e.p.id === selectedId;
                return (
                  <button
                    key={e.p.id}
                    onClick={() => setSelectedId(e.p.id)}
                    className="t-row-hover t-focus"
                    style={{
                      display: "grid",
                      gridTemplateColumns: cols,
                      gap: 12,
                      alignItems: "center",
                      width: "100%",
                      padding: "12px 16px",
                      border: "none",
                      borderBottom: "1px solid var(--t-line)",
                      background: active ? "var(--t-surface-2)" : "transparent",
                      boxShadow: active ? "inset 3px 0 0 var(--t-accent)" : "none",
                      color: "var(--t-text)",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      <Monogram text={e.p.city || e.p.title} size={40} />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 14, fontWeight: 650, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {e.p.title}
                        </span>
                        <span style={{ display: "block", fontSize: 12, color: "var(--t-text-3)", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {e.p.city}
                          {e.p.district ? ` · ${e.p.district}` : ""}
                          <span className="t-num"> · %{(e.fill * 100).toFixed(1).replace(".", ",")} dolu</span>
                        </span>
                        <span style={{ display: "block", width: 120, marginTop: 6 }}>
                          <FillBar ratio={Math.max(e.fill, 0.004)} height={3} />
                        </span>
                      </span>
                    </span>
                    {wide && <Sparkline values={e.series.slice(-31)} width={90} height={30} />}
                    <span style={{ textAlign: "right" }}>
                      <span className="t-num" style={{ display: "block", fontSize: 14.5, fontWeight: 700 }}>
                        ₺{fmtTRY(e.price)}
                      </span>
                      <Delta value={e.change30} size={12} />
                    </span>
                  </button>
                );
              })
            )}
          </Card>

          {/* Detay (geniş ekran) */}
          {wide && (
            <div style={{ position: "sticky", top: 0, minWidth: 0 }}>
              <Card padding={20} className="t-scroll" style={{ maxHeight: "calc(100dvh - 150px)", overflowY: "auto" }}>
                {selected ? (
                  <PropertyDetail
                    property={selected.p}
                    regionDemand={demand.get(selected.p.city ?? "") ?? 0}
                    userId={userId}
                    onBought={onBought}
                  />
                ) : (
                  <div style={{ padding: 30, textAlign: "center", color: "var(--t-text-3)" }}>Bir arsa seçin</div>
                )}
              </Card>
            </div>
          )}
        </div>
      </Page>

      {/* Detay (dar ekran: tam ekran sayfa) */}
      {!wide && selected && (
        <div
          className="t-scroll"
          style={{ position: "absolute", inset: 0, zIndex: 20, overflowY: "auto", background: "var(--t-bg)", padding: "16px 16px 40px" }}
        >
          <PropertyDetail
            property={selected.p}
            regionDemand={demand.get(selected.p.city ?? "") ?? 0}
            userId={userId}
            onBought={onBought}
            onClose={() => setSelectedId(null)}
          />
        </div>
      )}
    </AppShell>
  );
}
