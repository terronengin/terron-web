"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getCachedProperties } from "@/lib/propertiesCache";
import { supabase } from "@/lib/supabaseClient";
import type { PropertyRow } from "@/lib/terron/propertyRow";
import { availableM2, cityDemandMap, enrich, type Enriched } from "@/lib/ui/marketData";
import { displayTitle, placeLabel } from "@/lib/ui/placeName";
import { AppShell } from "../components/AppShell";
import { PropertyDetail } from "../components/market/PropertyDetail";
import { LandThumb } from "../components/ui/brand";
import { Card, Delta, Eyebrow, FillBar, fmtTRY, Page, PageTitle, Pill, Skeleton } from "../components/ui/kit";

type SortKey = "one" | "yukselen" | "uygun" | "dolu" | "kalan";
// Rev.02/21: her sıralamanın ölçülebilir tanımı ekranda yazar (gizli "öne çıkarma" yok).
const SORTS: { key: SortKey; label: string; def: string }[] = [
  { key: "one", label: "Öne çıkan", def: "Formül: il ortalama doluluğu × 2 + 30 günlük bölge eğilimi ÷ 10. Ücretli öne çıkarma yoktur." },
  { key: "uygun", label: "En düşük m² fiyatı", def: "Terron m² fiyatı, düşükten yükseğe." },
  { key: "dolu", label: "En dolu", def: "Satılmış alan ÷ toplam alan, yüksekten düşüğe." },
  { key: "kalan", label: "En çok kalan alan", def: "Satılabilir kalan m², çoktan aza." },
  { key: "yukselen", label: "Bölge eğilimi (30 gün)", def: "İlan kaydındaki 30 günlük bölge eğilimi, yüksekten düşüğe. Gerçekleşen işlem fiyatı değildir." },
];
const FAV_KEY = "terron_favoriler";
const MAX_CMP = 4;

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
  // 6.800 satırı birden çizmek telefonda ağır; 60'ar gösterilir (arama/filtre değişince başa döner).
  const PAGE_SIZE = 60;
  const [shown, setShown] = useState(PAGE_SIZE);
  const wide = useIsWide(960);
  const [favs, setFavs] = useState<string[]>([]);
  const [onlyFav, setOnlyFav] = useState(false);
  const [cmp, setCmp] = useState<string[]>([]);
  const [cmpOpen, setCmpOpen] = useState(false);
  useEffect(() => {
    try {
      setFavs(JSON.parse(localStorage.getItem(FAV_KEY) || "[]"));
    } catch {
      /* boş */
    }
  }, []);
  const toggleFav = (id: string) =>
    setFavs((f) => {
      const n = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
      setLive(f.includes(id) ? "Favorilerden çıkarıldı." : "Favorilere eklendi (bu cihazda saklanır).");
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(n));
      } catch {
        /* boş */
      }
      return n;
    });
  useEffect(() => setShown(PAGE_SIZE), [q, city, sort, onlyFav]);
  const [live, setLive] = useState("");
  const toggleCmp = (id: string) =>
    setCmp((c) => {
      if (c.includes(id)) {
        setLive("Karşılaştırmadan çıkarıldı.");
        return c.filter((x) => x !== id);
      }
      if (c.length >= MAX_CMP) {
        setLive(`En fazla ${MAX_CMP} arsa karşılaştırılabilir.`);
        return c;
      }
      setLive(`Karşılaştırmaya eklendi (${c.length + 1}/${MAX_CMP}).`);
      return [...c, id];
    });

  useEffect(() => {
    let off = false;
    getCachedProperties()
      .then((rows) => !off && setItems(rows))
      .finally(() => !off && setLoading(false));
    supabase.auth.getUser().then(({ data }) => !off && setUserId(data.user?.id ?? null));
    // Rev.03/03: 2B haritadaki il damlasından gelinirse (/market?il=Hatay) o il seçili açılır.
    const il = new URLSearchParams(window.location.search).get("il");
    if (il) setCity(il);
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
      if (onlyFav && !favs.includes(e.p.id)) return false;
      if (!s) return true;
      return `${e.p.title} ${e.p.city} ${e.p.district ?? ""} ${e.p.neighborhood ?? ""}`.toLocaleLowerCase("tr-TR").includes(s);
    });
    const by: Record<SortKey, (a: Enriched, b: Enriched) => number> = {
      one: (a, b) => b.demand * 2 + b.change30 / 10 - (a.demand * 2 + a.change30 / 10),
      yukselen: (a, b) => b.change30 - a.change30,
      uygun: (a, b) => a.price - b.price,
      dolu: (a, b) => b.fill - a.fill,
      kalan: (a, b) => availableM2(b.p) - availableM2(a.p),
    };
    return out.sort(by[sort]);
  }, [enriched, q, city, sort, onlyFav, favs]);

  // Geniş ekranda ilk ilan otomatik seçili olsun — sağ panel boş kalmasın.
  useEffect(() => {
    if (wide && !selectedId && list.length > 0) setSelectedId(list[0]!.p.id);
  }, [wide, selectedId, list]);

  const selected = enriched.find((e) => e.p.id === selectedId) ?? null;

  // Fiyat geçmişi tablosu yok: özet, ilanların kayıtlı 30 günlük bölge eğiliminin ortalamasıdır (uydurma seri değil).
  const index30 = enriched.length ? enriched.reduce((s, e) => s + e.change30, 0) / enriched.length : 0;
  // Rev.03/04: gerçek ve SİMÜLASYON sayaçları ayrı; örnek ilanların "satılan m²"si gerçek satış değildir.
  const realCount = enriched.filter((e) => e.p.is_real === true).length;
  const simCount = enriched.length - realCount;
  const realSoldM2 = enriched.reduce((s, e) => s + (e.p.is_real === true ? Number(e.p.sold_m2 ?? 0) : 0), 0);
  const simSoldM2 = enriched.reduce((s, e) => s + (e.p.is_real === true ? 0 : Number(e.p.sold_m2 ?? 0)), 0);
  const nf = new Intl.NumberFormat("tr-TR");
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
          subtitle={loading ? "Arsalar yükleniyor…" : `Gerçek: ${nf.format(realCount)} ilan · ${nf.format(Math.round(realSoldM2))} m² satıldı  |  SİMÜLASYON: ${nf.format(simCount)} örnek ilan · ${nf.format(Math.round(simSoldM2))} m² (örnek veri, gerçek satış değil) · ${cities.length} il · ort. ₺${fmtTRY(avgPrice)}/m²`}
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

        {/* Filtreler */}
        <div className="t-scroll" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8 }}>
          <Pill active={onlyFav} onClick={() => setOnlyFav((v) => !v)}>
            ★ Favoriler <span style={{ opacity: 0.55, marginLeft: 4 }}>{favs.length}</span>
          </Pill>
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
        <div style={{ fontSize: 12, color: "var(--t-text-3)", margin: "-6px 0 14px" }}>
          Sıralama ölçütü: {SORTS.find((s) => s.key === sort)?.def}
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
              {wide && <span>Doluluk</span>}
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
              list.slice(0, shown).map((e) => {
                const active = e.p.id === selectedId;
                const fav = favs.includes(e.p.id);
                const inCmp = cmp.includes(e.p.id);
                return (
                  <div
                    key={e.p.id}
                    style={{
                      display: "flex",
                      alignItems: "stretch",
                      borderBottom: "1px solid var(--t-line)",
                      background: active ? "var(--t-surface-2)" : "transparent",
                      boxShadow: active ? "inset 3px 0 0 var(--t-accent)" : "none",
                    }}
                  >
                  <button
                    onClick={() => setSelectedId(e.p.id)}
                    className="t-row-hover t-focus"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: "grid",
                      gridTemplateColumns: cols,
                      gap: 12,
                      alignItems: "center",
                      padding: "12px 4px 12px 16px",
                      border: "none",
                      background: "transparent",
                      color: "var(--t-text)",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      <span className="t-row-thumb" style={{ width: 86, flexShrink: 0 }}>
                        <LandThumb lat={e.p.latitude} lng={e.p.longitude} width={172} height={120} zoom={14.2} radius={11} />
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 15, fontWeight: 650, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {displayTitle(e.p)}
                        </span>
                        <span style={{ display: "block", fontSize: 12, color: "var(--t-text-3)", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {e.p.is_real !== true ? (
                            <span style={{ color: "var(--t-down)", fontWeight: 700, letterSpacing: 0.3, marginRight: 6 }}>SİMÜLASYON</span>
                          ) : null}
                          {placeLabel(e.p)}
                        </span>
                      </span>
                    </span>
                    {wide && (
                      <span style={{ display: "grid", gap: 5 }}>
                        <FillBar ratio={Math.max(e.fill, 0.004)} height={5} />
                        <span className="t-num" style={{ fontSize: 11.5, color: "var(--t-text-3)" }}>
                          %{(e.fill * 100).toFixed(1).replace(".", ",")}
                        </span>
                      </span>
                    )}
                    <span style={{ textAlign: "right" }}>
                      <span className="t-num" style={{ display: "block", fontSize: 14.5, fontWeight: 700 }}>
                        ₺{fmtTRY(e.price)}
                      </span>
                      <Delta value={e.change30} size={12} />
                    </span>
                  </button>
                  <span style={{ display: "flex", alignItems: "center", gap: 0, padding: "0 6px 0 0" }}>
                    <button
                      type="button"
                      aria-label={fav ? "Favorilerden çıkar" : "Favorilere ekle"}
                      aria-pressed={fav}
                      onClick={() => toggleFav(e.p.id)}
                      style={{ width: 44, height: 44, borderRadius: 10, border: "none", background: "transparent", color: fav ? "var(--t-accent)" : "var(--t-text-3)", cursor: "pointer", fontSize: 18 }}
                    >
                      {fav ? "★" : "☆"}
                    </button>
                    <button
                      type="button"
                      aria-label={inCmp ? "Karşılaştırmadan çıkar" : "Karşılaştırmaya ekle"}
                      aria-pressed={inCmp}
                      title={!inCmp && cmp.length >= MAX_CMP ? `En fazla ${MAX_CMP} arsa karşılaştırılabilir` : "Karşılaştır"}
                      disabled={!inCmp && cmp.length >= MAX_CMP}
                      onClick={() => toggleCmp(e.p.id)}
                      style={{ width: 44, height: 44, borderRadius: 10, border: `1px solid ${inCmp ? "var(--t-accent)" : "transparent"}`, background: inCmp ? "var(--t-accent-soft)" : "transparent", color: inCmp ? "var(--t-accent)" : "var(--t-text-3)", cursor: "pointer", fontSize: 13, fontWeight: 700 }}
                    >
                      ⇄
                    </button>
                  </span>
                  </div>
                );
              })
            )}
            {!loading && list.length > shown && (
              <div style={{ padding: 14, display: "grid", justifyItems: "center", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => setShown((n) => n + PAGE_SIZE)}
                  style={{ padding: "10px 20px", borderRadius: 999, border: "1px solid var(--t-line-2)", background: "var(--t-surface-2)", color: "var(--t-text)", fontWeight: 650, cursor: "pointer" }}
                >
                  Daha fazla göster
                </button>
                <span style={{ fontSize: 12, color: "var(--t-text-3)" }}>
                  {shown.toLocaleString("tr-TR")} / {list.length.toLocaleString("tr-TR")} arsa gösteriliyor
                </span>
              </div>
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

      <div role="status" aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        {live}
      </div>
      {cmp.length > 0 && !cmpOpen && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: 86,
            transform: "translateX(-50%)",
            zIndex: 25,
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 12px 10px 16px",
            borderRadius: 999,
            background: "var(--t-surface-3)",
            border: "1px solid var(--t-line-2)",
            boxShadow: "var(--t-shadow)",
            whiteSpace: "nowrap",
          }}
        >
          <span style={{ fontSize: 13.5 }}>
            <b>{cmp.length}</b> / {MAX_CMP} arsa seçildi
          </span>
          <button type="button" onClick={() => setCmp([])} style={{ border: "none", background: "transparent", color: "var(--t-text-3)", cursor: "pointer", fontSize: 13 }}>
            Temizle
          </button>
          <button
            type="button"
            disabled={cmp.length < 2}
            onClick={() => setCmpOpen(true)}
            style={{ padding: "8px 14px", borderRadius: 999, border: "none", background: cmp.length < 2 ? "var(--t-surface-2)" : "var(--t-accent)", color: cmp.length < 2 ? "var(--t-text-3)" : "#fff", fontWeight: 700, cursor: cmp.length < 2 ? "default" : "pointer" }}
          >
            {cmp.length < 2 ? "En az 2 seçin" : "Karşılaştır"}
          </button>
        </div>
      )}

      {cmpOpen && (
        <CompareDialog
          rows={cmp.map((id) => enriched.find((e) => e.p.id === id)).filter((x): x is Enriched => Boolean(x))}
          onRemove={(id) => setCmp((c) => c.filter((x) => x !== id))}
          onClose={() => setCmpOpen(false)}
        />
      )}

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

/** Rev.02/21: 2–4 arsayı yan yana; her satırın kaynağı yazar, en iyi değer vurgulanmaz (öneri değil). */
function CompareDialog({ rows, onRemove, onClose }: { rows: Enriched[]; onRemove: (id: string) => void; onClose: () => void }) {
  useEffect(() => {
    if (rows.length < 2) onClose();
  }, [rows.length, onClose]);
  const n = (v: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v);
  const budget = 100000;
  const facts: { k: string; src: string; v: (e: Enriched) => React.ReactNode }[] = [
    { k: "Veri türü", src: "", v: (e) => (e.p.is_real === true ? (e.p.is_verified ? "Gerçek · belgeler incelendi" : "Gerçek · inceleme bekliyor") : <b style={{ color: "var(--t-down)" }}>SİMÜLASYON</b>) },
    { k: "Konum", src: "ilan sahibi beyanı", v: (e) => placeLabel(e.p, true) },
    { k: "m² fiyatı", src: "Terron formülü", v: (e) => `₺${fmtTRY(e.price)}` },
    { k: "Toplam alan", src: "ilan", v: (e) => `${n(Number(e.p.total_area_m2 ?? 0))} m²` },
    { k: "Kalan alan", src: "ilan kaydı", v: (e) => `${n(availableM2(e.p))} m²` },
    { k: "Doluluk", src: "satılan ÷ toplam", v: (e) => `%${(e.fill * 100).toFixed(1).replace(".", ",")}` },
    { k: "Bölge eğilimi (30 gün)", src: "ilan kaydı, işlem değil", v: (e) => `%${e.change30.toFixed(2).replace(".", ",")}` },
    { k: "En az alım", src: "ilan", v: (e) => `${n(Math.max(1, Number(e.p.min_buy_m2 ?? 1)))} m²` },
    { k: "İmar durumu", src: "ilan sahibi beyanı", v: (e) => e.p.zoning_status || "veri yok" },
    { k: "Ada / parsel", src: "ilan sahibi beyanı", v: (e) => (e.p.ada_no || e.p.parcel_no ? `${e.p.ada_no || "—"} / ${e.p.parcel_no || "—"}` : "veri yok") },
    { k: `₺${n(budget)} ile alınabilecek`, src: "%0,5 alım ücreti dahil, vergi hariç", v: (e) => `${n(Math.floor(budget / (e.price * 1.005)))} m²` },
    { k: "Risk ve gelişim puanı", src: "belgeli dayanak yok", v: () => "veri yok" },
  ];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Arsa karşılaştırma"
      onClick={onClose}
      style={{ position: "absolute", inset: 0, zIndex: 45, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)", display: "grid", placeItems: "center", padding: 12 }}
    >
      <div onClick={(ev) => ev.stopPropagation()} className="t-scroll" style={{ width: "100%", maxWidth: 1100, maxHeight: "calc(100dvh - 40px)", overflow: "auto", background: "var(--t-surface)", border: "1px solid var(--t-line-2)", borderRadius: 18, padding: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div style={{ fontSize: 19, fontWeight: 700, flex: 1 }}>Karşılaştırma</div>
          <button type="button" onClick={onClose} style={{ height: 34, padding: "0 14px", borderRadius: 10, border: "1px solid var(--t-line-2)", background: "transparent", color: "var(--t-text)", cursor: "pointer", fontWeight: 600 }}>
            Kapat
          </button>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5, minWidth: 180 + rows.length * 170 }}>
            <thead>
              <tr>
                <th style={{ width: 180 }} />
                {rows.map((e) => (
                  <th key={e.p.id} style={{ textAlign: "left", verticalAlign: "top", padding: "0 10px 12px" }}>
                    <LandThumb lat={e.p.latitude} lng={e.p.longitude} width={300} height={150} zoom={14.6} radius={10} />
                    <div style={{ fontWeight: 650, marginTop: 8, lineHeight: 1.3 }}>{displayTitle(e.p)}</div>
                    <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                      <a href={`/arsa/${e.p.id}`} style={{ fontSize: 12, color: "var(--t-accent)", fontWeight: 600 }}>
                        Terminal →
                      </a>
                      <button type="button" onClick={() => onRemove(e.p.id)} style={{ border: "none", background: "transparent", color: "var(--t-text-3)", cursor: "pointer", fontSize: 12, padding: 0 }}>
                        Çıkar
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {facts.map((f) => (
                <tr key={f.k} style={{ borderTop: "1px solid var(--t-line)" }}>
                  <td style={{ padding: "10px 10px 10px 0", verticalAlign: "top" }}>
                    <div style={{ fontWeight: 650 }}>{f.k}</div>
                    {f.src ? <div style={{ fontSize: 11, color: "var(--t-text-3)" }}>{f.src}</div> : null}
                  </td>
                  {rows.map((e) => (
                    <td key={e.p.id} className="t-num" style={{ padding: "10px", verticalAlign: "top" }}>
                      {f.v(e)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 11.5, color: "var(--t-text-3)", marginTop: 10, lineHeight: 1.5 }}>
          Bu tablo bir yatırım tavsiyesi değildir; değerler ilan kaydı ve Terron fiyat formülünden gelir, bağımsız değerleme değildir.
        </div>
      </div>
    </div>
  );
}
