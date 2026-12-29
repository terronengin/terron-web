"use client";

/**
 * Rev.02/13–14: Ücretsiz DEMO (sanal para).
 * Demo bakiyesi, payları ve defteri sunucuda gerçek tablolardan ayrı tutulur (demo_* tabloları).
 * Bu dosya yalnızca mod seçimini (tarayıcıda) ve demo sunucu fonksiyonlarına çağrıları içerir.
 * Demo parası çekilemez ve gerçek hesaba aktarılamaz; böyle bir fonksiyon yoktur.
 */
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

const MODE_KEY = "terron_mod";
export const DEMO_EVENT = "terron:demo:changed";

export function isDemoMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MODE_KEY) === "demo";
  } catch {
    return false;
  }
}

export function setDemoMode(on: boolean) {
  try {
    if (on) window.localStorage.setItem(MODE_KEY, "demo");
    else window.localStorage.removeItem(MODE_KEY);
  } catch {
    /* yok say */
  }
  window.dispatchEvent(new Event(DEMO_EVENT));
}

export function notifyDemoChanged() {
  window.dispatchEvent(new Event(DEMO_EVENT));
}

/** Demo modunda mı? (sekmeler arası ve aynı sayfada değişiklikleri izler) */
export function useDemoMode(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(isDemoMode());
    read();
    window.addEventListener(DEMO_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(DEMO_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return on;
}

export type DemoPosition = { id: string; property_id: string; m2: number; total_paid: number; entry_price_m2: number; created_at: string };
export type DemoLedgerRow = {
  id: number;
  kind: "start" | "buy" | "sell" | "sell_partial" | "sell_no_buyer" | "reset";
  delta: number;
  balance_after: number;
  property_id: string | null;
  m2: number | null;
  price_per_m2: number | null;
  fee: number | null;
  note: string | null;
  created_at: string;
};
export type DemoSellResult = {
  outcome: "full" | "partial" | "no_buyer";
  filled_m2: number;
  requested_m2?: number;
  price_per_m2?: number;
  drift?: number;
  gross?: number;
  fee?: number;
  net: number;
  profit?: number;
  balance: number;
};

function errText(e: unknown): string {
  const m = (e as { message?: string })?.message || String(e);
  return m.replace(/^.*?ERROR:\s*/i, "");
}

export async function demoStart(): Promise<{ balance: number; alim_orani: number; satis_orani: number; baslangic: number }> {
  const { data, error } = await supabase.rpc("demo_start");
  if (error) throw new Error(errText(error));
  return data as { balance: number; alim_orani: number; satis_orani: number; baslangic: number };
}

export async function demoBalance(): Promise<number | null> {
  const { data, error } = await supabase.from("demo_wallets").select("balance").maybeSingle();
  if (error || !data) return null;
  return Number(data.balance);
}

export async function demoBuy(propertyId: string, m2: number) {
  const { data, error } = await supabase.rpc("demo_buy", { p_property_id: propertyId, p_m2: m2 });
  if (error) return { ok: false as const, error: errText(error) };
  notifyDemoChanged();
  return { ok: true as const, ...(data as { m2: number; total_paid: number; fee: number; balance: number; price_per_m2: number }) };
}

export async function demoSell(positionId: string, m2: number) {
  const { data, error } = await supabase.rpc("demo_sell", { p_position_id: positionId, p_m2: m2 });
  if (error) return { ok: false as const, error: errText(error) };
  notifyDemoChanged();
  return { ok: true as const, result: data as DemoSellResult };
}

export async function demoReset() {
  const { error } = await supabase.rpc("demo_reset");
  if (error) throw new Error(errText(error));
  notifyDemoChanged();
}

export async function demoPositions(): Promise<DemoPosition[]> {
  const { data } = await supabase.from("demo_positions").select("id,property_id,m2,total_paid,entry_price_m2,created_at").order("created_at", { ascending: false });
  return ((data ?? []) as DemoPosition[]).map((r) => ({ ...r, m2: Number(r.m2), total_paid: Number(r.total_paid), entry_price_m2: Number(r.entry_price_m2) }));
}

export async function demoLedger(limit = 30): Promise<DemoLedgerRow[]> {
  const { data } = await supabase.from("demo_ledger").select("*").order("id", { ascending: false }).limit(limit);
  return (data ?? []) as DemoLedgerRow[];
}
