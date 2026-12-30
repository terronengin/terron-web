"use client";

/**
 * Rev.02/26: Güven merkezi — firma bilgisi, iletişim, ücretler, riskler, veri kaynakları, ilan inceleme
 * kriterleri, şikâyet süreci, SSS. Bilinmeyen bilgi uydurulmaz: SIRKET alanları doldurulana kadar
 * "eklenecek" yazar. Herkese açıktır (giriş gerekmez).
 */
import Link from "next/link";
import React from "react";
import { BUY_FEE_RATE, SELL_FEE_RATE } from "@/lib/sim/realEstatePrice";
import { ThemeToggle } from "@/lib/ui/theme";
import { TerronLogo } from "../components/ui/brand";

/** Şirket sahibinin vereceği bilgiler. Boş bırakılan alan sayfada "eklenecek" olarak görünür. */
const SIRKET: { unvan: string; adres: string; mersis: string; vergi: string; eposta: string; telefon: string; lisans: string } = {
  unvan: "",
  adres: "",
  mersis: "",
  vergi: "",
  eposta: "",
  telefon: "",
  lisans: "",
};

const pct = (r: number) => "%" + (r * 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="t-display" style={{ fontSize: 25, fontWeight: 500, margin: "40px 0 14px", letterSpacing: -0.3, scrollMarginTop: 20 }}>
      {children}
    </h2>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--t-surface)", border: "1px solid var(--t-line)", borderRadius: 16, padding: "6px 18px", lineHeight: 1.6, fontSize: 15, color: "var(--t-text-2)" }}>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "11px 0", borderBottom: "1px solid var(--t-line)", flexWrap: "wrap" }}>
      <span style={{ fontWeight: 650, color: "var(--t-text)" }}>{k}</span>
      <span style={{ textAlign: "right" }}>{v}</span>
    </div>
  );
}

const missing = <span style={{ color: "var(--t-text-3)", fontStyle: "italic" }}>eklenecek</span>;

const SSS: [string, string][] = [
  ["Terron'da ne satın alıyorum?", "Bir arsanın m² cinsinden payını. Satın alınan hakkın hukuki niteliği (tapu tescili, devir ve iptal koşulları) her ilanda ödemeden önce gösterilmelidir; gösterilmeyen ilanda işlem yapmayın."],
  ["Gerçek parayla alım neden kapalı?", "Hukuki model, ödeme altyapısı ve bağımsız güvenlik incelemesi tamamlanana kadar gerçek parayla yeni alım kapalıdır. Bu sürede ücretsiz demoda sanal parayla deneme yapabilirsiniz."],
  ["İlanlardaki SİMÜLASYON etiketi ne demek?", "O ilan örnek veridir: gerçek bir arsa, gerçek bir fiyat ya da gerçek bir satış değildir. Platformu tanıtmak ve denemek için kullanılır."],
  ["Payımı istediğim zaman satabilir miyim?", "Satış emri verebilirsiniz; ancak satış, alıcı bulunmasına bağlıdır. Payınız her zaman ve hemen nakde çevrilemeyebilir."],
  ["Fiyat nasıl belirleniyor?", "Ekrandaki m² fiyatı, ilan fiyatı üzerine Terron'un fiyat formülüyle (arsanın doluluk oranı ve bölge eğilimi) hesaplanır. Bu bir bağımsız değerleme ya da ekspertiz değildir."],
  ["Demo parası gerçek paraya dönüşür mü?", "Hayır. Demo bakiyesi sanaldır; çekilemez, gerçek hesaba aktarılamaz ve ayrı kayıt defterinde tutulur."],
  ["Kişisel bilgilerim kimlerle paylaşılıyor?", "Arsa sahiplerinin ve kullanıcıların iletişim bilgileri herkese açık gösterilmez. Ayrıntılar KVKK aydınlatma metninde yer alacaktır."],
];

export default function GuvenPage() {
  const wrap: React.CSSProperties = { maxWidth: 860, margin: "0 auto", padding: "0 20px" };
  const toc: [string, string][] = [
    ["sirket", "Şirket ve iletişim"],
    ["ucretler", "Ücretler"],
    ["riskler", "Riskler"],
    ["fiyat", "Fiyat ve veri kaynakları"],
    ["inceleme", "İlan inceleme kriterleri"],
    ["demo", "Demo ve gerçek işlem"],
    ["sikayet", "Şikâyet ve destek"],
    ["sss", "Sık sorulan sorular"],
  ];
  return (
    <div style={{ minHeight: "100dvh", background: "var(--t-bg)", color: "var(--t-text)" }}>
      <header style={{ ...wrap, display: "flex", alignItems: "center", gap: 10, paddingTop: 16, paddingBottom: 16 }}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <TerronLogo size={20} wordSize={20} />
        </Link>
        <div style={{ flex: 1 }} />
        <ThemeToggle size={34} />
      </header>

      <main style={{ ...wrap, paddingBottom: 60 }}>
        <h1 className="t-display" style={{ fontSize: "clamp(34px, 5vw, 48px)", fontWeight: 500, margin: "18px 0 10px", letterSpacing: -0.8 }}>
          Güven merkezi
        </h1>
        <p style={{ margin: 0, fontSize: 16, color: "var(--t-text-2)", lineHeight: 1.6, maxWidth: 640 }}>
          Terron&apos;un nasıl çalıştığını, ücretlerini, risklerini ve verilerin nereden geldiğini burada açıkça anlatıyoruz. Bir bilgi henüz
          hazır değilse “eklenecek” yazar; olmayan bir bilgiyi varmış gibi göstermeyiz.
        </p>

        <nav aria-label="Bölümler" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 20 }}>
          {toc.map(([id, t]) => (
            <a key={id} href={`#${id}`} style={{ padding: "7px 12px", borderRadius: 999, border: "1px solid var(--t-line-2)", color: "var(--t-text)", textDecoration: "none", fontSize: 13.5 }}>
              {t}
            </a>
          ))}
        </nav>

        <H id="sirket">Şirket ve iletişim</H>
        <Box>
          <Row k="Ticaret unvanı" v={SIRKET.unvan || missing} />
          <Row k="Adres" v={SIRKET.adres || missing} />
          <Row k="MERSİS no" v={SIRKET.mersis || missing} />
          <Row k="Vergi dairesi / no" v={SIRKET.vergi || missing} />
          <Row k="E-posta" v={SIRKET.eposta || missing} />
          <Row k="Telefon" v={SIRKET.telefon || missing} />
          <Row k="Yetki / lisans" v={SIRKET.lisans || <span>Terron şu an herhangi bir resmî lisans veya izinle faaliyet gösterdiğini iddia etmemektedir.</span>} />
        </Box>

        <H id="ucretler">Ücretler</H>
        <Box>
          <Row k="Alım ücreti" v={`${pct(BUY_FEE_RATE)} — arsa bedeline eklenir`} />
          <Row k="Satış ücreti" v={`${pct(SELL_FEE_RATE)} — satış gerçekleşince satış bedelinden düşülür`} />
          <Row k="Üyelik, keşif ve demo" v="Ücretsiz" />
          <Row k="Vergi, tapu ve diğer bedeller" v="Varsa işlemden önce ayrıca gösterilir" />
          <Row k="Gizli ücret" v="Yok — ekranda görmediğiniz bir ücret alınmaz" />
        </Box>

        <H id="riskler">Riskler</H>
        <Box>
          <ul style={{ margin: "10px 0", paddingLeft: 18, display: "grid", gap: 8 }}>
            <li>Arsa fiyatları artabilir ya da düşebilir; yatırdığınız tutarın bir kısmını kaybedebilirsiniz.</li>
            <li>Satış alıcı bulunmasına bağlıdır. Payınızı istediğiniz anda satamayabilirsiniz (likidite riski).</li>
            <li>Arsanın imar durumu, belgeleri ve çevresi zamanla değişebilir; ilan bilgileri ilan sahibinin beyanına dayanır.</li>
            <li>Terron herhangi bir getiri, kâr ya da fiyat artışı garanti etmez. Ekrandaki senaryolar tahmindir.</li>
            <li>Gerçek parayla işlemler hukuki ve güvenlik onayları tamamlanana kadar kapalıdır.</li>
          </ul>
        </Box>

        <H id="fiyat">Fiyat ve veri kaynakları</H>
        <Box>
          <Row k="İlan bilgileri (konum, alan, imar)" v="İlan sahibinin beyanı; SİMÜLASYON ilanlarda sistemin ürettiği örnek veri" />
          <Row k="m² fiyatı" v="İlan fiyatı + Terron fiyat formülü (doluluk oranı, bölge eğilimi). Bağımsız değerleme değildir." />
          <Row k="Fiyat geçmişi" v="Yalnızca gerçekleşen kayıtlı işlemlerden. İşlem yoksa grafik çizilmez." />
          <Row k="Harita" v="© Mapbox © OpenStreetMap katkıcıları" />
          <Row k="Uydu görüntüsü" v="© Mapbox © Maxar — dönemsel mozaik, canlı görüntü değildir" />
          <Row k="Dünya görseli aydınlatması" v="Cihaz saatine göre yaklaşık güneş konumu" />
          <Row k="Risk ve gelişim puanı" v="Belgeli bir dayanağı olmadığı için gösterilmiyor (“veri yok”)" />
        </Box>

        <H id="inceleme">İlan inceleme kriterleri</H>
        <Box>
          <p style={{ margin: "10px 0" }}>
            “Belgeler Terron tarafından incelendi” rozeti yalnızca şunu ifade eder: Terron ekibi ilan sahibinin yüklediği tapu ve kimlik
            belgelerini ve ilan bilgilerinin bu belgelerle tutarlılığını kontrol etmiştir.
          </p>
          <ul style={{ margin: "0 0 10px", paddingLeft: 18, display: "grid", gap: 6 }}>
            <li>Bu rozet bağımsız bir ekspertiz, resmî değerleme ya da devlet onayı değildir.</li>
            <li>Konumu Türkiye sınırları dışında görünen Türkiye ilanları kabul edilmez.</li>
            <li>Arsa sahibinin kişisel bilgileri ilan sayfasında gösterilmez.</li>
            <li>Eksik ya da çelişkili bilgi olan ilan “İnceleme bekliyor” olarak kalır.</li>
          </ul>
        </Box>

        <H id="demo">Demo ve gerçek işlem</H>
        <Box>
          <Row k="Ücretsiz demo" v="Sanal 100.000 ₺; ekrandaki Terron fiyatlarıyla (çoğu SİMÜLASYON ilanı) sanal alım-satım; satışlar senaryoya göre (fiyat oynar, alıcı bulunamayabilir)" />
          <Row k="Demo parası" v="Çekilemez, gerçek hesaba aktarılamaz; ayrı kayıt defterinde tutulur" />
          <Row k="Gerçek parayla alım" v="Şu an kapalı" />
          <Row k="Demoyu dene" v={<Link href="/demo" style={{ color: "var(--t-accent)", fontWeight: 650 }}>Ücretsiz demoya git →</Link>} />
        </Box>

        <H id="sikayet">Şikâyet ve destek</H>
        <Box>
          <ol style={{ margin: "10px 0", paddingLeft: 18, display: "grid", gap: 6 }}>
            <li>Sorununuzu, ilgili ilan veya işlem bilgisiyle birlikte destek adresimize yazın: {SIRKET.eposta || missing}.</li>
            <li>İnceleme sonucunu size yazılı olarak iletiriz.</li>
            <li>Sonuçtan memnun kalmazsanız tüketici hakem heyetine veya ilgili resmî kurumlara başvurma hakkınız saklıdır.</li>
          </ol>
        </Box>

        <H id="sss">Sık sorulan sorular</H>
        <div style={{ display: "grid", gap: 10 }}>
          {SSS.map(([q, a]) => (
            <details key={q} style={{ background: "var(--t-surface)", border: "1px solid var(--t-line)", borderRadius: 14, padding: "12px 16px" }}>
              <summary style={{ fontWeight: 650, cursor: "pointer" }}>{q}</summary>
              <p style={{ margin: "10px 0 2px", color: "var(--t-text-2)", lineHeight: 1.6 }}>{a}</p>
            </details>
          ))}
        </div>

        <p style={{ marginTop: 36, fontSize: 12.5, color: "var(--t-text-3)" }}>
          Kullanım koşulları ve KVKK aydınlatma metni hukukçu onayıyla bu sayfaya eklenecektir.
        </p>
      </main>
    </div>
  );
}
