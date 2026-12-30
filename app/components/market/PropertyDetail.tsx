"use client";

import { displayTitle, placeLabel } from "@/lib/ui/placeName";
import React, { useEffect, useMemo, useState } from "react";
import type { PropertyRow } from "@/lib/terron/propertyRow";
import { executePropertyBuy, getActiveBuyQuote } from "@/lib/buyFlow";
import { invalidatePropertiesCache } from "@/lib/propertiesCache";
import { ensureAndLoadWallet, WALLET_CHANGED_EVENT } from "@/lib/wallet";
import { DEMO_EVENT, demoBuy, demoStart, useDemoMode } from "@/lib/demo";
import { availableM2, priceAtFill, priceBreakdown, priceCurve, soldRatio } from "@/lib/ui/marketData";
import { LandThumb, M2Tiles } from "../ui/brand";
import { AreaChart, Badge, Button, Delta, Divider, Eyebrow, FillBar, fmtM2, fmtTRY, ParcelGrid, Pill, Row } from "../ui/kit";

function CurveStat({ label, value, delta }: { label: string; value: string; delta?: number }) {
  return (
    <div style={{ borderRadius: 12, background: "var(--t-surface)", border: "1px solid var(--t-line)", padding: "8px 10px", minWidth: 0 }}>
      <div style={{ fontSize: 11, color: "var(--t-text-3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
      <div className="t-num" style={{ fontSize: 14, fontWeight: 650, marginTop: 2 }}>
        {value}
      </div>
      {delta != null ? (
        <div className="t-num" style={{ fontSize: 11.5, color: delta >= 0 ? "var(--t-up)" : "var(--t-down)", marginTop: 1 }}>
          {delta >= 0 ? "+" : "−"}%{Math.abs(delta).toFixed(1).replace(".", ",")}
        </div>
      ) : null}
    </div>
  );
}

export function PropertyDetail({
  property,
  regionDemand,
  userId,
  onBought,
  onClose,
}: {
  property: PropertyRow;
  regionDemand: number;
  userId: string | null;
  onBought: (propertyId: string, m2: number) => void;
  onClose?: () => void;
}) {
  const p = property;
  const [m2Str, setM2Str] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const demoOn = useDemoMode();

  const minBuy = Math.max(1, Number(p.min_buy_m2 ?? 1));
  const avail = availableM2(p);
  const maxBuy = Math.min(avail, Number(p.max_buy_m2 ?? avail) || avail);

  useEffect(() => {
    setM2Str(String(Math.min(Math.max(minBuy, 10), Math.max(minBuy, maxBuy))));
    setMsg(null);
    setShowWhy(false);
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    // Demo modunda sanal bakiye (sunucuda ayrı tablo), değilse gerçek cüzdan.
    const load = () =>
      demoOn && userId
        ? demoStart()
            .then((d) => alive && setBalance(Number(d.balance)))
            .catch(() => alive && setBalance(null))
        : ensureAndLoadWallet().then((v) => alive && setBalance(v));
    load();
    window.addEventListener(WALLET_CHANGED_EVENT, load);
    window.addEventListener(DEMO_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(WALLET_CHANGED_EVENT, load);
      window.removeEventListener(DEMO_EVENT, load);
    };
  }, [demoOn, userId]);

  const bd = useMemo(() => priceBreakdown(p), [p]);
  const fill = soldRatio(p);
  const curve = useMemo(() => priceCurve(p, 41), [p]);
  const curveValues = curve.map((c) => c.price);
  const curveLabels = curve.map((c) => `%${Math.round(c.fill * 100)} dolu`);
  const nowIdx = Math.round(fill * (curve.length - 1));
  const at50 = priceAtFill(p, Math.max(0.5, fill));
  const atFull = priceAtFill(p, 1);
  const trend30 = Number(p.last_30d_change ?? 0);

  // İlk açılışta varsayılan miktar bakiyeyi aşıyorsa, bakiyenin yettiği en yüksek miktara indir
  // (kullanıcı ilk anda kırmızı "yetersiz bakiye" uyarısıyla karşılaşmasın). Her arsa için bir kez.
  const fittedFor = React.useRef<string | null>(null);
  useEffect(() => {
    if (balance == null || fittedFor.current === p.id) return;
    fittedFor.current = p.id;
    const px = bd.price * 1.006;
    const cur = Number(m2Str) || 0;
    if (px > 0 && cur * px > balance) {
      const afford = Math.floor(balance / px);
      if (afford >= minBuy) setM2Str(String(Math.min(afford, maxBuy)));
    }
  }, [balance, p.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const m2 = Math.max(0, Math.floor(Number(m2Str.replace(",", ".")) || 0));
  const { quote } = getActiveBuyQuote({ property: p, m2, budgetGross: 0, userId: userId ?? "global" });
  const tooSmall = m2 > 0 && m2 < minBuy;
  const tooBig = m2 > maxBuy;
  const noFunds = balance != null && quote.totalCost > balance;
  const canBuy = m2 > 0 && !tooSmall && !tooBig && !noFunds && !busy && quote.totalCost > 0;
  // Rev.02/03-22: örnek (sistem üretimi) ilan açıkça SİMÜLASYON; "incelendi" yalnızca gerçek ilanda.
  const simulated = p.is_real !== true;
  const verified = !simulated && (Boolean(p.is_verified) || p.listing_status === "approved");

  async function buy() {
    setBusy(true);
    setMsg(null);
    if (demoOn) {
      const d = await demoBuy(String(p.id), m2);
      setBusy(false);
      if (d.ok) setMsg({ ok: true, text: `DEMO: ${fmtM2(d.m2)} sanal olarak alındı. Sanal ödeme ₺${fmtTRY(d.total_paid)} (ücret ₺${fmtTRY(d.fee)}). Gerçek para kullanılmadı.` });
      else setMsg({ ok: false, text: d.error });
      return;
    }
    const r = await executePropertyBuy({ property: p, m2, budgetGross: 0, userId: userId ?? "global" });
    setBusy(false);
    if (r.ok) {
      setMsg({ ok: true, text: `${fmtM2(r.m2)} portföyünüze eklendi. Ödenen: ₺${fmtTRY(r.totalPaid)}` });
      invalidatePropertiesCache();
      onBought(p.id, r.m2);
    } else {
      setMsg({ ok: false, text: r.error });
    }
  }

  const quick = [minBuy, 10, 50, 100, 250].filter((v, i, a) => v >= minBuy && v <= maxBuy && a.indexOf(v) === i).slice(0, 4);

  return (
    <div className="t-fade-up" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16, minWidth: 0 }}>
      {/* Konum: arsanın gerçek yeri */}
      <LandThumb lat={p.latitude} lng={p.longitude} width={640} height={250} zoom={15.2} radius={18} />

      {/* Başlık */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {simulated ? (
              <span title="Bu ilan örnek veridir; gerçek bir arsa veya gerçek fiyat değildir.">
                <Badge tone="warn">SİMÜLASYON · örnek veri</Badge>
              </span>
            ) : verified ? (
              <span title="Terron ekibi ilan bilgilerini ve yüklenen belgeleri kontrol etti. Bu bir bağımsız ekspertiz veya resmî onay değildir.">
                <Badge tone="good">✓ Belgeler Terron tarafından incelendi</Badge>
              </span>
            ) : (
              <Badge tone="neutral">İnceleme bekliyor</Badge>
            )}
            {p.zoning_status ? <Badge>{p.zoning_status}</Badge> : null}
            {p.land_type ? <Badge>{p.land_type}</Badge> : null}
          </div>
          <h2 className="t-display" style={{ margin: 0, fontSize: 27, fontWeight: 500, letterSpacing: -0.4, lineHeight: 1.12 }}>{displayTitle(p)}</h2>
          <div style={{ marginTop: 3, fontSize: 13, color: "var(--t-text-2)" }}>
            {placeLabel(p, true)}
          </div>
          <a href={`/arsa/${p.id}`} style={{ display: "inline-block", marginTop: 6, fontSize: 12.5, fontWeight: 650, color: "var(--t-accent)" }}>
            Arsa Terminali: tüm ayrıntılar, işlemler ve kaynaklar →
          </a>
        </div>
        {onClose ? (
          <button
            onClick={onClose}
            aria-label="Kapat"
            className="t-press"
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              border: "1px solid var(--t-line-2)",
              background: "var(--t-surface-2)",
              color: "var(--t-text-2)",
              cursor: "pointer",
              fontSize: 16,
            }}
          >
            ✕
          </button>
        ) : null}
      </div>

      {/* Fiyat + grafik */}
      <div>
        <Eyebrow>m² fiyatı</Eyebrow>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 4, flexWrap: "wrap" }}>
          <span className="t-num t-display" style={{ fontSize: 40, fontWeight: 500, letterSpacing: -1 }}>
            ₺{fmtTRY(bd.price, 2)}
          </span>
          <Delta value={trend30} size={14} soft />
          <span style={{ fontSize: 12, color: "var(--t-text-3)" }}>bölge eğilimi · 30 gün</span>
        </div>

      </div>

      {/* Alım kutusu */}
      <div
        style={{
          borderRadius: 18,
          border: "1px solid var(--t-line-2)",
          background: "var(--t-surface-2)",
          padding: 16,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>
            {demoOn ? (
              <>
                Sanal m² al <span style={{ fontSize: 11, color: "#fff", background: "#b4382f", padding: "2px 7px", borderRadius: 999, marginLeft: 4 }}>DEMO</span>
              </>
            ) : (
              "m² satın al"
            )}
          </div>
          <div className="t-num" style={{ fontSize: 12, color: "var(--t-text-3)" }}>
            {demoOn ? "Sanal bakiye" : "Bakiye"}: {balance == null ? "—" : `₺${fmtTRY(balance)}`}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
          <button
            className="t-press"
            onClick={() => setM2Str(String(Math.max(minBuy, m2 - 1)))}
            style={stepBtn}
            aria-label="Azalt"
          >
            −
          </button>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: "flex",
              alignItems: "center",
              height: 52,
              borderRadius: 14,
              border: `1px solid ${tooSmall || tooBig ? "var(--t-down)" : "var(--t-line-2)"}`,
              background: "var(--t-surface)",
              padding: "0 14px",
            }}
          >
            <input
              inputMode="numeric"
              value={m2Str}
              onChange={(e) => setM2Str(e.target.value.replace(/[^\d]/g, ""))}
              aria-label="Alınacak m²"
              className="t-num"
              style={{
                flex: 1,
                minWidth: 0,
                border: "none",
                outline: "none",
                background: "transparent",
                color: "var(--t-text)",
                fontSize: 22,
                fontWeight: 700,
              }}
            />
            <span style={{ fontSize: 14, color: "var(--t-text-3)", fontWeight: 600 }}>m²</span>
          </div>
          <button className="t-press" onClick={() => setM2Str(String(Math.min(maxBuy, m2 + 1)))} style={stepBtn} aria-label="Artır">
            +
          </button>
        </div>

        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12, color: "var(--t-text-3)", marginBottom: 8 }}>Sizin parçanız</div>
          <M2Tiles m2={m2} max={maxBuy} />
        </div>

        <div style={{ display: "flex", gap: 6, marginTop: 12, flexWrap: "wrap" }}>
          {quick.map((q) => (
            <Pill key={q} active={m2 === q} onClick={() => setM2Str(String(q))}>
              {fmtM2(q)}
            </Pill>
          ))}
        </div>

        <div style={{ marginTop: 12 }}>
          <Row label={`Arsa bedeli (${fmtM2(m2)} × ₺${fmtTRY(quote.salePricePerM2, 2)})`} value={`₺${fmtTRY(quote.grossAssetValue)}`} />
          <Row label={`İşlem ücreti (%${(quote.buyFeeRate * 100).toFixed(1).replace(".", ",")})`} value={`₺${fmtTRY(quote.buyFee)}`} />
          <Divider style={{ margin: "4px 0" }} />
          <Row label="Toplam ödenecek" value={`₺${fmtTRY(quote.totalCost)}`} strong />
          {quote.shareOfParcel > 0 ? (
            <div style={{ fontSize: 12, color: "var(--t-text-3)", marginTop: 2 }}>
              Arsanın %{(quote.shareOfParcel * 100).toFixed(2).replace(".", ",")}’ine sahip olursunuz.
            </div>
          ) : null}
        </div>

        {(tooSmall || tooBig || noFunds) && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--t-down)" }}>
            {tooSmall
              ? `En az ${fmtM2(minBuy)} alabilirsiniz.`
              : tooBig
                ? `Tek seferde en fazla ${fmtM2(maxBuy)} alabilirsiniz.`
                : demoOn
                  ? "Sanal bakiyeniz bu alım için yeterli değil."
                  : "Bakiyeniz bu alım için yeterli değil."}
          </div>
        )}

        {m2 > 0 && quote.totalCost > 0 ? (
          <div
            style={{
              marginTop: 12,
              borderRadius: 14,
              border: "1px dashed color-mix(in srgb, var(--t-accent) 45%, transparent)",
              background: "var(--t-accent-soft)",
              padding: "10px 12px",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 650, color: "var(--t-accent)", marginBottom: 6 }}>Senaryolar — tahmin, garanti değil</div>
            {[
              // Rev.02/04-14: yalnızca yükseliş göstermek garanti getiri izlenimi veriyordu; düşüş senaryosu da gösterilir.
              { label: "Fiyat %10 düşerse", px: bd.price * 0.9 },
              { label: fill < 0.5 ? "Arsa %50 dolarsa" : "Arsa biraz daha dolarsa", px: at50 },
              { label: "Arsa tamamen dolarsa", px: atFull },
            ].map((s) => {
              const net = m2 * s.px * (1 - 0.01);
              const gain = net - quote.totalCost;
              return (
                <div key={s.label} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, padding: "3px 0" }}>
                  <span style={{ color: "var(--t-text-2)" }}>{s.label}, alıcı bulunursa</span>
                  <span className="t-num" style={{ fontWeight: 650 }}>
                    ₺{fmtTRY(net)}{" "}
                    <span style={{ color: gain >= 0 ? "var(--t-up)" : "var(--t-down)" }}>
                      ({gain >= 0 ? "+" : "−"}₺{fmtTRY(Math.abs(gain))})
                    </span>
                  </span>
                </div>
              );
            })}
            <div style={{ fontSize: 11, color: "var(--t-text-3)", marginTop: 4 }}>%1 satış ücreti düşülmüştür. Satış, alıcı bulunmasına bağlıdır; arsa hiç dolmayabilir ve fiyat düşebilir.</div>
          </div>
        ) : null}

        {userId ? (
          <Button full onClick={buy} disabled={!canBuy} style={{ marginTop: 14, height: 52, fontSize: 15 }}>
            {busy ? "İşleniyor…" : m2 > 0 ? (demoOn ? `Sanal ₺${fmtTRY(quote.totalCost)} ile al (DEMO)` : `₺${fmtTRY(quote.totalCost)} öde ve al`) : "Miktar girin"}
          </Button>
        ) : (
          <Button full onClick={() => (window.location.href = "/login")} style={{ marginTop: 14, height: 52, fontSize: 15 }}>
            Satın almak için giriş yapın
          </Button>
        )}

        {!demoOn && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--t-text-2)", lineHeight: 1.5 }}>
            Gerçek parayla alım şu an kapalı.{" "}
            <a href="/demo" style={{ color: "var(--t-accent)", fontWeight: 650 }}>
              Ücretsiz demoda sanal parayla deneyin →
            </a>
          </div>
        )}

        {msg && (
          <div
            role="status"
            style={{
              marginTop: 10,
              padding: "10px 12px",
              borderRadius: 12,
              fontSize: 13,
              background: msg.ok ? "var(--t-up-soft)" : "var(--t-down-soft)",
              color: msg.ok ? "var(--t-up)" : "var(--t-down)",
            }}
          >
            {msg.text}
          </div>
        )}

        <div style={{ marginTop: 12, fontSize: 11.5, lineHeight: 1.55, color: "var(--t-text-3)" }}>
          Fiyat, onayladığınız anda sunucuda yeniden hesaplanır; ekrandakinden yüksek çıkarsa işlem yapılmaz ve
          bakiyenizden para çekilmez. Arsa değeri artabileceği gibi düşebilir de.
        </div>
      </div>

      {/* Kazanç: fiyat eğrisi */}
      <div
        style={{
              borderRadius: 18,
          border: "1px solid var(--t-line)",
          background: "var(--t-surface-2)",
          padding: "14px 14px 10px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 650 }}>Fiyat eğrisi</div>
          <div style={{ fontSize: 11.5, color: "var(--t-text-3)" }}>arsa doldukça m² fiyatı</div>
        </div>
        <div style={{ marginTop: 10 }}>
          <AreaChart
            values={curveValues}
            labels={curveLabels}
            height={150}
            color="var(--t-accent)"
            markerIndex={nowIdx}
            markerLabel="Şu an"
            format={(v) => `₺${fmtTRY(v, 0)}`}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--t-text-3)", marginTop: 4 }}>
          <span>%0 dolu</span>
          <span>%50</span>
          <span>%100 dolu</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 12 }}>
          <CurveStat label={`Şu an · %${(fill * 100).toFixed(1).replace(".", ",")}`} value={`₺${fmtTRY(bd.price)}`} />
          <CurveStat label={fill < 0.5 ? "%50 dolarsa" : "Biraz daha dolarsa"} value={`₺${fmtTRY(at50)}`} delta={(at50 / bd.price - 1) * 100} />
          <CurveStat label="Tamamen dolarsa" value={`₺${fmtTRY(atFull)}`} delta={(atFull / bd.price - 1) * 100} />
        </div>
        <div style={{ fontSize: 11.5, color: "var(--t-text-3)", marginTop: 10, lineHeight: 1.5 }}>
          Eğri, sunucudaki fiyat formülünün aynısıdır: m² satıldıkça talep artar, fiyat yükselir. Gelecek için garanti değildir;
          satışlar olmazsa fiyat yerinde kalır.
        </div>
      </div>

      {/* Parsel doluluğu */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
          <Eyebrow>Parsel doluluğu</Eyebrow>
          <span className="t-num" style={{ fontSize: 12.5, color: "var(--t-text-2)" }}>
            %{(fill * 100).toFixed(1).replace(".", ",")} satıldı
          </span>
        </div>
        <ParcelGrid ratio={fill} cols={30} rows={6} cell={8} gap={3} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginTop: 12 }}>
          <MiniStat label="Toplam" value={fmtM2(Number(p.total_area_m2 ?? 0))} />
          <MiniStat label="Satılan" value={fmtM2(Number(p.sold_m2 ?? 0))} />
          <MiniStat label="Kalan" value={fmtM2(avail)} />
        </div>
      </div>

      {/* Fiyat nasıl oluşuyor */}
      <div style={{ borderRadius: 18, border: "1px solid var(--t-line)", padding: 16 }}>
        <button
          onClick={() => setShowWhy((v) => !v)}
          className="t-focus"
          style={{
            all: "unset",
            cursor: "pointer",
            display: "flex",
            width: "100%",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 14.5,
            fontWeight: 700,
          }}
        >
          Bu fiyat nasıl oluşuyor?
          <span style={{ color: "var(--t-text-3)", fontSize: 13, transform: showWhy ? "rotate(180deg)" : "none", transition: "transform .2s" }}>⌄</span>
        </button>
        <div style={{ fontSize: 12.5, color: "var(--t-text-2)", marginTop: 6, lineHeight: 1.55 }}>
          Herkes aynı fiyatı görür. Fiyatı Terron’un sunucusu, aşağıdaki üç etkene göre hesaplar.
        </div>
        {showWhy && (
          <div className="t-fade-up" style={{ marginTop: 12, display: "grid", gap: 12 }}>
            {bd.factors.map((f) => (
              <div key={f.key}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                  <span>
                    {f.label} <span style={{ color: "var(--t-text-3)" }}>· ağırlık %{Math.round(f.weight * 100)}</span>
                  </span>
                  <span className="t-num" style={{ fontWeight: 650 }}>
                    {Math.round(f.value * 100)}/100
                  </span>
                </div>
                <FillBar ratio={f.value} />
                <div style={{ fontSize: 11.5, color: "var(--t-text-3)", marginTop: 4 }}>{f.hint}</div>
              </div>
            ))}
            <Divider />
            <Row label="Değerleme (baz m² fiyatı)" value={`₺${fmtTRY(bd.base, 2)}`} />
            <Row label="Talep etkisi" value={`+%${bd.premiumPct.toFixed(1).replace(".", ",")}`} />
            {bd.penaltyPct > 0 ? <Row label="Düşük talep indirimi" value={`−%${bd.penaltyPct.toFixed(1).replace(".", ",")}`} /> : null}
            <Row label="Güncel m² fiyatı" value={`₺${fmtTRY(bd.price, 2)}`} strong />
            <div style={{ fontSize: 11.5, color: "var(--t-text-3)", lineHeight: 1.5 }}>
              Satış fiyatı, sattığınız m² arsaya geri döndükten sonraki duruma göre hesaplanır. Böylece kimse kendi
              alımının yarattığı fiyat artışından anında kâr edemez.
            </div>
          </div>
        )}
      </div>

      {/* Arsa bilgileri */}
      <div style={{ borderRadius: 18, border: "1px solid var(--t-line)", padding: "8px 16px" }}>
        <Row label="Ada / Parsel" value={[p.ada_no, p.parcel_no].filter(Boolean).join(" / ") || "—"} />
        <Divider />
        <Row label="İmar durumu" value={p.zoning_status || "—"} />
        <Divider />
        <Row label="En az alım" value={fmtM2(minBuy)} />
        <Divider />
        <Row label="Arsa sahibi" value={simulated ? "Örnek veri — sahip yok" : verified ? p.owner_display_name || "Kimliği Terron tarafından incelendi (gizli)" : "İnceleme bekliyor"} />
      </div>

      {/* Rev.03/04: sistem üretimi özetler (ai_summary) dayanaksız yüzdeler içerdiği için gösterilmez; yalnızca gerçek ilanda sahibin metni. */}
      {!simulated && (p.listing_description || p.around_text) && (
        <div style={{ fontSize: 13, lineHeight: 1.65, color: "var(--t-text-2)" }}>
          <Eyebrow style={{ marginBottom: 6 }}>İlan sahibinin açıklaması</Eyebrow>
          {p.listing_description || p.around_text}
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ borderRadius: 14, background: "var(--t-surface-2)", border: "1px solid var(--t-line)", padding: "10px 12px" }}>
      <div style={{ fontSize: 11, color: "var(--t-text-3)" }}>{label}</div>
      <div className="t-num" style={{ fontSize: 14, fontWeight: 650, marginTop: 2 }}>
        {value}
      </div>
    </div>
  );
}

const stepBtn: React.CSSProperties = {
  width: 52,
  height: 52,
  borderRadius: 14,
  border: "1px solid var(--t-line-2)",
  background: "var(--t-surface)",
  color: "var(--t-text)",
  fontSize: 22,
  fontWeight: 500,
  cursor: "pointer",
  flexShrink: 0,
};
