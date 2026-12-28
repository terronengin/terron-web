import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * FAZ 1 ACİL DURDURMA: Para çekme talepleri, bakiye hesapları güvenli hale gelene kadar
 * (Faz 2: sunucu tarafı işlemler + defter tablosu) kapalıdır. Eski kod git geçmişindedir.
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Para çekme talepleri geçici olarak durduruldu. Lütfen destek ile iletişime geçin." },
    { status: 403 }
  );
}
