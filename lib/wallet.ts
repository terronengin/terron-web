import { supabase } from "./supabaseClient";

/**
 * Cüzdan bakiyesini getirir. TopBar ve Profil sayfası ortak kullanır.
 * Cüzdan yeni üyelikte veritabanı tarafından 0 ₺ ile açılır; istemci cüzdan oluşturamaz/yazamaz.
 */
export async function ensureAndLoadWallet(): Promise<number | null> {
  const { data: sessionRes } = await supabase.auth.getSession();
  const user = sessionRes.session?.user;
  if (!user) return null;

  const { data: w, error: wErr } = await supabase
    .from("wallets")
    .select("user_id,balance")
    .eq("user_id", user.id)
    .maybeSingle();
  if (wErr) {
    console.warn("[wallet] select error:", wErr);
    return null;
  }
  return w?.balance != null ? Number(w.balance) : 0;
}

/** Alım/satış sonrası üst çubuktaki bakiyenin hemen yenilenmesi için. */
export const WALLET_CHANGED_EVENT = "terron:wallet:changed";
export function notifyWalletChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WALLET_CHANGED_EVENT));
}

export function formatTRY(n: number): string {
  return new Intl.NumberFormat("tr-TR").format(Math.round(n));
}
