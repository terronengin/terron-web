"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type TemaKey = "gece" | "fildisi" | "zumrut";

export const TEMALAR: { key: TemaKey; label: string; desc: string }[] = [
  { key: "gece", label: "Gece Altın", desc: "Koyu zemin, şampanya altını" },
  { key: "fildisi", label: "Fildişi", desc: "Açık, sakin, kurumsal" },
  { key: "zumrut", label: "Zümrüt", desc: "Koyu yeşil, toprak ve altın" },
];

const STORAGE_KEY = "terron_tema";

type Ctx = { tema: TemaKey; setTema: (t: TemaKey) => void };
const ThemeCtx = createContext<Ctx>({ tema: "gece", setTema: () => {} });

function isTema(v: unknown): v is TemaKey {
  return v === "gece" || v === "fildisi" || v === "zumrut";
}

/**
 * Tema seçimi: önce adres çubuğundaki ?tema=… (sunum/ekran görüntüsü için),
 * sonra kullanıcının kaydettiği seçim, yoksa "gece".
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [tema, setTemaState] = useState<TemaKey>("gece");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // THEME_BOOT_SCRIPT temayı sayfa çizilmeden önce <html>'e yazdı; buradan okuyoruz.
    const v = document.documentElement.dataset.tema;
    setTemaState(isTema(v) ? v : "gece");
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) document.documentElement.dataset.tema = tema;
  }, [tema, ready]);

  const setTema = useCallback((t: TemaKey) => {
    setTemaState(t);
    try {
      window.localStorage.setItem(STORAGE_KEY, t);
    } catch {
      /* yok say */
    }
  }, []);

  return <ThemeCtx.Provider value={{ tema, setTema }}>{children}</ThemeCtx.Provider>;
}

export function useTema() {
  return useContext(ThemeCtx);
}
