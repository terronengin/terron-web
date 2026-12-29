"use client";

/**
 * Rev.02/05 + 12 + 26: herkese açık giriş sayfası.
 * Tek başlık, Dünya görseli, ayrı çağrılar (keşfet / ücretsiz dene / giriş / hesap),
 * üye olmadan bütçe hesabı ve altta açık ücret, işleyiş, mülkiyet ve satış koşulları.
 */
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { getCachedProperties } from "@/lib/propertiesCache";
import { BUY_FEE_RATE, SELL_FEE_RATE } from "@/lib/sim/realEstatePrice";
import { ThemeToggle } from "@/lib/ui/theme";
import { supabase } from "@/lib/supabaseClient";
import { SunlitGlobe } from "./components/landing/SunlitGlobe";
import { TerronLogo } from "./components/ui/brand";

const fmt = (n: number, d = 0) =>
  Number.isFinite(n) ? n.toLocaleString("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—";
const pct = (r: number) => "%" + (r * 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

function CtaLink({
  href,
  children,
  kind = "primary",
}: {
  href: string;
  children: React.ReactNode;
  kind?: "primary" | "secondary" | "ghost";
}) {
  const base: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    height: 46,
    padding: "0 20px",
    borderRadius: 999,
    fontSize: 15,
    fontWeight: 650,
    textDecoration: "none",
    whiteSpace: "nowrap",
  };
  const look: Record<string, React.CSSProperties> = {
    primary: { background: "var(--t-accent)", color: "var(--t-accent-ink)" },
    secondary: { background: "var(--t-surface)", color: "var(--t-text)", border: "1px solid var(--t-line-2)" },
    ghost: { color: "var(--t-text)", height: 38, padding: "0 12px", fontSize: 14 },
  };
  return (
    <Link href={href} style={{ ...base, ...look[kind] }}>
      {children}
    </Link>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} style={{ padding: "44px 0", borderTop: "1px solid var(--t-line)" }}>
      <h2 className="t-display" style={{ margin: "0 0 18px", fontSize: 28, fontWeight: 500, letterSpacing: -0.4 }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function BudgetCalculator({ samplePrice, sampleCount }: { samplePrice: number | null; sampleCount: number }) {
  const [price, setPrice] = useState<number>(0);
  const [budget, setBudget] = useState<number>(100000);
  const [m2, setM2] = useState<number>(0);
  const [last, setLast] = useState<"tl" | "m2">("tl");

  useEffect(() => {
    if (samplePrice && !price) setPrice(Math.round(samplePrice));
  }, [samplePrice, price]);

  const calc = useMemo(() => {
    const p = price > 0 ? price : 0;
    if (!p) return null;
    const m = last === "tl" ? Math.floor(budget / (p * (1 + BUY_FEE_RATE))) : Math.max(0, Math.floor(m2));
    const gross = m * p;
    const fee = Math.round(gross * BUY_FEE_RATE);
    const total = gross + fee;
    return { m, gross, fee, total, left: last === "tl" ? Math.max(0, budget - total) : null };
  }, [price, budget, m2, last]);

  const inp: React.CSSProperties = {
    width: "100%",
    height: 46,
    borderRadius: 12,
    border: "1px solid var(--t-line-2)",
    background: "var(--t-surface)",
    color: "var(--t-text)",
    padding: "0 14px",
    fontSize: 16,
    fontVariantNumeric: "tabular-nums",
  };
  const lbl: React.CSSProperties = { display: "grid", gap: 6, fontSize: 12.5, color: "var(--t-text-2)", fontWeight: 600 };
  const row = (k: string, v: string, strong = false) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--t-line)" }}>
      <span style={{ color: "var(--t-text-2)", fontSize: 14 }}>{k}</span>
      <span className="t-num" style={{ fontWeight: strong ? 750 : 600, fontSize: strong ? 16 : 14 }}>
        {v}
      </span>
    </div>
  );

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
        gap: 20,
        background: "var(--t-surface)",
        border: "1px solid var(--t-line)",
        borderRadius: 20,
        padding: 20,
        boxShadow: "var(--t-shadow)",
      }}
    >
      <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
        <label style={lbl}>
          Bütçeniz (₺)
          <input
            style={inp}
            inputMode="numeric"
            value={last === "tl" ? (budget ? fmt(budget) : "") : calc ? fmt(calc.total) : ""}
            onChange={(e) => {
              setLast("tl");
              setBudget(Number(e.target.value.replace(/\D/g, "")) || 0);
            }}
          />
        </label>
        <div style={{ textAlign: "center", fontSize: 13, color: "var(--t-text-3)" }}>⇅ ya da</div>
        <label style={lbl}>
          Almak istediğiniz alan (m²)
          <input
            style={inp}
            inputMode="numeric"
            value={last === "m2" ? (m2 ? fmt(m2) : "") : calc ? fmt(calc.m) : ""}
            onChange={(e) => {
              setLast("m2");
              setM2(Number(e.target.value.replace(/\D/g, "")) || 0);
            }}
          />
        </label>
        <label style={lbl}>
          m² birim fiyatı (₺)
          <input
            style={inp}
            inputMode="numeric"
            value={price ? fmt(price) : ""}
            onChange={(e) => setPrice(Number(e.target.value.replace(/\D/g, "")) || 0)}
          />
          <span style={{ fontWeight: 500, color: "var(--t-text-3)", fontSize: 11.5, lineHeight: 1.4 }}>
            <b style={{ color: "var(--t-down)" }}>ÖRNEK FİYAT</b>
            {samplePrice
              ? ` — ${fmt(sampleCount)} ilanın ortalaması; bu ilanlar şu an simülasyon verisidir. Kendi fiyatınızı yazabilirsiniz.`
              : " — kendi fiyatınızı yazın."}
          </span>
        </label>
      </div>
      <div style={{ alignContent: "start", display: "grid" }}>
        {row("Alınabilecek alan", calc ? `${fmt(calc.m)} m²` : "—", true)}
        {row("Arsa bedeli", calc ? `₺${fmt(calc.gross)}` : "—")}
        {row(`Alım ücreti (${pct(BUY_FEE_RATE)}, örnek ücret)`, calc ? `₺${fmt(calc.fee)}` : "—")}
        {row("Vergi ve diğer bedeller", "Bu hesaba dahil değil")}
        {row("Toplam ödenecek", calc ? `₺${fmt(calc.total)}` : "—", true)}
        {calc?.left != null ? row("Bütçenizden kalan", `₺${fmt(calc.left)}`) : null}
        <p style={{ margin: "12px 0 0", fontSize: 12, color: "var(--t-text-3)", lineHeight: 1.5 }}>
          Bu bir örnek hesaptır, alım teklifi değildir. Gerçek fiyat, en az alım miktarı ve satın alınan hakkın niteliği her
          ilanın kendi sayfasında, ödemeden önce gösterilir.
        </p>
      </div>
    </div>
  );
}

export default function Home() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [sample, setSample] = useState<{ price: number | null; count: number }>({ price: null, count: 0 });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    getCachedProperties()
      .then((items) => {
        const prices = items.map((p) => Number(p.price_per_m2)).filter((n) => Number.isFinite(n) && n > 0);
        if (prices.length) setSample({ price: prices.reduce((a, b) => a + b, 0) / prices.length, count: prices.length });
      })
      .catch(() => {});
  }, []);

  const wrap: React.CSSProperties = { maxWidth: 1120, margin: "0 auto", padding: "0 20px" };

  return (
    <div style={{ minHeight: "100dvh", background: "var(--t-bg)", backgroundImage: "var(--t-glow)", color: "var(--t-text)" }}>
      {/* Üst çubuk */}
      <header style={{ ...wrap, display: "flex", alignItems: "center", gap: 8, paddingTop: 16, paddingBottom: 16 }}>
        <TerronLogo size={20} wordSize={20} />
        <div style={{ flex: 1 }} />
        <ThemeToggle size={34} />
        {signedIn ? (
          <CtaLink href="/dashboard" kind="secondary">
            Uygulamaya git
          </CtaLink>
        ) : (
          <>
            <CtaLink href="/login" kind="ghost">
              Giriş yap
            </CtaLink>
            <CtaLink href="/login?mod=kayit" kind="secondary">
              Hesap oluştur
            </CtaLink>
          </>
        )}
      </header>

      <main style={wrap}>
        {/* Karşılama */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            alignItems: "center",
            gap: 32,
            padding: "28px 0 48px",
          }}
        >
          <div style={{ display: "grid", gap: 18 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: 1.2, color: "var(--t-accent)", textTransform: "uppercase" }}>
              Türkiye arsaları · m² bazında
            </span>
            <h1 className="t-display" style={{ margin: 0, fontSize: "clamp(40px, 6vw, 64px)", fontWeight: 500, letterSpacing: -1.2, lineHeight: 1.02 }}>
              Arsayı keşfet.
              <br />
              <em style={{ color: "var(--t-accent)" }}>Değerini anla.</em>
            </h1>
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, color: "var(--t-text-2)", maxWidth: 520 }}>
              Haritada Türkiye&apos;nin dört bir yanındaki arsaları inceleyin; konumunu, fiyatını ve kalan alanını görün. Üye olmadan
              gezebilir, bütçenizle kaç m² alabileceğinizi hesaplayabilirsiniz.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <CtaLink href="/dashboard">Arsaları keşfet</CtaLink>
              <CtaLink href="/demo" kind="secondary">
                Ücretsiz dene
              </CtaLink>
            </div>
            <p style={{ margin: 0, fontSize: 12.5, color: "var(--t-text-3)", lineHeight: 1.5 }}>
              Şu an listelenen ilanların büyük bölümü <b>SİMÜLASYON</b> (örnek) verisidir ve her yerde böyle etiketlenir.
            </p>
          </div>
          <SunlitGlobe size={460} />
        </section>

        <Section id="hesapla" title="Bütçenizle ne kadar alırsınız?">
          <BudgetCalculator samplePrice={sample.price} sampleCount={sample.count} />
        </Section>

        <Section title="Nasıl çalışır?">
          <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 14 }}>
            {[
              ["Keşfedin", "Haritada il, ilçe ve mahalle düzeyinde arsaları gezin. Her ilanda konum, alan ve fiyat görünür."],
              ["Hesaplayın", "Bütçenizi ya da istediğiniz m²'yi yazın; ücret ve toplam, ödemeden önce ayrı ayrı gösterilir."],
              ["Hesap açıp alın", "Satın almak için hesap gerekir. Ücretler ve satın alınan hakkın niteliği işlemden önce gösterilir."],
              ["Satmak isterseniz", "Payınızı satışa çıkarırsınız. Satış, alıcı bulunmasına bağlıdır; anında satış garantisi yoktur."],
            ].map(([t, d], i) => (
              <li key={t} style={{ background: "var(--t-surface)", border: "1px solid var(--t-line)", borderRadius: 16, padding: 16 }}>
                <div className="t-num" style={{ fontSize: 13, color: "var(--t-accent)", fontWeight: 700 }}>
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div style={{ fontWeight: 700, margin: "6px 0 4px" }}>{t}</div>
                <div style={{ fontSize: 14, color: "var(--t-text-2)", lineHeight: 1.5 }}>{d}</div>
              </li>
            ))}
          </ol>
        </Section>

        <Section title="Ücretler">
          <div style={{ background: "var(--t-surface)", border: "1px solid var(--t-line)", borderRadius: 16, overflow: "hidden" }}>
            {[
              ["Alım ücreti", `${pct(BUY_FEE_RATE)} — arsa bedeline eklenir`],
              ["Satış ücreti", `${pct(SELL_FEE_RATE)} — satış gerçekleşince satış bedelinden düşülür`],
              ["Üyelik ve keşif", "Ücretsiz"],
              ["Vergi, tapu ve diğer bedeller", "Varsa işlemden önce ayrıca gösterilir"],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "13px 16px", borderBottom: "1px solid var(--t-line)", flexWrap: "wrap" }}>
                <span style={{ fontWeight: 650 }}>{k}</span>
                <span style={{ color: "var(--t-text-2)" }}>{v}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section id="kosullar" title="Mülkiyet ve satış koşulları">
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 10, color: "var(--t-text-2)", lineHeight: 1.55, fontSize: 15 }}>
            <li>m² fiyatı artabilir ya da düşebilir. Terron herhangi bir getiri garanti etmez.</li>
            <li>Satış, alıcı bulunmasına bağlıdır; payınız her zaman ve hemen nakde çevrilemeyebilir.</li>
            <li>Satın alınan hakkın niteliği (tapu tescili, devir ve iptal koşulları) her ilanda ödemeden önce açıkça gösterilir.</li>
            <li>“SİMÜLASYON” etiketli ilanlar örnek veridir; gerçek arsa, gerçek fiyat ya da gerçek işlem değildir.</li>
            <li>Arsa sahiplerinin kişisel bilgileri herkese açık gösterilmez.</li>
          </ul>
          <p style={{ margin: "16px 0 0", fontSize: 14 }}>
            <Link href="/guven" style={{ color: "var(--t-accent)", fontWeight: 650 }}>
              Ücretler, riskler, veri kaynakları ve ilan inceleme kriterleri: Güven merkezi →
            </Link>
          </p>
        </Section>
      </main>

      <footer style={{ ...wrap, padding: "28px 20px 40px", borderTop: "1px solid var(--t-line)", fontSize: 12.5, color: "var(--t-text-3)", display: "flex", gap: 16, flexWrap: "wrap" }}>
        <span>© {new Date().getFullYear()} Terron</span>
        <Link href="/login" style={{ color: "inherit" }}>
          Giriş yap
        </Link>
        <Link href="/login?mod=kayit" style={{ color: "inherit" }}>
          Hesap oluştur
        </Link>
        <Link href="/guven" style={{ color: "inherit" }}>
          Güven merkezi
        </Link>
      </footer>
    </div>
  );
}
