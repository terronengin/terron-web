import { supabase } from "./supabaseClient";
import { notifyWalletChanged } from "./wallet";
import { calculateSimpleBuyQuoteTRY, calculateSimpleBuyQuoteFromGrossTRY } from "./sim/realEstatePrice";
import { getTerronSalePricePerM2 } from "./propertySalePrice";
import type { PropertyRow } from "./terron/propertyRow";

function getPropertyAvailableM2(p: PropertyRow): number {
  const total = Number(p.total_area_m2 ?? 0);
  const available = p.available_m2 != null ? Number(p.available_m2) : Math.max(0, total - Number(p.sold_m2 ?? 0));
  return Math.max(0, available);
}

export type BuyQuoteInput = { property: PropertyRow; m2: number; budgetGross: number; userId: string };

/** Dashboard'daki getActiveBuyQuoteForAction ile birebir aynı mantık: brüt TL girilmişse brüt tabanlı, değilse m² tabanlı teklif. */
export function getActiveBuyQuote({ property, m2, budgetGross, userId }: BuyQuoteInput) {
  const salePx = getTerronSalePricePerM2(property, userId);
  const totalParcel = Math.max(1, Number(property.total_area_m2 ?? 1));
  const gb = Math.round(budgetGross);
  if (gb > 0) {
    const quote = calculateSimpleBuyQuoteFromGrossTRY(salePx, gb, { totalParcelM2: totalParcel });
    return { quote, effectiveM2: Number(quote.impliedM2 ?? 0) };
  }
  const rawM2 = Math.max(0, Number(m2) || 0);
  const quote = calculateSimpleBuyQuoteTRY(salePx, rawM2, { totalParcelM2: totalParcel });
  return { quote, effectiveM2: rawM2 };
}

export type BuyResult =
  | { ok: true; m2: number; totalPaid: number; newBalance: number; positionId: string }
  | { ok: false; error: string };

/** Supabase RPC hata nesnesinden kullanıcıya gösterilecek kısa metin. */
function rpcErrorText(err: { message?: string } | null | undefined): string {
  const m = String(err?.message ?? "").trim();
  return m || "İşlem tamamlanamadı.";
}

type RpcBuyResult = {
  position_id: string;
  property_id: string;
  m2: number | string;
  price_per_m2: number | string;
  total_paid: number | string;
  balance: number | string;
};

/**
 * Sunucudaki güvenli alım fonksiyonu (Faz 2): fiyat, stok, bakiye, pozisyon, komisyon ve
 * hesap defteri tek transaction'da, satırlar kilitlenerek işlenir. İstemci yalnız ilan ve m² gönderir.
 * `maxTotal`: ekranda gösterilen toplam; sunucuda fiyat bundan yüksek çıkarsa işlem reddedilir.
 */
export async function rpcBuyProperty(propertyId: string, m2: number, maxTotal: number | null) {
  const { data, error } = await supabase.rpc("terron_buy_property", {
    p_property_id: propertyId,
    p_m2: m2,
    p_max_total: maxTotal != null && Number.isFinite(maxTotal) ? maxTotal : null,
  });
  if (error) return { ok: false as const, error: rpcErrorText(error) };
  notifyWalletChanged();
  return { ok: true as const, result: data as RpcBuyResult };
}

/** Sepet alımı: kalemlerin hepsi ya birlikte gerçekleşir ya hiçbiri. */
export async function rpcBuyCart(items: Array<{ propertyId: string; m2: number }>, maxTotal: number | null) {
  const { data, error } = await supabase.rpc("terron_buy_cart", {
    p_items: items.map((it) => ({ property_id: it.propertyId, m2: it.m2 })),
    p_max_total: maxTotal != null && Number.isFinite(maxTotal) ? maxTotal : null,
  });
  if (error) return { ok: false as const, error: rpcErrorText(error) };
  notifyWalletChanged();
  const r = data as { items: RpcBuyResult[]; total_paid: number | string; balance: number | string };
  return { ok: true as const, items: r.items ?? [], totalPaid: Number(r.total_paid ?? 0), balance: Number(r.balance ?? 0) };
}

/** Fiyat yuvarlama farkları için tolerans (₺). Sunucu fiyatı ekrandakinden bundan fazla yüksekse işlem reddedilir. */
export const PRICE_TOLERANCE_TRY = 2;

/**
 * Tek bir arsa için doğrudan (sepetsiz) satın alma. Ön kontroller yalnız kullanıcıya hızlı
 * geri bildirim içindir; asıl kontrol sunucudaki `terron_buy_property` fonksiyonundadır.
 */
export async function executePropertyBuy({
  property,
  m2,
  budgetGross,
  userId,
}: BuyQuoteInput): Promise<BuyResult> {
  const { quote, effectiveM2 } = getActiveBuyQuote({ property, m2, budgetGross, userId });
  if (!Number.isFinite(effectiveM2) || effectiveM2 <= 0) {
    return { ok: false, error: "m² miktarı geçersiz." };
  }

  const available = getPropertyAvailableM2(property);
  const minBuy = Math.max(1, Number(property.min_buy_m2 ?? 1));
  const maxBuy = Number(property.max_buy_m2 ?? available);
  if (effectiveM2 < minBuy) return { ok: false, error: `Minimum alım ${minBuy.toLocaleString("tr-TR")} m²` };
  if (effectiveM2 > available)
    return { ok: false, error: `Bu arsada sadece ${available.toLocaleString("tr-TR")} m² kaldı.` };
  if (Number.isFinite(maxBuy) && effectiveM2 > maxBuy)
    return { ok: false, error: `Bu arsa için tek seferde maksimum ${maxBuy.toLocaleString("tr-TR")} m² alabilirsiniz.` };

  const res = await rpcBuyProperty(property.id, effectiveM2, quote.totalCost + PRICE_TOLERANCE_TRY);
  if (!res.ok) return { ok: false, error: res.error };

  return {
    ok: true,
    m2: Number(res.result.m2),
    totalPaid: Number(res.result.total_paid),
    newBalance: Number(res.result.balance),
    positionId: String(res.result.position_id ?? ""),
  };
}