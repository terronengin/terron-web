"use client";

/**
 * Rev.02/19–20: Arsa Terminali — tek arsa için tam ekran sayfa.
 * İlkeler: her rakamın türü (ilan / formül / gerçekleşen) ve kaynağı yazılır; işlem yoksa grafik
 * UYDURULMAZ (sahte mum/çizgi yok); hacim yalnızca gerçekleşen kayıtlardan; SİMÜLASYON ilanında işlem verisi yoktur.
 */
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { getCachedProperties } from "@/lib/propertiesCache";
import { supabase } from "@/lib/supabaseClient";
import type { PropertyRow } from "@/lib/terron/propertyRow";
import { availableM2, enrich, priceCurve, soldRatio } from "@/lib/ui/marketData";
import { displayTitle, placeLabel } from "@/lib/ui/placeName";
import { AppShell } from "../../components/AppShell";
import { PropertyDetail } from "../../components/market/PropertyDetail";
import { LandThumb } from "../../components/ui/brand";
import { AreaChart, Badge, Card, fmtTRY } from "../../components/ui/kit";

type Ozet = {
  bulunamadi?: boolean;
  simulasyon?: boolean;
  alim_adet?: number;
  alim_tl?: number;
  son_alim?: string | null;
  satis_adet?: number;
  satis_m2?: number;
  satis_tl?: number;
  son_satis?: string | null;
  gunluk?: { gun: string; tl: number; adet: number }[];
};

type Tab = "genel" | "fiyat" | "islemler" | "belgeler" | "imar" | "al";
const TABS: [Tab, string][] = [
  ["genel", "Genel bakış"],
  ["fiyat", "Fiyat"],
  ["islemler", "İşlemler ve hacim"],
  ["belgeler", "Belgeler"],
  ["imar", "İmar ve gelişim"],
  ["al", "Al / Demo"],
];
const RANGES: [string, number][] = [
  ["1H", 7],
  ["1A", 30],
  ["3A", 90],
  ["6A", 180],
  ["1Y", 365],
  ["Tümü", 100000],
];

const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : "—");
const num = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 0 });

function Fact({ k, v, src, guven, tarih }: { k: string; v: React.ReactNode; src?: string; guven?: "düşük" | "orta" | "yüksek" | "yok"; tarih?: string }) {
  return (
    <div style={{ display: "grid", gap: 2, padding: "10px 0", borderBottom: "1px solid var(--t-line)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <span style={{ color: "var(--t-text-2)", fontSize: 13.5 }}>{k}</span>
        <span className="t-num" style={{ fontWeight: 650, textAlign: "right", fontSize: 14 }}>
          {v}
        </span>
      </div>
      {src || guven ? (
        <span style={{ fontSize: 11, color: "var(--t-text-3)" }}>
          {src ? `Kaynak: ${src}` : ""}
          {guven ? ` · Güven: ${guven}` : ""}
          {tarih ? ` · Tarih: ${tarih}` : ""}
        </span>
      ) : null}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ padding: "28px 16px", textAlign: "center", color: "var(--t-text-2)", fontSize: 14, lineHeight: 1.55, border: "1px dashed var(--t-line-2)", borderRadius: 14 }}>
      {children}
    </div>
  );
}

export default function ArsaTerminali() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = String(params?.id ?? "");
  const [items, setItems] = useState<PropertyRow[] | null>(null);
  const [ozet, setOzet] = useState<Ozet | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("genel");
  const [range, setRange] = useState(365);
  const [wide, setWide] = useState(true);

  useEffect(() => {
    getCachedProperties().then(setItems);
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
    const onR = () => setWide(window.innerWidth >= 900);
    onR();
    window.addEventListener("resize", onR);
    return () => window.removeEventListener("resize", onR);
  }, []);

  useEffect(() => {
    if (!id) return;
    supabase.rpc("terron_ilan_islem_ozeti", { p_property_id: id }).then(({ data, error }) => setOzet(error ? { bulunamadi: true } : (data as Ozet)));
  }, [id]);

  const e = useMemo(() => (items ? enrich(items).find((x) => String(x.p.id) === id) ?? null : null), [items, id]);
  const p = e?.p;

  const back = () => {
    // Haritaya/Market'e aynı konum ve filtrelerle dönmek için tarayıcı geçmişini kullan.
    if (window.history.length > 1) router.back();
    else router.push("/market");
  };

  if (items && !p) {
    return (
      <AppShell>
        <div style={{ padding: 24 }}>
          <Empty>
            Bu arsa bulunamadı ya da yayından kaldırılmış. <Link href="/market" style={{ color: "var(--t-accent)" }}>Market&apos;e dön</Link>
          </Empty>
        </div>
      </AppShell>
    );
  }
  if (!p || !e) {
    return (
      <AppShell>
        <div style={{ padding: 24, color: "var(--t-text-2)" }}>Arsa yükleniyor…</div>
      </AppShell>
    );
  }

  const simulated = p.is_real !== true;
  const verified = !simulated && Boolean(p.is_verified);
  const total = Number(p.total_area_m2 ?? 0);
  const avail = availableM2(p);
  const fill = soldRatio(p);
  const curve = priceCurve(p, 41);
  const gunluk = (ozet?.gunluk ?? []).filter((g) => Date.now() - new Date(g.gun).getTime() <= range * 86400000);
  const hasTrades = !simulated && (ozet?.alim_adet ?? 0) + (ozet?.satis_adet ?? 0) > 0;
  const adaParsel = p.ada_no || p.parcel_no ? `Ada ${p.ada_no || "—"} / Parsel ${p.parcel_no || "—"}` : "Ada/parsel: veri yok";

  const header = (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={back}
          style={{ height: 34, padding: "0 12px", borderRadius: 10, border: "1px solid var(--t-line-2)", background: "var(--t-surface)", color: "var(--t-text)", cursor: "pointer", fontWeight: 600 }}
        >
          ← Geri
        </button>
        <span style={{ fontSize: 12.5, color: "var(--t-text-3)" }}>{placeLabel(p, true).split(" / ").join(" › ")}</span>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {simulated ? (
          <Badge tone="warn">SİMÜLASYON · örnek veri</Badge>
        ) : verified ? (
          <Badge tone="good">✓ Belgeler Terron tarafından incelendi</Badge>
        ) : (
          <Badge>İnceleme bekliyor</Badge>
        )}
        <Badge>{adaParsel}</Badge>
      </div>
      <h1 className="t-display" style={{ margin: 0, fontSize: "clamp(26px, 4vw, 38px)", fontWeight: 500, letterSpacing: -0.6, lineHeight: 1.1 }}>
        {displayTitle(p)}
      </h1>
      <div style={{ display: "flex", gap: 22, flexWrap: "wrap", alignItems: "baseline" }}>
        <div>
          <div className="t-num t-display" style={{ fontSize: 34, fontWeight: 500 }}>
            ₺{fmtTRY(e.price)}
            <span style={{ fontSize: 14, color: "var(--t-text-3)" }}> /m²</span>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--t-text-3)" }}>Terron fiyatı — formülle hesaplanır, gerçekleşen işlem fiyatı değildir</div>
        </div>
        <div style={{ fontSize: 13.5, color: "var(--t-text-2)", lineHeight: 1.6 }}>
          Toplam <b className="t-num">{num(total)} m²</b> · kalan <b className="t-num">{num(avail)} m²</b>
          <br />
          Bölge eğilimi (30 gün, ilan kaydı): <b className="t-num">%{e.change30.toFixed(2).replace(".", ",")}</b>
        </div>
      </div>
    </div>
  );

  const side = (
    <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
      <LandThumb lat={p.latitude} lng={p.longitude} width={520} height={340} zoom={15.6} radius={16} />
      <div style={{ fontSize: 11.5, color: "var(--t-text-3)", lineHeight: 1.5 }}>
        Uydu: © Mapbox © Maxar (dönemsel mozaik). Nokta ilanın kayıtlı konumudur; <b>doğrulanmış parsel sınırı yok</b>.
      </div>
      <Card padding="4px 16px">
        <Fact k="Konum" v={placeLabel(p, true)} src={simulated ? "örnek veri" : "ilan sahibi beyanı"} guven={simulated ? "yok" : "düşük"} tarih={fmtDate(p.updated_at)} />
        <Fact k="Ada / parsel" v={p.ada_no || p.parcel_no ? `${p.ada_no || "—"} / ${p.parcel_no || "—"}` : "henüz yok"} src="ilan sahibi beyanı — TKGM sorgusu yok" guven={p.ada_no || p.parcel_no ? "düşük" : "yok"} />
        <Fact k="Arazi türü" v={p.land_type || "henüz yok"} src={simulated ? "örnek veri" : "ilan sahibi beyanı"} guven={simulated ? "yok" : "düşük"} />
        <Fact k="İmar durumu" v={p.zoning_status || "henüz yok"} src="ilan sahibi beyanı — e-Plan sorgusu yok" guven={simulated ? "yok" : "düşük"} />
        <Fact k="Son güncelleme" v={fmtDate(p.updated_at)} src="Terron kaydı" />
        <div style={{ fontSize: 11, color: "var(--t-text-3)", padding: "10px 0", lineHeight: 1.5 }}>
          Güven: <b>yok</b> = örnek veri · <b>düşük</b> = beyan, doğrulanmadı · <b>orta</b> = belge incelendi · <b>yüksek</b> = resmî kaynakla eşleşti.
          Resmî kaynak verileri (TKGM, e-Plan, değerleme) kullanım izni alınmadan gösterilmez.
        </div>
      </Card>
    </div>
  );

  const body = (
    <div style={{ display: "grid", gap: 14, minWidth: 0 }}>
      <div role="tablist" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
        {TABS.map(([k, t]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            style={{
              whiteSpace: "nowrap",
              padding: "8px 13px",
              borderRadius: 999,
              border: tab === k ? "1px solid var(--t-accent)" : "1px solid var(--t-line-2)",
              background: tab === k ? "var(--t-accent-soft)" : "transparent",
              color: tab === k ? "var(--t-accent)" : "var(--t-text)",
              fontWeight: 650,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "genel" && (
        <Card>
          <div style={{ display: "grid", gap: 4 }}>
            <Fact k="m² fiyatı (Terron formülü)" v={`₺${fmtTRY(e.price)}`} src="ilan fiyatı + doluluk ve bölge eğilimi formülü" />
            <Fact k="Satılmış oranı" v={`%${(fill * 100).toFixed(1).replace(".", ",")}`} src={simulated ? "örnek veri (SİMÜLASYON)" : "ilan kaydı"} />
            <Fact k="Kalan alan" v={`${num(avail)} m²`} />
            <Fact k="En az alım" v={`${num(Math.max(1, Number(p.min_buy_m2 ?? 1)))} m²`} />
            <Fact k="Gerçekleşen işlem" v={simulated ? "yok (SİMÜLASYON)" : ozet ? `${(ozet.alim_adet ?? 0) + (ozet.satis_adet ?? 0)} kayıt` : "…"} src="Terron işlem kayıtları" />
            <Fact k="Risk ve gelişim puanı" v="veri yok" src="belgeli dayanak olmadığı için gösterilmiyor" />
          </div>
          {p.listing_description ? (
            <p style={{ margin: "14px 0 0", color: "var(--t-text-2)", lineHeight: 1.6, fontSize: 14 }}>{p.listing_description}</p>
          ) : null}
        </Card>
      )}

      {tab === "fiyat" && (
        <div style={{ display: "grid", gap: 14 }}>
          <Card>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Fiyat geçmişi (gerçekleşen işlemler)</div>
            <Empty>
              {simulated
                ? "Bu bir SİMÜLASYON ilanıdır; gerçek fiyat geçmişi yoktur."
                : "Bu arsa için kayıtlı bir fiyat geçmişi yok. Gerçekleşen işlem olmadan grafik çizmiyoruz."}
            </Empty>
          </Card>
          <Card>
            <div style={{ fontWeight: 700 }}>Fiyat kuralı: doluluğa göre m² fiyatı</div>
            <div style={{ fontSize: 12.5, color: "var(--t-text-3)", margin: "2px 0 10px", lineHeight: 1.5 }}>
              Bu bir geçmiş değil, Terron&apos;un fiyat formülüdür: arsa doldukça m² fiyatının ne olacağını gösterir. Arsa hiç dolmayabilir.
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--t-text-3)", marginBottom: 4 }}>
              <span>y: m² fiyatı (₺/m²)</span>
              <span>x: arsanın doluluğu (%)</span>
            </div>
            <AreaChart
              values={curve.map((c) => c.price)}
              labels={curve.map((c) => `%${Math.round(c.fill * 100)} dolu`)}
              height={190}
              format={(v) => `₺${fmtTRY(v)}`}
              markerIndex={Math.round(fill * (curve.length - 1))}
              markerLabel="şu an"
              color="var(--t-accent)"
            />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--t-text-3)", marginTop: 4 }}>
              <span>%0</span>
              <span>%50</span>
              <span>%100 dolu</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 10 }}>
              {[
                ["Başlangıç · %0", curve[0]?.price],
                [`Şimdi · %${(fill * 100).toFixed(1).replace(".", ",")}`, e.price],
                ["Son · %100", curve[curve.length - 1]?.price],
              ].map(([l, v]) => (
                <div key={String(l)} style={{ borderRadius: 12, background: "var(--t-surface-2)", border: "1px solid var(--t-line)", padding: "8px 10px" }}>
                  <div style={{ fontSize: 11, color: "var(--t-text-3)" }}>{l}</div>
                  <div className="t-num" style={{ fontWeight: 650, fontSize: 14 }}>₺{fmtTRY(Number(v ?? 0))}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--t-text-3)", marginTop: 10, lineHeight: 1.55 }}>
              <b>Yöntem:</b> ilan m² fiyatı × doluluğa bağlı katsayı (sunucudaki fiyat formülü). Bu bir <b>tahmin kuralıdır</b>; piyasa fiyatı,
              ekspertiz veya değerleme değildir. <b>Güncelleme:</b> {fmtDate(p.updated_at)} (ilan kaydı).
            </div>
          </Card>
        </div>
      )}

      {tab === "islemler" && (
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
            <div style={{ fontWeight: 700 }}>Gerçekleşen işlemler ve hacim</div>
            <div style={{ display: "flex", gap: 4 }}>
              {RANGES.map(([l, d]) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setRange(d)}
                  style={{ padding: "4px 9px", borderRadius: 8, border: "1px solid var(--t-line-2)", background: range === d ? "var(--t-surface-3)" : "transparent", color: "var(--t-text)", fontSize: 12, cursor: "pointer" }}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          {simulated ? (
            <Empty>SİMÜLASYON ilanı: gerçekleşen işlem ve hacim verisi yoktur. Demodaki sanal işlemler de buraya dahil edilmez.</Empty>
          ) : !ozet ? (
            <div style={{ color: "var(--t-text-3)" }}>Yükleniyor…</div>
          ) : !hasTrades ? (
            <Empty>Bu arsada henüz gerçekleşen işlem yok. Bekleyen ve iptal edilen emirler hacme dahil edilmez.</Empty>
          ) : (
            <>
              <Fact k="Alım işlemi" v={`${ozet.alim_adet} adet · ₺${fmtTRY(ozet.alim_tl ?? 0)}`} src="gerçekleşen alımlar (ücret hariç bedel)" />
              <Fact k="Satış işlemi" v={`${ozet.satis_adet} adet · ${num(ozet.satis_m2 ?? 0)} m² · ₺${fmtTRY(ozet.satis_tl ?? 0)}`} src="gerçekleşen satışlar" />
              <Fact k="Son alım" v={fmtDate(ozet.son_alim)} />
              <Fact k="Son satış" v={fmtDate(ozet.son_satis)} />
              <div style={{ marginTop: 12 }}>
                {gunluk.length >= 2 ? (
                  <AreaChart values={gunluk.map((g) => Number(g.tl))} labels={gunluk.map((g) => fmtDate(g.gun))} height={160} format={(v) => `₺${fmtTRY(v)}`} color="var(--t-accent)" />
                ) : (
                  <Empty>Seçilen aralıkta grafik için yeterli işlem yok ({gunluk.length} gün).</Empty>
                )}
              </div>
            </>
          )}
        </Card>
      )}

      {tab === "belgeler" && (
        <Card>
          <Empty>
            {simulated
              ? "SİMÜLASYON ilanında belge yoktur."
              : "Tapu ve diğer belgeler gizlilik nedeniyle herkese açık gösterilmez. Belge inceleme durumu yukarıdaki rozette yazar."}
            <br />
            <Link href="/guven#inceleme" style={{ color: "var(--t-accent)", fontWeight: 650 }}>
              İlan inceleme kriterleri →
            </Link>
          </Empty>
        </Card>
      )}

      {tab === "imar" && (
        <Card>
          <Fact k="İmar durumu" v={p.zoning_status || "veri yok"} src="ilan sahibi beyanı — resmî e-Plan sorgusu yapılmadı" />
          <Fact k="Onaylı plan değişikliği" v="veri yok" />
          <Fact k="Altyapı ve ulaşım" v="veri yok" />
          <Fact k="Uydu ile yapılaşma değişimi" v="veri yok" />
          <p style={{ margin: "12px 0 0", fontSize: 12.5, color: "var(--t-text-3)", lineHeight: 1.5 }}>
            Resmî imar ve plan verileri (belediye, ÇŞİDB e-Plan) için kullanım izni alınınca burada kaynağı ve tarihiyle gösterilecek.
          </p>
        </Card>
      )}

      {tab === "al" && (
        <Card padding={16}>
          <PropertyDetail property={p} regionDemand={0} userId={userId} onBought={() => {}} />
        </Card>
      )}
    </div>
  );

  return (
    <AppShell>
      <div className="t-scroll" style={{ position: "absolute", inset: 0, overflowY: "auto" }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", padding: "18px 16px 60px", display: "grid", gap: 18 }}>
          {header}
          {wide ? (
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 380px", gap: 18, alignItems: "start" }}>
              {body}
              {side}
            </div>
          ) : (
            <>
              {side}
              {body}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
