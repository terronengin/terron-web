"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

/** Rev.02/06: yalnızca iki tema. Kullanıcı elle seçer; otomatik geçiş yok. İlk açılış Gündüz. */
export type TemaKey = "gunduz" | "gece";

export const TEMALAR: { key: TemaKey; label: string; desc: string }[] = [
  { key: "gunduz", label: "Gündüz", desc: "Sıcak bej, koyu yazı, altın vurgu" },
  { key: "gece", label: "Gece", desc: "Koyu petrol, açık yazı, altın vurgu" },
];

const STORAGE_KEY = "terron_tema";
export const DEFAULT_TEMA: TemaKey = "gunduz";

type Ctx = { tema: TemaKey; setTema: (t: TemaKey) => void; toggle: () => void };
const ThemeCtx = createContext<Ctx>({ tema: DEFAULT_TEMA, setTema: () => {}, toggle: () => {} });

function isTema(v: unknown): v is TemaKey {
  return v === "gunduz" || v === "gece";
}

/**
 * Tema seçimi: önce adres çubuğundaki ?tema=… (sunum/ekran görüntüsü için),
 * sonra kullanıcının kaydettiği seçim, yoksa Gündüz. Eski "fildisi" → gunduz, "zumrut" → gece.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [tema, setTemaState] = useState<TemaKey>(DEFAULT_TEMA);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // THEME_BOOT_SCRIPT temayı sayfa çizilmeden önce <html>'e yazdı; buradan okuyoruz.
    const v = document.documentElement.dataset.tema;
    setTemaState(isTema(v) ? v : DEFAULT_TEMA);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.tema = tema;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", tema === "gece" ? "#101820" : "#F4F0E6");
  }, [tema, ready]);

  const setTema = useCallback((t: TemaKey) => {
    setTemaState(t);
    try {
      window.localStorage.setItem(STORAGE_KEY, t);
    } catch {
      /* yok say */
    }
  }, []);

  const toggle = useCallback(() => setTema(tema === "gece" ? "gunduz" : "gece"), [tema, setTema]);

  return <ThemeCtx.Provider value={{ tema, setTema, toggle }}>{children}</ThemeCtx.Provider>;
}

export function useTema() {
  return useContext(ThemeCtx);
}

/** Güneş / ay düğmesi: temayı elle değiştirir, seçim hatırlanır. */
export function ThemeToggle({ size = 30 }: { size?: number }) {
  const { tema, toggle } = useTema();
  const gece = tema === "gece";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={gece ? "Gündüz temasına geç" : "Gece temasına geç"}
      title={gece ? "Gündüz teması" : "Gece teması"}
      style={{
        width: size,
        height: size,
        borderRadius: 9,
        display: "grid",
        placeItems: "center",
        background: "var(--t-surface)",
        border: "1px solid var(--t-line-2)",
        color: "var(--t-accent)",
        cursor: "pointer",
        flexShrink: 0,
        padding: 0,
      }}
    >
      {gece ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a.5.5 0 0 0-.65-.6A9.6 9.6 0 1 0 21.1 15.25a.5.5 0 0 0-.6-.65Z" />
        </svg>
      )}
    </button>
  );
}
