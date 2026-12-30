"use client";

/**
 * Rev.02/13–14: Ücretsiz DEMO sayfası — sanal bakiye, sanal paylar, sentetik satış senaryosu, sıfırlama.
 * Gerçek parayla hiçbir bağı yoktur; demo bakiyesi çekilemez ve gerçek hesaba aktarılamaz.
 */
import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getCachedProperties } from "@/lib/propertiesCache";
import { supabase } from "@/lib/supabaseClient";
import { enrich } from "@/lib/ui/marketData";
import type { PropertyRow } from "@/lib/terron/propertyRow";
import {
  DEMO_EVENT,
  demoLedger,
  demoPositions,
  demoReset,
  demoSell,
  demoStart,
  setDemoMode,
  useDemoMode,
  type DemoLedgerRow,
  type DemoPosition,
} from "@/lib/demo";
import { AppShell } from "../components/AppShell";
import { Button, Card, fmtTRY, Page, PageTitle, Skeleton } from "../components/ui/kit";

const KIND_TEXT: Record<DemoLedgerRow["kind"], string> = {
  start: "Demo başlatıldı",
  buy: "Alım",
  sell: "Satış",
  sell_partial: "Kısmi satış",
  sell_no_buyer: "Alıcı bulunamadı",
  reset: "Sıfırlandı",
};

function Money({ v, sign = false }: { v: number; sign?: boolean }) {
  const neg = v < 0;
  const color = sign ? (v > 0 ? "var(--t-up)" : v < 0 ? "var(--t-down)" : "var(--t-text-2)") : undefined;
  return (
    <span className="t-num" style={{ color, fontWeight: 650 }}>
      {sign && v > 0 ? "▲ +" : sign && neg ? "▼ −" : neg ? "−" : ""}₺{fmtTRY(Math.abs(v))}
    </span>
  );
}

export default function DemoPage() {
  const demoOn = useDemoMode();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [start, setStart] = useState(100000);
  const [positions, setPositions] = useState<DemoPosition[]>([]);
  const [ledger, setLedger] = useState<DemoLedgerRow[]>([]);
  const [props, setProps] = useState<Map<string, { p: PropertyRow; price: number }>>(new Map());
  const [propsReady, setPropsReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [sellQty, setSellQty] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    getCachedProperties().then((items) => {
      const m = new Map<string, { p: PropertyRow; price: number }>();
      for (const e of enrich(items)) m.set(String(e.p.id), { p: e.p, price: e.price });
      setProps(m);
      setPropsReady(true);
    });
  }, []);

  const reload = useCallback(async () => {
    const s = await demoStart();
    setBalance(Number(s.balance));
    setStart(Number(s.baslangic));
    setPositions(await demoPositions());
    setLedger(await demoLedger(30));
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!signedIn || !demoOn) return;
    reload().catch((e) => setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }));
    const h = () => void reload();
    window.addEventListener(DEMO_EVENT, h);
    return () => window.removeEventListener(DEMO_EVENT, h);
  }, [signedIn, demoOn, reload]);

  const rows = useMemo(
    () =>
      positions.map((x) => {
        const info = props.get(String(x.property_id));
        const value = info ? info.price * x.m2 : null;
        return { x, info, value, pl: value != null ? value - x.total_paid : null };
      }),
    [positions, props]
  );
  const totalValue = rows.reduce((s, r) => s + (r.value ?? 0), 0);
  const totalCost = rows.reduce((s, r) => s + r.x.total_paid, 0);
  const equity = (balance ?? 0) + totalValue;
  // Rev.03/05: veriler gelmeden toplam hesaplanırsa "−₺100.000" gibi sahte değer görünür; o anda iskelet gösterilir.
  const ready = loaded && balance != null && (positions.length === 0 || propsReady);

  async function sell(pos: DemoPosition) {
    const q = Math.floor(Number(sellQty[pos.id] ?? pos.m2) || 0);
    if (q <= 0) return;
    setBusy(true);
    setMsg(null);
    const r = await demoSell(pos.id, Math.min(q, pos.m2));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    const s = r.result;
    if (s.outcome === "no_buyer") {
      setMsg({ ok: false, text: "Senaryo: bu fiyattan alıcı bulunamadı, satış gerçekleşmedi. Payınız duruyor; daha sonra tekrar deneyebilirsiniz." });
    } else {
      const part = s.outcome === "partial" ? `Kısmi satış: ${s.requested_m2} m² istendi, ${s.filled_m2} m² satıldı. ` : `${s.filled_m2} m² satıldı. `;
      const drift = s.drift != null ? ` Senaryodaki fiyat hareketi: %${(s.drift * 100).toFixed(1).replace(".", ",")}.` : "";
      setMsg({
        ok: true,
        text: `${part}Satış ücreti ₺${fmtTRY(s.fee ?? 0)} düşüldü, hesabınıza ₺${fmtTRY(s.net)} sanal para geçti (${(s.profit ?? 0) >= 0 ? "kâr" : "zarar"}: ₺${fmtTRY(Math.abs(s.profit ?? 0))}).${drift}`,
      });
    }
  }

  async function reset() {
    if (!window.confirm("Demo sıfırlansın mı? Tüm sanal paylarınız silinir ve sanal bakiye başlangıç tutarına döner.")) return;
    setBusy(true);
    try {
      await demoReset();
      setMsg({ ok: true, text: "Demo sıfırlandı." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
    setBusy(false);
  }

  const box: React.CSSProperties = { display: "grid", gap: 4 };
  const lbl: React.CSSProperties = { fontSize: 12, color: "var(--t-text-3)", fontWeight: 600 };

  return (
    <AppShell>
      <Page max={980}>
        <PageTitle
          title="Ücretsiz demo"
          subtitle="Sanal parayla Terron ilanlarını alıp satmayı deneyin; ilanların çoğu SİMÜLASYON (örnek) ilanıdır. Sanal para gerçek para değildir; çekilemez ve gerçek hesaba aktarılamaz."
        />

        {signedIn === false && (
          <Card>
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>Demo için ücretsiz bir hesap gerekir</div>
              <div style={{ color: "var(--t-text-2)", lineHeight: 1.5, fontSize: 14 }}>
                Sanal bakiyeniz ve sanal paylarınız hesabınıza bağlı saklanır, böylece kaldığınız yerden devam edebilirsiniz. Ödeme bilgisi istenmez.
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link href="/login?mod=kayit&sonra=demo" style={{ padding: "10px 18px", borderRadius: 999, background: "var(--t-accent)", color: "var(--t-accent-ink)", fontWeight: 650, textDecoration: "none" }}>
                  Ücretsiz hesap oluştur
                </Link>
                <Link href="/login?sonra=demo" style={{ padding: "10px 18px", borderRadius: 999, border: "1px solid var(--t-line-2)", color: "var(--t-text)", fontWeight: 650, textDecoration: "none" }}>
                  Giriş yap
                </Link>
              </div>
            </div>
          </Card>
        )}

        {signedIn && !demoOn && (
          <Card>
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>Demoyu başlatın</div>
              <ul style={{ margin: 0, paddingLeft: 18, color: "var(--t-text-2)", lineHeight: 1.6, fontSize: 14 }}>
                <li>₺{fmtTRY(start)} sanal bakiye ile başlarsınız.</li>
                <li>İlanları ekrandaki Terron m² fiyatından sanal olarak alırsınız; ilanların çoğu SİMÜLASYON (örnek) ilanıdır. Ücretler: alımda %0,5, satışta %1.</li>
                <li>Satışlar bir senaryoya göre gerçekleşir: fiyat oynayabilir, alıcı bulunamayabilir ya da satış kısmen gerçekleşebilir. Zarar da edebilirsiniz.</li>
                <li>Demo süresince üst çubukta “DEMO • Gerçek para değil” yazar. İstediğiniz an gerçek moda dönebilirsiniz.</li>
              </ul>
              <div>
                <Button onClick={() => setDemoMode(true)}>Demoyu başlat</Button>
              </div>
            </div>
          </Card>
        )}

        {signedIn && demoOn && (
          <div style={{ display: "grid", gap: 16 }}>
            <Card>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14 }}>
                <div style={box}>
                  <span style={lbl}>Sanal nakit</span>
                  {ready ? <span className="t-num t-display" style={{ fontSize: 26 }}>₺{fmtTRY(balance ?? 0)}</span> : <Skeleton h={28} w={130} />}
                </div>
                <div style={box}>
                  <span style={lbl}>Payların tahmini değeri</span>
                  {ready ? <span className="t-num" style={{ fontSize: 20, fontWeight: 650 }}>₺{fmtTRY(totalValue)}</span> : <Skeleton h={22} w={110} />}
                </div>
                <div style={box}>
                  <span style={lbl}>Toplam sanal varlık</span>
                  {ready ? (
                    <span className="t-num" style={{ fontSize: 20, fontWeight: 650 }}>₺{fmtTRY(equity)}</span>
                  ) : (
                    <Skeleton h={22} w={110} />
                  )}
                  <span style={{ fontSize: 11, color: "var(--t-text-3)" }}>nakit + payların tahmini değeri</span>
                </div>
                <div style={box}>
                  <span style={lbl}>Net değişim</span>
                  {ready ? (
                    <span style={{ fontSize: 18 }}>
                      <Money v={equity - start} sign />
                    </span>
                  ) : (
                    <Skeleton h={20} w={90} />
                  )}
                  <span style={{ fontSize: 11, color: "var(--t-text-3)" }}>başlangıç ₺{fmtTRY(start)} ile kıyasla</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                <Link href="/market" style={{ padding: "9px 16px", borderRadius: 999, background: "var(--t-accent)", color: "var(--t-accent-ink)", fontWeight: 650, textDecoration: "none" }}>
                  Market&apos;ten sanal al
                </Link>
                <Button variant="secondary" onClick={reset} disabled={busy}>
                  Demoyu sıfırla
                </Button>
                <Button variant="ghost" onClick={() => setDemoMode(false)}>
                  Gerçek moda dön
                </Button>
              </div>
              <p style={{ margin: "12px 0 0", fontSize: 12, color: "var(--t-text-3)", lineHeight: 1.5 }}>
                Tahmini değer, ilanın bugünkü fiyatıyla hesaplanır; satış ücreti ve satış riski dahil değildir. Satışta gerçekleşecek tutar farklı olabilir.
              </p>
            </Card>

            {msg && (
              <div
                role="status"
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: msg.ok ? "var(--t-up-soft)" : "var(--t-down-soft)",
                  color: msg.ok ? "var(--t-up)" : "var(--t-down)",
                  fontSize: 14,
                  lineHeight: 1.5,
                }}
              >
                {msg.text}
              </div>
            )}

            <Card padding={0}>
              <div style={{ padding: "14px 16px", fontWeight: 700 }}>Sanal paylarınız</div>
              {rows.length === 0 ? (
                <div style={{ padding: "0 16px 18px", color: "var(--t-text-2)", fontSize: 14 }}>
                  Henüz sanal payınız yok. Market&apos;te bir arsa seçip sanal alım yapın.
                </div>
              ) : (
                rows.map(({ x, info, value, pl }) => (
                  <div key={x.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 12, padding: "12px 16px", borderTop: "1px solid var(--t-line)", alignItems: "center" }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 650, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{info?.p.title ?? "İlan"}</div>
                      <div style={{ fontSize: 12.5, color: "var(--t-text-3)", marginTop: 2 }}>
                        {x.m2} m² · ödenen ₺{fmtTRY(x.total_paid)} · tahmini ₺{value == null ? "—" : fmtTRY(value)} ·{" "}
                        {pl == null ? "—" : <Money v={pl} sign />}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input
                        aria-label="Satılacak m²"
                        inputMode="numeric"
                        value={sellQty[x.id] ?? String(x.m2)}
                        onChange={(e) => setSellQty((s) => ({ ...s, [x.id]: e.target.value.replace(/\D/g, "") }))}
                        style={{ width: 64, height: 36, borderRadius: 10, border: "1px solid var(--t-line-2)", background: "var(--t-surface)", color: "var(--t-text)", padding: "0 8px", textAlign: "right" }}
                      />
                      <Button variant="secondary" onClick={() => sell(x)} disabled={busy}>
                        Sat
                      </Button>
                    </div>
                  </div>
                ))
              )}
              {rows.length > 0 && (
                <div style={{ padding: "10px 16px 14px", borderTop: "1px solid var(--t-line)", fontSize: 13, color: "var(--t-text-2)" }}>
                  Toplam maliyet ₺{fmtTRY(totalCost)} · tahmini değer ₺{fmtTRY(totalValue)} · gerçekleşmemiş <Money v={totalValue - totalCost} sign />
                </div>
              )}
            </Card>

            <Card padding={0}>
              <div style={{ padding: "14px 16px", fontWeight: 700 }}>Demo hareketleri</div>
              {ledger.map((l) => (
                <div key={l.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 16px", borderTop: "1px solid var(--t-line)", fontSize: 13.5 }}>
                  <span style={{ minWidth: 0 }}>
                    <b>{KIND_TEXT[l.kind]}</b>
                    {l.m2 ? ` · ${l.m2} m²` : ""}
                    {l.property_id && props.get(String(l.property_id)) ? ` · ${props.get(String(l.property_id))!.p.title}` : ""}
                    <span style={{ display: "block", fontSize: 11.5, color: "var(--t-text-3)" }}>
                      {new Date(l.created_at).toLocaleString("tr-TR")}
                      {l.note ? ` · ${l.note}` : ""}
                    </span>
                  </span>
                  <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {Number(l.delta) !== 0 && l.kind !== "start" ? <Money v={Number(l.delta)} sign /> : null}
                    <span style={{ display: "block", fontSize: 11.5, color: "var(--t-text-3)" }}>bakiye ₺{fmtTRY(Number(l.balance_after))}</span>
                  </span>
                </div>
              ))}
            </Card>
          </div>
        )}
      </Page>
    </AppShell>
  );
}
