"use client";

import React from "react";

type Props = { children: React.ReactNode };
type State = { hasError: boolean; resetKey: number; gaveUp: boolean };

/**
 * mapbox-gl'nin kendi iç render döngüsünde (özellikle flyTo/easeTo animasyonu ile bir
 * kaynağın (Source) aynı anda kaldırılması — bkz. MapPolygonLayer.tsx notu) ara sıra
 * yakalanamayan bir TypeError atıp tüm React ağacını çökertebiliyor ("Application error").
 * Kullanıcıya bu, "baloncuğa tıklayınca hiçbir şey olmuyor / uygulama patlıyor" gibi görünüyor.
 * Bu sınır sadece haritayı izole eder: çökme olursa TÜM SAYFA değil, sadece harita kısa süreliğine
 * yeniden kurulur (childeki mapProps/level state'i zaten Dashboard tarafında tutuluyor, harita
 * bileşeninin kendisi state'siz yeniden monte edilebilir).
 */
export class MapErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, resetKey: 0, gaveUp: false };
  private crashes: number[] = [];

  static getDerivedStateFromError(): Partial<State> {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[map] internal render error, remounting map:", error);
    // Rev.02/02: 30 sn içinde 3 kez çökerse sonsuz yeniden kurma yerine kullanıcıya seçenek sun.
    const now = Date.now();
    this.crashes = [...this.crashes.filter((t) => now - t < 30000), now];
    if (this.crashes.length >= 3) {
      this.setState({ gaveUp: true });
      return;
    }
    window.setTimeout(() => {
      this.setState((s) => ({ hasError: false, resetKey: s.resetKey + 1 }));
    }, 150);
  }

  render() {
    if (this.state.gaveUp) {
      return (
        <div role="alert" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 20, background: "#070707", color: "#efe9dc", textAlign: "center" }}>
          <div style={{ display: "grid", gap: 12, maxWidth: 360 }}>
            <div style={{ fontSize: 17, fontWeight: 650 }}>Harita bu cihazda sorun çıkardı</div>
            <div style={{ fontSize: 13.5, color: "rgba(239,233,220,0.72)" }}>Arsaları liste görünümünde inceleyebilir ya da haritayı yeniden deneyebilirsiniz.</div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button type="button" onClick={() => { this.crashes = []; this.setState((s) => ({ gaveUp: false, hasError: false, resetKey: s.resetKey + 1 })); }} style={{ padding: "10px 18px", borderRadius: 999, border: "none", background: "#d9b868", color: "#14110a", fontWeight: 650, cursor: "pointer" }}>Tekrar dene</button>
              <a href="/market" style={{ padding: "10px 18px", borderRadius: 999, border: "1px solid rgba(233,204,133,0.4)", color: "#efe9dc", textDecoration: "none", fontWeight: 600 }}>Liste görünümü</a>
            </div>
          </div>
        </div>
      );
    }
    if (this.state.hasError) return null;
    return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
  }
}
