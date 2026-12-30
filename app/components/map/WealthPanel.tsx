"use client";

/**
 * Harita sağında canlı varlık paneli.
 * - Toplam (büyük, ön planda) = nakit + yatırımın tahmini değeri. Altında nakit / yatırım, en altta kâr-zarar.
 * - Gerçek modda gerçek cüzdan ve pozisyonlar; demo modunda sanal bakiye ve sanal paylar ("SANAL" etiketi).
 * - Değer her 15 sn'de ve her alım/satım olayında yenilenir. Toplam değişince basamaklar odometre gibi kayar:
 *   artışta eski rakam yukarı çıkar, yenisi aşağıdan gelir; azalışta tersi. Artış/azalış kısa bir sesle duyulur.
 * - Ses tarayıcı kuralı gereği ilk dokunuştan sonra çalar; panelden kapatılabilir.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { calculateSellQuoteTRY } from "@/lib/sim/realEstatePrice";
import { getTerronExitPricePerM2, type TerronPropertyPricingInput } from "@/lib/propertySalePrice";
import { ensureAndLoadWallet, WALLET_CHANGED_EVENT } from "@/lib/wallet";
import { DEMO_EVENT, demoPositions, demoStart, useDemoMode } from "@/lib/demo";
import { getCachedProperties } from "@/lib/propertiesCache";
import { enrich } from "@/lib/ui/marketData";

type Snap = { cash: number; invest: number; cost: number; pl: number };
const POLL_MS = 15000;
const SOUND_KEY = "terron_ses";

/* ---------- ses ---------- */
let audioCtx: AudioContext | null = null;
function ctx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  return audioCtx;
}
function chime(up: boolean) {
  const c = ctx();
  if (!c || c.state !== "running") return;
  const now = c.currentTime;
  const notes = up ? [659.25, 987.77] : [523.25, 349.23];
  notes.forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = f;
    const t0 = now + i * 0.09;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + 0.34);
  });
}

/* ---------- odometre ---------- */
const fmt = (n: number) => Math.round(n).toLocaleString("tr-TR");

function RollChar({ ch, dir, delay }: { ch: string; dir: 1 | -1; delay: number }) {
  const [cur, setCur] = useState(ch);
  const [prev, setPrev] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (ch === cur) return;
    setPrev(cur);
    setCur(ch);
    setTick((t) => t + 1);
    const id = window.setTimeout(() => setPrev(null), 650 + delay);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch]);
  const digit = /\d/.test(cur);
  if (!digit && prev == null) return <span>{cur}</span>;
  const outAnim = dir > 0 ? "tw-out-up" : "tw-out-down";
  const inAnim = dir > 0 ? "tw-in-up" : "tw-in-down";
  return (
    <span style={{ position: "relative", display: "inline-block", overflow: "hidden", clipPath: "inset(0)", height: "1.1em", lineHeight: "1.1em", verticalAlign: "top" }}>
      {prev != null && (
        <span key={`o${tick}`} aria-hidden style={{ position: "absolute", inset: 0, display: "block", textAlign: "center", animation: `${outAnim} 520ms cubic-bezier(.2,.8,.2,1) ${delay}ms both` }}>
          {prev}
        </span>
      )}
      <span key={`i${tick}`} style={{ display: "block", animation: prev != null ? `${inAnim} 520ms cubic-bezier(.2,.8,.2,1) ${delay}ms both` : undefined }}>
        {cur}
      </span>
    </span>
  );
}

function Odometer({ value, prefix = "₺" }: { value: number; prefix?: string }) {
  const s = fmt(value);
  const prevRef = useRef(value);
  const dir: 1 | -1 = value >= prevRef.current ? 1 : -1;
  useEffect(() => {
    prevRef.current = value;
  }, [value]);
  const chars = s.split("");
  return (
    <span className="t-num" aria-label={`${prefix}${s}`} style={{ display: "inline-flex", alignItems: "flex-start", whiteSpace: "nowrap", lineHeight: "1.1em" }}>
      <span aria-hidden>{prefix}</span>
      <span aria-hidden style={{ display: "inline-flex" }}>
        {chars.map((c, i) => {
          const posFromRight = chars.length - i; // konum sağdan sabit kalsın: basamak sayısı değişince rakamlar kaymasın
          return <RollChar key={posFromRight} ch={c} dir={dir} delay={(chars.length - 1 - i) * 28} />;
        })}
      </span>
    </span>
  );
}

/* ---------- veri ---------- */
async function loadReal(uid: string): Promise<Snap | null> {
  const [bal, pos] = await Promise.all([
    ensureAndLoadWallet(),
    supabase.from("positions").select("property_id,m2,total_paid").eq("user_id", uid),
  ]);
  if (bal == null) return null;
  const rows = (pos.data ?? []) as { property_id: string; m2: number | null; total_paid: number | null }[];
  let invest = 0;
  let cost = 0;
  let net = 0;
  if (rows.length) {
    const ids = [...new Set(rows.map((r) => r.property_id))];
    const { data } = await supabase
      .from("properties")
      .select("id,price_per_m2,total_area_m2,available_m2,sold_m2,development_score,last_30d_change,quality_score,risk_score,rental_yield_annual,min_buy_m2,total_shares")
      .in("id", ids);
    const by = new Map(((data ?? []) as TerronPropertyPricingInput[]).map((p) => [p.id, p]));
    for (const r of rows) {
      const m2 = Number(r.m2 ?? 0);
      const paid = Number(r.total_paid ?? 0);
      cost += paid;
      const p = by.get(r.property_id);
      const px = p ? getTerronExitPricePerM2(p, m2, uid) : 0;
      if (px > 0 && m2 > 0) {
        const q = calculateSellQuoteTRY(px, m2);
        invest += q.grossSaleValue;
        net += q.netProceeds;
      } else {
        invest += paid;
        net += paid;
      }
    }
  }
  return { cash: Number(bal), invest, cost, pl: net - cost };
}

async function loadDemo(): Promise<Snap> {
  const [s, pos, items] = await Promise.all([demoStart(), demoPositions(), getCachedProperties()]);
  const price = new Map(enrich(items).map((e) => [String(e.p.id), e.price]));
  let invest = 0;
  let cost = 0;
  for (const x of pos) {
    cost += x.total_paid;
    invest += (price.get(String(x.property_id)) ?? x.entry_price_m2) * x.m2;
  }
  return { cash: Number(s.balance), invest, cost, pl: invest - cost };
}

/* ---------- panel ---------- */
export function WealthPanel({ userId }: { userId: string | null }) {
  const demo = useDemoMode();
  const [snap, setSnap] = useState<Snap | null>(null);
  const [sound, setSound] = useState(true);
  const [narrow, setNarrow] = useState(false);
  const [flash, setFlash] = useState<0 | 1 | -1>(0);
  const lastTotal = useRef<number | null>(null);
  const soundRef = useRef(true);
  const reqRef = useRef(0);

  useEffect(() => {
    const v = localStorage.getItem(SOUND_KEY);
    const on = v !== "0";
    setSound(on);
    soundRef.current = on;
    const unlock = () => void ctx()?.resume();
    window.addEventListener("pointerdown", unlock, { once: true });
    const onR = () => setNarrow(window.innerWidth < 640);
    onR();
    window.addEventListener("resize", onR);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("resize", onR);
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const req = ++reqRef.current;
    try {
      const s = demo ? await loadDemo() : await loadReal(userId);
      // Mod değiştiyse (gerçek ↔ demo) geç gelen eski sonuç yenisinin üstüne yazmasın.
      if (!s || req !== reqRef.current) return;
      const total = s.cash + s.invest;
      const prev = lastTotal.current;
      if (prev != null && Math.abs(total - prev) >= 1) {
        const up = total > prev;
        setFlash(up ? 1 : -1);
        window.setTimeout(() => setFlash(0), 900);
        if (soundRef.current) chime(up);
      }
      lastTotal.current = total;
      setSnap(s);
    } catch {
      /* ağ hatası: bir sonraki turda tekrar dener */
    }
  }, [userId, demo]);

  useEffect(() => {
    lastTotal.current = null; // mod değişince ilk yüklemede ses çalmasın
    setSnap(null);
    void refresh();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const h = () => void refresh();
    window.addEventListener(WALLET_CHANGED_EVENT, h);
    window.addEventListener(DEMO_EVENT, h);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(WALLET_CHANGED_EVENT, h);
      window.removeEventListener(DEMO_EVENT, h);
    };
  }, [refresh]);

  if (!userId) return null;

  const total = snap ? snap.cash + snap.invest : 0;
  const plPct = snap && snap.cost > 0 ? (snap.pl / snap.cost) * 100 : 0;
  const up = (snap?.pl ?? 0) >= 0;
  const toggleSound = () => {
    const n = !sound;
    setSound(n);
    soundRef.current = n;
    localStorage.setItem(SOUND_KEY, n ? "1" : "0");
    if (n) {
      void ctx()?.resume().then(() => chime(true));
    }
  };

  const glow = flash === 1 ? "0 0 0 1px var(--t-up), 0 10px 32px rgba(40,160,90,0.18)" : flash === -1 ? "0 0 0 1px var(--t-down), 0 10px 32px rgba(200,60,60,0.18)" : "0 10px 30px rgba(0,0,0,0.18)";

  return (
    <div
      role="region"
      aria-label="Varlık özeti"
      style={{
        position: "absolute",
        right: narrow ? 10 : 12,
        top: narrow ? 100 : 106,
        width: narrow ? 196 : 268,
        pointerEvents: "auto",
        zIndex: 4,
        padding: narrow ? "12px 13px" : "16px 18px",
        borderRadius: 18,
        background: "color-mix(in srgb, var(--t-surface) 86%, transparent)",
        backdropFilter: "blur(14px) saturate(1.2)",
        WebkitBackdropFilter: "blur(14px) saturate(1.2)",
        border: "1px solid var(--t-line-2)",
        boxShadow: glow,
        color: "var(--t-text)",
        transition: "box-shadow 0.5s ease",
      }}
    >
      <style>{`
        @keyframes tw-out-up { from { transform: translateY(0); opacity: 1 } to { transform: translateY(-100%); opacity: 0 } }
        @keyframes tw-in-up { from { transform: translateY(100%); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
        @keyframes tw-out-down { from { transform: translateY(0); opacity: 1 } to { transform: translateY(100%); opacity: 0 } }
        @keyframes tw-in-down { from { transform: translateY(-100%); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
        @media (prefers-reduced-motion: reduce) { [aria-label="Varlık özeti"] * { animation: none !important } }
      `}</style>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 10.5, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--t-text-3)", fontWeight: 650, flex: 1 }}>
          Toplam varlık
        </span>
        {demo && (
          <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: "0.08em", padding: "2px 6px", borderRadius: 6, background: "var(--t-down)", color: "#fff" }}>SANAL</span>
        )}
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={sound}
          aria-label={sound ? "Sesi kapat" : "Sesi aç"}
          title={sound ? "Sesi kapat" : "Sesi aç"}
          style={{ width: 30, height: 30, margin: "-6px -6px -6px 0", borderRadius: 9, border: "none", background: "transparent", color: sound ? "var(--t-accent)" : "var(--t-text-3)", cursor: "pointer", display: "grid", placeItems: "center" }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
            {sound ? (
              <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            ) : (
              <path d="m16 9 5 6m0-6-5 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>

      <div
        className="t-display"
        style={{
          fontSize: narrow ? 27 : 38,
          fontWeight: 500,
          letterSpacing: -0.8,
          marginTop: 4,
          minHeight: narrow ? 30 : 42,
          color: flash === 1 ? "var(--t-up)" : flash === -1 ? "var(--t-down)" : "var(--t-text)",
          transition: "color 0.6s ease",
        }}
      >
        {snap ? <Odometer value={total} /> : <span style={{ opacity: 0.35 }}>₺ —</span>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
        {[
          ["Nakit", snap?.cash],
          ["Yatırımda", snap?.invest],
        ].map(([l, v]) => (
          <div key={String(l)} style={{ borderRadius: 12, background: "var(--t-surface-2)", border: "1px solid var(--t-line)", padding: "8px 10px", minWidth: 0 }}>
            <div style={{ fontSize: 11, color: "var(--t-text-3)" }}>{l}</div>
            <div className="t-num" style={{ fontSize: narrow ? 13 : 15, fontWeight: 650, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {snap ? `₺${fmt(Number(v ?? 0))}` : "—"}
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--t-line)", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontSize: 11.5, color: "var(--t-text-3)" }}>Yatırım kâr / zarar</span>
        <span className="t-num" style={{ fontWeight: 700, fontSize: narrow ? 13 : 14.5, color: !snap || snap.cost === 0 ? "var(--t-text-2)" : up ? "var(--t-up)" : "var(--t-down)", whiteSpace: "nowrap" }}>
          {!snap ? "—" : snap.cost === 0 ? "₺0" : `${up ? "▲ +" : "▼ −"}₺${fmt(Math.abs(snap.pl))}`}
          {snap && snap.cost > 0 ? (
            <span style={{ fontWeight: 600, fontSize: 11.5, marginLeft: 5 }}>
              %{Math.abs(plPct).toFixed(1).replace(".", ",")}
            </span>
          ) : null}
        </span>
      </div>
      <div style={{ fontSize: 10, color: "var(--t-text-3)", marginTop: 6, lineHeight: 1.4 }}>
        Yatırım değeri Terron fiyatına göre tahminidir; satış alıcı bulunmasına bağlıdır.
        {demo ? " Sanal para — gerçek değildir." : ""}
      </div>
    </div>
  );
}
