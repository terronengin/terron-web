import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Kaldırıldı (Faz 2). Alım komisyonu artık `terron_buy_property` / `terron_buy_cart`
 * veritabanı fonksiyonlarının içinde, alımla aynı transaction'da kaydediliyor.
 * Eski rota istemcinin gönderdiği `totalPaid` değerine güveniyordu.
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Bu uç nokta kaldırıldı; komisyon alımla birlikte sunucuda kaydediliyor." },
    { status: 410 }
  );
}
