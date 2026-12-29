"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Rev.02/07-08: Türkiye'ye dönük, gerçek saate göre aydınlatılmış Dünya.
 *
 * - Doku: Mapbox uydu mozaiği (statik, dönemsel bir kompozit — canlı uydu görüntüsü DEĞİL).
 * - Aydınlatma: cihaz saati (UTC) + yaklaşık astronomik güneş konumu (deklinasyon ve zaman denklemi).
 *   Gün-gece çizgisi (terminatör) yumuşak alacakaranlıkla çizilir; ışık yönü kameraya göre sabittir.
 * - Saat cihazdan alınır ve bu açıkça yazılır (doğrulanmış zaman kaynağı yok).
 * - Hareket yok: sahne dakikada bir yeniden hesaplanır (pil dostu, reduced-motion uyumlu).
 * - WebGL gerekmez (2B canvas); doku yüklenemezse yine de aydınlatılmış bir küre çizilir.
 */

const CENTER_LNG = 35; // Türkiye
const CENTER_LAT = 30; // Avrupa, Afrika ve Asya bağlamı görünsün diye biraz güneye eğik
const RAD = Math.PI / 180;

/** Yaklaşık güneş alt noktası (subsolar point): enlem = deklinasyon, boylam = öğle boylamı. */
export function subsolarPoint(date: Date): { lat: number; lng: number } {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const doy = (date.getTime() - start) / 86400000;
  const g = ((2 * Math.PI) / 365) * (doy - 1 + (date.getUTCHours() - 12) / 24);
  // NOAA yaklaşımı: deklinasyon (radyan) ve zaman denklemi (dakika)
  const decl =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eqt =
    229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const utcMin = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  let lng = -(utcMin + eqt - 720) / 4;
  lng = ((lng + 540) % 360) - 180;
  return { lat: decl / RAD, lng };
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function draw(canvas: HTMLCanvasElement, tex: ImageData | null, now: Date) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const N = canvas.width;
  const img = ctx.createImageData(N, N);
  const sun = subsolarPoint(now);
  const sLat = sun.lat * RAD;
  const sLng = sun.lng * RAD;
  const sinS = Math.sin(sLat);
  const cosS = Math.cos(sLat);
  const p0 = CENTER_LAT * RAD;
  const l0 = CENTER_LNG * RAD;
  const sinP0 = Math.sin(p0);
  const cosP0 = Math.cos(p0);
  const r = N / 2;

  for (let py = 0; py < N; py++) {
    for (let px = 0; px < N; px++) {
      const x = (px + 0.5 - r) / r;
      const y = -(py + 0.5 - r) / r;
      const rho2 = x * x + y * y;
      const i = (py * N + px) * 4;
      if (rho2 > 1) continue;
      const rho = Math.sqrt(rho2);
      // Ortografik ters izdüşüm
      let lat: number;
      let lng: number;
      if (rho < 1e-9) {
        lat = p0;
        lng = l0;
      } else {
        const c = Math.asin(Math.min(1, rho));
        const sc = Math.sin(c);
        const cc = Math.cos(c);
        lat = Math.asin(cc * sinP0 + (y * sc * cosP0) / rho);
        lng = l0 + Math.atan2(x * sc, rho * cc * cosP0 - y * sc * sinP0);
      }
      // Doku örneği (Web Mercator, ±85°)
      let R = 22, G = 46, B = 74;
      if (tex) {
        const latC = Math.max(-85, Math.min(85, lat / RAD)) * RAD;
        let u = ((lng / RAD + 180) / 360) % 1;
        if (u < 0) u += 1;
        const v = (1 - Math.log(Math.tan(Math.PI / 4 + latC / 2)) / Math.PI) / 2;
        const tx = Math.min(tex.width - 1, Math.floor(u * tex.width));
        const ty = Math.min(tex.height - 1, Math.max(0, Math.floor(v * tex.height)));
        const ti = (ty * tex.width + tx) * 4;
        R = tex.data[ti];
        G = tex.data[ti + 1];
        B = tex.data[ti + 2];
      }
      // Güneş ışığı: yüzey normali · güneş yönü
      const cosZ = Math.sin(lat) * sinS + Math.cos(lat) * cosS * Math.cos(lng - sLng);
      const day = smoothstep(-0.12, 0.1, cosZ); // ~6-7°'lik alacakaranlık kuşağı
      const lambert = 0.55 + 0.45 * Math.max(0, cosZ);
      // Gece tarafı: koyu, hafif mavi; gündüz: doku × ışık
      const nr = R * 0.07 + 3;
      const ng = G * 0.08 + 6;
      const nb = B * 0.12 + 14;
      // Alacakaranlıkta hafif sıcak ton
      const dusk = Math.max(0, 1 - Math.abs(cosZ) / 0.12) * 0.35;
      // Kenara doğru atmosfer (limb) parlaması
      const limb = Math.pow(rho, 6) * 0.55 * (0.25 + 0.75 * day);
      img.data[i] = Math.min(255, (R * lambert * day + nr * (1 - day)) * (1 - limb) + 120 * limb + 60 * dusk);
      img.data[i + 1] = Math.min(255, (G * lambert * day + ng * (1 - day)) * (1 - limb) + 170 * limb + 30 * dusk);
      img.data[i + 2] = Math.min(255, (B * lambert * day + nb * (1 - day)) * (1 - limb) + 255 * limb + 10 * dusk);
      // Kenarda yumuşak kenar yumuşatma
      img.data[i + 3] = Math.round(255 * Math.min(1, (1 - rho) * r * 1.5));
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function SunlitGlobe({ size = 460 }: { size?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const texRef = useRef<ImageData | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [texState, setTexState] = useState<"loading" | "ok" | "none">("loading");
  // Çözünürlük tarayıcıda belirlenir (sunucu ile aynı ilk değer → hydration uyuşmazlığı yok).
  const [px, setPx] = useState(Math.min(size, 560));
  useEffect(() => {
    setPx(Math.round(Math.min(size, 560) * Math.min(2, window.devicePixelRatio || 1)));
  }, [size]);

  // Doku: Mapbox statik uydu (zoom 0 = tüm dünya tek karede). Yüklenemezse dokusuz çizeriz.
  useEffect(() => {
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!token) {
      setTexState("none");
      return;
    }
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = im.naturalWidth;
        c.height = im.naturalHeight;
        const cx = c.getContext("2d");
        if (!cx) throw new Error("ctx");
        cx.drawImage(im, 0, 0);
        texRef.current = cx.getImageData(0, 0, c.width, c.height);
        setTexState("ok");
      } catch {
        setTexState("none");
      }
    };
    im.onerror = () => setTexState("none");
    im.src = `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static/0,0,0/512x512@2x?attribution=false&logo=false&access_token=${token}`;
  }, []);

  useEffect(() => {
    setNow(new Date());
    const t = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const c = ref.current;
    if (!c || !now || texState === "loading") return;
    draw(c, texRef.current, now);
  }, [now, texState, px]);

  const trTime = now
    ? now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" })
    : "";

  return (
    <figure style={{ margin: 0, display: "grid", justifyItems: "center", gap: 10 }}>
      <div
        style={{
          width: "min(100%, " + size + "px)",
          aspectRatio: "1 / 1",
          borderRadius: "50%",
          position: "relative",
          boxShadow: "0 0 0 1px rgba(150,190,255,0.12), 0 0 60px 6px rgba(110,160,255,0.16), 0 30px 80px rgba(0,0,0,0.35)",
          background: "radial-gradient(circle at 50% 50%, #0d1824 0%, #060a10 100%)",
        }}
      >
        <canvas
          ref={ref}
          width={px}
          height={px}
          role="img"
          aria-label="Türkiye'ye dönük Dünya; gündüz ve gece tarafı gerçek saate göre"
          style={{ width: "100%", height: "100%", display: "block", borderRadius: "50%" }}
        />
      </div>
      <figcaption style={{ fontSize: 11.5, color: "var(--t-text-3)", textAlign: "center", lineHeight: 1.45, maxWidth: 360 }}>
        Gündüz ve gece tarafı cihazınızın saatine göre hesaplanır{trTime ? ` (Türkiye saati ${trTime})` : ""}.
        {texState === "ok" ? " Yüzey: uydu mozaiği © Mapbox © Maxar; canlı görüntü değildir." : ""}
      </figcaption>
    </figure>
  );
}
