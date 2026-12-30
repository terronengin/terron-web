"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { calculateSellQuoteTRY, grossAssetFromTotalPaid } from "@/lib/sim/realEstatePrice";
import { getTerronExitPricePerM2, type TerronPropertyPricingInput } from "@/lib/propertySalePrice";
import { invalidatePropertiesCache } from "@/lib/propertiesCache";
import { ensureAndLoadWallet, notifyWalletChanged, WALLET_CHANGED_EVENT } from "@/lib/wallet";
import type { PropertyRow } from "@/lib/terron/propertyRow";
import { soldRatio } from "@/lib/ui/marketData";
import { AppShell } from "../components/AppShell";
import { LandThumb, TerronMark } from "../components/ui/brand";
import { Badge, Button, Card, Delta, Divider, Eyebrow, FillBar, fmtM2, fmtTRY, Monogram, Page, PageTitle, Pill, Row, Skeleton } from "../components/ui/kit";

type RealPositionRow = { id: string; property_id: string; m2: number | null; total_paid: number | null; created_at: string };

type PropertyLite = {
  id: string;
  title: string | null;
  city: string | null;
  latitude?: number | null;
  longitude?: number | null;
  district?: string | null;
  price_per_m2: number | null;
  total_area_m2: number | null;
  available_m2: number | null;
  sold_m2: number | null;
  development_score: number | null;
  last_30d_change: number | null;
  quality_score: number | null;
  risk_score: number | null;
  rental_yield_annual: number | null;
  min_buy_m2: number | null;
  total_shares: number | null;
};

type UnifiedRow = {
  key: string;
  positionId: string;
  propertyId: string;
  created_at: string;
  title: string;
  city: string;
  m2: number;
  entryGross: number | null;
  totalPaid: number;
  currentGross: number | null;
  sellNetTry: number | null;
  sellFeeTry: number | null;
  netVsPaid: number | null;
  /** Arsanın doluluğu (satılan m² / toplam) — fiyatı yukarı iten asıl etken. */
  fill: number;
  lat: number | null;
  lng: number | null;
  district: string;
};

type SoldRow = {
  id: string;
  property_title: string | null;
  city: string | null;
  m2: number;
  total_paid: number;
  sell_net: number;
  profit_try: number;
  profit_pct: number;
  sold_at: string;
};

type TabKey = "aktif" | "satilan";

const CITY_COLORS = ["var(--t-accent)", "var(--t-info)", "var(--t-up)", "#c49bff", "#ff9f6b", "#7fd6d6", "var(--t-text-3)"];

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return iso;
  }
}

export default function PortfolioPage() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(true);
  const [realRows, setRealRows] = useState<RealPositionRow[]>([]);
  const [propById, setPropById] = useState<Record<string, PropertyLite>>({});
  const [soldRows, setSoldRows] = useState<SoldRow[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState<TabKey>("aktif");
  const [balance, setBalance] = useState<number | null>(null);
  const [sellAsk, setSellAsk] = useState<UnifiedRow | null>(null);
  const [selling, setSelling] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => ensureAndLoadWallet().then((v) => alive && setBalance(v));
    load();
    window.addEventListener(WALLET_CHANGED_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(WALLET_CHANGED_EVENT, load);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user ?? null;
      if (!user?.id) {
        if (!cancelled) {
          setSignedIn(false);
          setLoading(false);
        }
        return;
      }
      if (!cancelled) {
        setSignedIn(true);
        setUserId(user.id);
      }
      const [posResult, soldResult] = await Promise.all([
        supabase.from("positions").select("id,property_id,m2,total_paid,created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase
          .from("sold_positions")
          .select("id,property_title,city,m2,total_paid,sell_net,profit_try,profit_pct,sold_at")
          .eq("user_id", user.id)
          .order("sold_at", { ascending: false }),
      ]);
      if (cancelled) return;
      setSoldRows(soldResult.error ? [] : ((soldResult.data ?? []) as SoldRow[]));
      const positions = posResult.error ? [] : ((posResult.data ?? []) as RealPositionRow[]);
      setRealRows(positions);
      const ids = [...new Set(positions.map((p) => p.property_id).filter(Boolean))];
      if (ids.length > 0) {
        const { data: propData } = await supabase
          .from("properties")
          .select(
            "id,title,city,district,latitude,longitude,price_per_m2,total_area_m2,available_m2,sold_m2,development_score,last_30d_change,quality_score,risk_score,rental_yield_annual,min_buy_m2,total_shares"
          )
          .in("id", ids);
        if (!cancelled) {
          const map: Record<string, PropertyLite> = {};
          for (const p of (propData ?? []) as PropertyLite[]) map[p.id] = p;
          setPropById(map);
        }
      } else if (!cancelled) setPropById({});
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const unified = useMemo<UnifiedRow[]>(() => {
    const scope = userId ?? "global";
    return realRows.map((r) => {
      const prop = propById[r.property_id];
      const m2 = Number(r.m2 ?? 0);
      const paid = Number(r.total_paid ?? 0);
      const entryGross = paid > 0 ? Math.round(grossAssetFromTotalPaid(paid)) : null;
      const salePx = prop ? getTerronExitPricePerM2(prop as TerronPropertyPricingInput, m2, scope) : 0;
      let sellNetTry: number | null = null;
      let sellFeeTry: number | null = null;
      let currentGross: number | null = null;
      let netVsPaid: number | null = null;
      if (prop && salePx > 0 && m2 > 0) {
        const q = calculateSellQuoteTRY(salePx, m2);
        sellNetTry = Math.round(q.netProceeds);
        sellFeeTry = Math.round(q.sellFee);
        currentGross = Math.round(q.grossSaleValue);
        if (paid > 0) netVsPaid = Math.round(q.netProceeds - paid);
      }
      const fill = prop ? soldRatio(prop as unknown as PropertyRow) : 0;
      return {
        key: `real_${r.id}`,
        positionId: r.id,
        propertyId: r.property_id,
        created_at: r.created_at,
        title: prop?.title?.trim() || `İlan ${r.property_id.slice(0, 8)}…`,
        city: prop?.city?.trim() || "—",
        m2,
        entryGross,
        totalPaid: paid,
        currentGross,
        sellNetTry,
        sellFeeTry,
        netVsPaid,
        fill,
        lat: prop?.latitude ?? null,
        lng: prop?.longitude ?? null,
        district: prop?.district?.trim() || "",
      };
    });
  }, [realRows, propById, userId]);

  const totals = useMemo(() => {
    let invested = 0;
    let value = 0;
    let net = 0;
    for (const r of unified) {
      invested += r.totalPaid;
      value += r.currentGross ?? r.totalPaid;
      net += r.sellNetTry ?? 0;
    }
    // Ücretler dahil gerçek sonuç: hesaba geçen − ödenen (DB'deki profit_try ücretleri içermiyor).
    const realized = soldRows.reduce((s, x) => s + (Number(x.sell_net ?? 0) - Number(x.total_paid ?? 0)), 0);
    // Rev.02/25: gerçekleşmemiş K/Z = şimdi satılsa ele geçecek (satış ücreti sonrası) − ödenen (alım ücreti dahil).
    const unrealized = net - invested;
    return { invested, value, net, realized, pnl: unrealized, pnlPct: invested > 0 ? (unrealized / invested) * 100 : 0 };
  }, [unified, soldRows]);

  // Arsa bazında: ödenen ↔ bugünkü değer (gerçek veriler; uydurma geçmiş grafiği yok).
  const compare = useMemo(() => {
    const m = new Map<string, { title: string; paid: number; value: number }>();
    for (const u of unified) {
      const cur = m.get(u.propertyId) ?? { title: u.title, paid: 0, value: 0 };
      cur.paid += u.totalPaid;
      cur.value += u.currentGross ?? u.totalPaid;
      m.set(u.propertyId, cur);
    }
    const rows = Array.from(m.values()).sort((a, b) => b.value - a.value).slice(0, 5);
    const max = Math.max(1, ...rows.map((r) => Math.max(r.paid, r.value)));
    return { rows, max };
  }, [unified]);

  const allocation = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of unified) m.set(u.city, (m.get(u.city) ?? 0) + (u.currentGross ?? u.totalPaid));
    const total = Array.from(m.values()).reduce((a, b) => a + b, 0) || 1;
    return Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([city, v], i) => ({ city, v, pct: v / total, color: CITY_COLORS[Math.min(i, CITY_COLORS.length - 1)]! }));
  }, [unified]);

  async function doSell(row: UnifiedRow) {
    const prop = propById[row.propertyId];
    const salePx = prop ? getTerronExitPricePerM2(prop as TerronPropertyPricingInput, row.m2, userId ?? "global") : 0;
    if (!prop || salePx <= 0 || row.m2 <= 0) {
      setToast({ ok: false, text: "Satış tutarı hesaplanamadı. Sayfayı yenileyip tekrar deneyin." });
      return;
    }
    const quote = calculateSellQuoteTRY(salePx, row.m2);
    const net = Math.round(quote.netProceeds);
    setSelling(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setToast({ ok: false, text: "Oturum süresi dolmuş. Yeniden giriş yapın." });
        return;
      }
      const res = await fetch("/api/portfolio/sell", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ positionId: row.positionId, minNet: Math.max(0, net - 2) }),
      });
      let json: { ok?: boolean; error?: string; netProceeds?: number } = {};
      try {
        json = (await res.json()) as typeof json;
      } catch {
        /* boş */
      }
      if (!res.ok || !json.ok) {
        setToast({ ok: false, text: json.error ?? `Satış tamamlanamadı (${res.status}).` });
        return;
      }
      setToast({ ok: true, text: `Satış tamamlandı. Hesabınıza ₺${fmtTRY(json.netProceeds ?? net)} geçti.` });
      setSellAsk(null);
      notifyWalletChanged();
      invalidatePropertiesCache();
      setRefresh((x) => x + 1);
    } finally {
      setSelling(false);
    }
  }

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const hasPositions = unified.length > 0;

  return (
    <AppShell>
      <Page max={1080}>
        <PageTitle title="Portföy" subtitle="Kayıtlı m² paylarınız ve Terron fiyatına göre tahmini değerleri. Payın hukuki niteliği ilan belgelerine bağlıdır." />

        {!signedIn && !loading ? (
          <Card>
            Pozisyonlarınızı görmek için{" "}
            <Link href="/login" style={{ color: "var(--t-accent)" }}>
              giriş yapın
            </Link>
            .
          </Card>
        ) : (
          <>
            {/* Özet */}
            <Card padding={22} style={{ marginBottom: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 22, alignItems: "center" }}>
                <div>
                  <Eyebrow>Portföy değeri (Terron fiyatıyla)</Eyebrow>
                  {loading ? (
                    <Skeleton h={38} w={220} style={{ marginTop: 8 }} />
                  ) : (
                    <div className="t-num t-display" style={{ fontSize: 46, fontWeight: 500, letterSpacing: -1.2, marginTop: 6, lineHeight: 1.05 }}>
                      ₺{fmtTRY(totals.value)}
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                    <Delta value={totals.pnlPct} soft />
                    <span className="t-num" style={{ fontSize: 13, color: totals.pnl >= 0 ? "var(--t-up)" : "var(--t-down)", fontWeight: 600 }}>
                      {totals.pnl >= 0 ? "+" : "−"}₺{fmtTRY(Math.abs(totals.pnl))}
                    </span>
                    <span style={{ fontSize: 12.5, color: "var(--t-text-3)" }}>gerçekleşmemiş · ücretler sonrası</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 18 }}>
                    <Stat label="Yatırılan" value={`₺${fmtTRY(totals.invested)}`} />
                    <Stat label="Tahmini net satış değeri" hint="Alıcı bulunursa, %1 satış ücreti sonrası" value={`₺${fmtTRY(totals.net)}`} />
                    <Stat label="Gerçekleşmemiş kâr/zarar" hint="Tahmini net satış değeri − ödenen (alıcı bulunursa)" value={`${totals.pnl >= 0 ? "+" : "−"}₺${fmtTRY(Math.abs(totals.pnl))}`} tone={totals.pnl >= 0 ? "up" : "down"} />
                    <Stat label="Gerçekleşen kâr/zarar" hint="Satılanlar: hesaba geçen − ödenen" value={`${totals.realized >= 0 ? "+" : "−"}₺${fmtTRY(Math.abs(totals.realized))}`} tone={totals.realized >= 0 ? "up" : "down"} />
                    <Stat label="Kullanılabilir bakiye" value={balance == null ? "—" : `₺${fmtTRY(balance)}`} />
                  </div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <Eyebrow style={{ marginBottom: 4 }}>Ödediğiniz ↔ bugünkü değer</Eyebrow>
                  <div style={{ fontSize: 12, color: "var(--t-text-3)", marginBottom: 12 }}>
                    Arsa başına. Fiyat, arsa doldukça (m² satıldıkça) yükselir.
                  </div>
                  {compare.rows.length > 0 ? (
                    <div style={{ display: "grid", gap: 12 }}>
                      {compare.rows.map((r) => {
                        const d = r.paid > 0 ? ((r.value - r.paid) / r.paid) * 100 : 0;
                        return (
                          <div key={r.title} style={{ minWidth: 0 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5 }}>
                              <span style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.title}</span>
                              <span className="t-num" style={{ color: d >= 0 ? "var(--t-up)" : "var(--t-down)", fontWeight: 600, whiteSpace: "nowrap" }}>
                                {d >= 0 ? "+" : "−"}%{Math.abs(d).toFixed(1).replace(".", ",")}
                              </span>
                            </div>
                            <div style={{ position: "relative", height: 8, marginTop: 6, borderRadius: 99, background: "var(--t-surface-2)" }}>
                              <div style={{ position: "absolute", inset: 0, width: `${(r.value / compare.max) * 100}%`, borderRadius: 99, background: "var(--t-accent)" }} />
                              <div
                                title="Ödenen"
                                style={{ position: "absolute", top: -3, bottom: -3, left: `calc(${(r.paid / compare.max) * 100}% - 1px)`, width: 2, borderRadius: 2, background: "var(--t-text)" }}
                              />
                            </div>
                            <div className="t-num" style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--t-text-3)", marginTop: 4 }}>
                              <span>Ödenen ₺{fmtTRY(r.paid)}</span>
                              <span>Bugün ₺{fmtTRY(r.value)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      style={{
                        height: 180,
                        borderRadius: 16,
                        border: "1px dashed var(--t-line-2)",
                        display: "grid",
                        placeItems: "center",
                        color: "var(--t-text-3)",
                        fontSize: 13,
                        textAlign: "center",
                        padding: 20,
                      }}
                    >
                      İlk m²’nizi aldığınızda arsalarınız burada görünür.
                    </div>
                  )}
                </div>
              </div>
            </Card>

            {/* Dağılım */}
            {hasPositions && allocation.length > 0 && (
              <Card padding={18} style={{ marginBottom: 18 }}>
                <Eyebrow style={{ marginBottom: 10 }}>İllere göre dağılım</Eyebrow>
                <div style={{ display: "flex", height: 10, borderRadius: 10, overflow: "hidden", gap: 2 }}>
                  {allocation.map((a) => (
                    <div key={a.city} style={{ width: `${a.pct * 100}%`, background: a.color }} title={a.city} />
                  ))}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", marginTop: 12 }}>
                  {allocation.map((a) => (
                    <span key={a.city} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--t-text-2)" }}>
                      <span style={{ width: 8, height: 8, borderRadius: 3, background: a.color }} />
                      {a.city}
                      <span className="t-num" style={{ color: "var(--t-text)", fontWeight: 600 }}>
                        %{(a.pct * 100).toFixed(0)}
                      </span>
                    </span>
                  ))}
                </div>
              </Card>
            )}

            {/* Sekmeler */}
            <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
              <Pill active={tab === "aktif"} onClick={() => setTab("aktif")}>
                Sahip olduklarım · {unified.length}
              </Pill>
              <Pill active={tab === "satilan"} onClick={() => setTab("satilan")}>
                Satılanlar · {soldRows.length}
              </Pill>
              <div style={{ flex: 1 }} />
              {(unified.length > 0 || soldRows.length > 0) && (
                <Button variant="secondary" style={{ height: 36 }} onClick={() => downloadCsv(unified, soldRows)}>
                  CSV indir
                </Button>
              )}
            </div>

            {loading ? (
              <Card>
                <Skeleton h={18} w="40%" />
                <Skeleton h={14} w="60%" style={{ marginTop: 10 }} />
              </Card>
            ) : tab === "aktif" ? (
              hasPositions ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
                  {unified.map((r) => {
                    const pnlPct = r.totalPaid > 0 && r.currentGross != null ? ((r.currentGross - r.totalPaid) / r.totalPaid) * 100 : 0;
                    return (
                      <Card key={r.key} padding={0} className="t-fade-up t-deed" style={{ overflow: "hidden" }}>
                        <div style={{ position: "relative" }}>
                          <LandThumb lat={r.lat} lng={r.lng} width={640} height={230} zoom={15} radius={0} style={{ border: "none", borderBottom: "1px solid var(--t-line)" }} />
                          <div style={{ position: "absolute", top: 12, right: 12 }}>
                            <Badge tone="accent">{fmtM2(r.m2)}</Badge>
                          </div>
                        </div>

                        <div style={{ padding: 16 }}>
                          <div className="t-display" style={{ fontSize: 21, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {r.title}
                          </div>
                          <div style={{ fontSize: 12, color: "var(--t-text-3)", margin: "2px 0 12px" }}>
                            {[r.district, r.city].filter(Boolean).join(", ")}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 10.5, letterSpacing: 1.6, textTransform: "uppercase", color: "var(--t-text-3)" }}>
                              <TerronMark size={12} muted />
                              Pay belgesi · <span className="t-num">{r.positionId.slice(0, 8).toUpperCase()}</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: "var(--t-text-3)" }}>{formatDate(r.created_at)}</div>
                          </div>

                          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 14, gap: 10 }}>
                            <div>
                              <div style={{ fontSize: 11.5, color: "var(--t-text-3)" }}>Güncel değer</div>
                              <div className="t-num t-display" style={{ fontSize: 28, marginTop: 2, lineHeight: 1.1 }}>
                                ₺{fmtTRY(r.currentGross ?? r.totalPaid)}
                              </div>
                              <div style={{ marginTop: 4 }}>
                                <Delta value={pnlPct} size={12} />
                              </div>
                            </div>
                            <div style={{ width: 120, textAlign: "right" }}>
                              <div style={{ fontSize: 11, color: "var(--t-text-3)", marginBottom: 5 }}>
                                Arsa <span className="t-num">%{(r.fill * 100).toFixed(1).replace(".", ",")}</span> dolu
                              </div>
                              <FillBar ratio={Math.max(r.fill, 0.004)} height={5} />
                            </div>
                          </div>
                          <Divider style={{ margin: "14px 0 8px" }} />
                          <Row label="Ödenen" value={`₺${fmtTRY(r.totalPaid)}`} />
                          <Row label="Tahmini net satış değeri (alıcı bulunursa)" value={r.sellNetTry != null ? `₺${fmtTRY(r.sellNetTry)}` : "—"} />
                          <Button variant="secondary" full style={{ marginTop: 10, height: 42 }} onClick={() => setSellAsk(r)}>
                            Sat
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <EmptyState />
              )
            ) : soldRows.length > 0 ? (
              <Card padding={0} style={{ overflow: "hidden" }}>
                {soldRows.map((s, i) => (
                  <div
                    key={s.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "14px 16px",
                      borderTop: i ? "1px solid var(--t-line)" : "none",
                    }}
                  >
                    <Monogram text={s.city ?? "T"} size={38} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{s.property_title ?? "Arsa"}</div>
                      <div style={{ fontSize: 12, color: "var(--t-text-3)", marginTop: 2 }}>
                        {fmtM2(Number(s.m2))} · {formatDate(s.sold_at)}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="t-num" style={{ fontWeight: 650 }}>
                        ₺{fmtTRY(Number(s.sell_net))}
                      </div>
                      <div className="t-num" style={{ fontSize: 12.5, color: Number(s.sell_net) - Number(s.total_paid) >= 0 ? "var(--t-up)" : "var(--t-down)" }}>
                        {Number(s.sell_net) - Number(s.total_paid) >= 0 ? "+" : "−"}₺{fmtTRY(Math.abs(Number(s.sell_net) - Number(s.total_paid)))}
                      </div>
                    </div>
                  </div>
                ))}
              </Card>
            ) : (
              <Card style={{ textAlign: "center", color: "var(--t-text-2)", padding: 30 }}>Henüz satış yapmadınız.</Card>
            )}
          </>
        )}
      </Page>

      {/* Satış onayı */}
      {sellAsk && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !selling && setSellAsk(null)}
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 40,
            background: "rgba(0,0,0,0.55)",
            backdropFilter: "blur(4px)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <div onClick={(e) => e.stopPropagation()} className="t-fade-up" style={{ width: "100%", maxWidth: 420 }}>
            <Card padding={22}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>Satışı onaylayın</div>
              <div style={{ fontSize: 13, color: "var(--t-text-2)", marginTop: 4 }}>
                {sellAsk.title} · {fmtM2(sellAsk.m2)}
              </div>
              <div style={{ marginTop: 16 }}>
                <Row label="Satış tutarı" value={`₺${fmtTRY(sellAsk.currentGross ?? 0)}`} />
                <Row label="Satış ücreti (%1)" value={`−₺${fmtTRY(sellAsk.sellFeeTry ?? 0)}`} />
                <Divider style={{ margin: "4px 0" }} />
                <Row label="Hesabınıza geçecek" value={`₺${fmtTRY(sellAsk.sellNetTry ?? 0)}`} strong />
                <Row label="Ödediğiniz" value={`₺${fmtTRY(sellAsk.totalPaid)}`} />
                <Row
                  label="Sonuç"
                  value={
                    <span style={{ color: (sellAsk.netVsPaid ?? 0) >= 0 ? "var(--t-up)" : "var(--t-down)" }}>
                      {(sellAsk.netVsPaid ?? 0) >= 0 ? "+" : "−"}₺{fmtTRY(Math.abs(sellAsk.netVsPaid ?? 0))}
                    </span>
                  }
                />
              </div>
              <div style={{ fontSize: 11.5, color: "var(--t-text-3)", marginTop: 10, lineHeight: 1.55 }}>
                Tutar onay anında sunucuda yeniden hesaplanır; ekrandakinden düşük çıkarsa satış yapılmaz.
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                <Button variant="secondary" onClick={() => setSellAsk(null)} disabled={selling} style={{ flex: 1 }}>
                  Vazgeç
                </Button>
                <Button onClick={() => doSell(sellAsk)} disabled={selling} style={{ flex: 1.4 }}>
                  {selling ? "Satılıyor…" : "Sat"}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          onClick={() => setToast(null)}
          style={{
            position: "absolute",
            left: "50%",
            bottom: 20,
            transform: "translateX(-50%)",
            zIndex: 50,
            maxWidth: 440,
            width: "calc(100% - 32px)",
            padding: "12px 16px",
            borderRadius: 14,
            background: "var(--t-surface-3)",
            border: `1px solid ${toast.ok ? "var(--t-up)" : "var(--t-down)"}`,
            color: "var(--t-text)",
            fontSize: 13.5,
            boxShadow: "var(--t-shadow)",
            cursor: "pointer",
          }}
        >
          {toast.text}
        </div>
      )}
    </AppShell>
  );
}

/** Rev.02/25: Excel'de Türkçe açılsın diye ; ayraç + UTF-8 BOM. Kişisel bilgi içermez (yalnızca arsa ve tutarlar). */
function downloadCsv(active: UnifiedRow[], sold: SoldRow[]) {
  const esc = (v: unknown) => {
    const t = v == null ? "" : String(v);
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const num = (v: number | null | undefined) => (v == null ? "" : String(Math.round(Number(v) * 100) / 100).replace(".", ","));
  const lines: string[] = [];
  lines.push(["Durum", "Arsa", "İl", "m²", "Tarih", "Ödenen (₺)", "Bugünkü değer (₺)", "Satılsa ele geçen (₺)", "Hesaba geçen (₺)", "Kâr/zarar (₺)", "Kâr/zarar türü"].join(";"));
  for (const r of active)
    lines.push(
      ["Elde", r.title, r.city, num(r.m2), r.created_at.slice(0, 10), num(r.totalPaid), num(r.currentGross), num(r.sellNetTry), "", num(r.netVsPaid), "Gerçekleşmemiş"].map(esc).join(";")
    );
  for (const s of sold)
    lines.push(
      ["Satıldı", s.property_title ?? "", s.city ?? "", num(s.m2), s.sold_at.slice(0, 10), num(s.total_paid), "", "", num(s.sell_net), num(Number(s.sell_net) - Number(s.total_paid)), "Gerçekleşen"].map(esc).join(";")
    );
  lines.push("");
  lines.push(esc("Değerler Terron fiyat formülüne göredir; bağımsız değerleme veya vergi belgesi değildir."));
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `terron-portfoy-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: "up" | "down"; hint?: string }) {
  return (
    <div title={hint} style={{ borderRadius: 14, background: "var(--t-surface-2)", border: "1px solid var(--t-line)", padding: "10px 12px" }}>
      <div style={{ fontSize: 11.5, color: "var(--t-text-3)" }}>{label}</div>
      <div
        className="t-num"
        style={{ fontSize: 15, fontWeight: 650, marginTop: 3, color: tone === "up" ? "var(--t-up)" : tone === "down" ? "var(--t-down)" : "var(--t-text)" }}
      >
        {value}
      </div>
      {hint ? <div style={{ fontSize: 10.5, color: "var(--t-text-3)", marginTop: 3, lineHeight: 1.35 }}>{hint}</div> : null}
    </div>
  );
}

function EmptyState() {
  const steps = [
    { n: "1", t: "Arsa seçin", d: "Haritada veya Market’te incelenmiş arsalara bakın." },
    { n: "2", t: "Demoda deneyin", d: "Gerçek parayla alım şu an kapalı. Ücretsiz demoda sanal 100.000 ₺ ile alıp satmayı deneyin." },
    { n: "3", t: "Değerini izleyin", d: "Payınızın değeri artabilir veya düşebilir; satış, alıcı bulunmasına bağlıdır." },
  ];
  return (
    <Card padding={24}>
      <div style={{ fontSize: 17, fontWeight: 700 }}>Henüz gerçek payınız yok</div>
      <div style={{ fontSize: 13.5, color: "var(--t-text-2)", marginTop: 4 }}>Üç adımda başlayın:</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginTop: 16 }}>
        {steps.map((s) => (
          <div key={s.n} style={{ borderRadius: 16, border: "1px solid var(--t-line)", padding: 14, background: "var(--t-surface-2)" }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 9,
                background: "var(--t-accent-soft)",
                color: "var(--t-accent)",
                display: "grid",
                placeItems: "center",
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              {s.n}
            </div>
            <div style={{ fontWeight: 650, marginTop: 10 }}>{s.t}</div>
            <div style={{ fontSize: 12.5, color: "var(--t-text-2)", marginTop: 4, lineHeight: 1.5 }}>{s.d}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
        <Link href="/demo" style={{ textDecoration: "none" }}>
          <Button>Ücretsiz demoyu dene</Button>
        </Link>
        <Link href="/market" style={{ textDecoration: "none" }}>
          <Button variant="secondary">Market’i incele</Button>
        </Link>
        <Link href="/dashboard" style={{ textDecoration: "none" }}>
          <Button variant="secondary">Haritada keşfet</Button>
        </Link>
      </div>
    </Card>
  );
}
