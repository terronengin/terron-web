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

  useEffect(() => {
    let initial: TemaKey = "gece";
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("tema");
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isTema(fromUrl)) initial = fromUrl;
      else if (isTema(saved)) initial = saved;
    } catch {
      /* yok say */
    }
    setTemaState(initial);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.tema = tema;
  }, [tema]);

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
