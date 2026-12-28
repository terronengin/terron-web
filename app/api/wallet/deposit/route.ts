import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * FAZ 1 ACİL DURDURMA: Bu rota eskiden hiçbir ödeme almadan bakiyeye para ekliyordu.
 * Gerçek bir ödeme sağlayıcısı (Faz 3) bağlanana kadar kapalıdır. Bakiye yalnızca
 * admin onayıyla (admin paneli) yüklenir. Eski kod git geçmişindedir.
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Para yatırma şu an yalnızca admin onayıyla yapılabiliyor." },
    { status: 403 }
  );
}
