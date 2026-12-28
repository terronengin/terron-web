import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function bad(msg: string, status = 400) {
  return NextResponse.json({ ok: false, error: msg }, { status });
}

/**
 * Portföy satışı (Faz 2).
 * Tüm iş tek bir Postgres fonksiyonunda yapılır: `terron_sell_position`
 * (satır kilidi + tek transaction + sunucuda fiyat + hesap defteri kaydı).
 * Fonksiyon kullanıcının kendi oturumuyla çağrılır; `auth.uid()` yalnız kendi pozisyonunu satar.
 * `minNet`: ekranda gösterilen net tutar; fiyat aleyhe değiştiyse satış reddedilir.
 */
export async function POST(req: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return bad("Supabase yapılandırması eksik", 500);

  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return bad("Yetki gerekli", 401);

  let body: { positionId?: string; minNet?: number };
  try {
    body = await req.json();
  } catch {
    return bad("Geçersiz istek gövdesi", 400);
  }
  const positionId = String(body.positionId ?? "").trim();
  if (!positionId) return bad("positionId gerekli", 400);
  const minNet = Number(body.minNet);

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data, error } = await userClient.rpc("terron_sell_position", {
    p_position_id: positionId,
    p_min_net: Number.isFinite(minNet) && minNet > 0 ? minNet : null,
  });

  if (error) {
    const status = error.code === "28000" || /JWT/i.test(error.message) ? 401 : 400;
    return bad(error.message, status);
  }

  const r = (data ?? {}) as { netProceeds?: number; sellFee?: number; grossSaleValue?: number; balance?: number };
  return NextResponse.json({
    ok: true,
    netProceeds: Number(r.netProceeds ?? 0),
    sellFee: Number(r.sellFee ?? 0),
    grossSaleValue: Number(r.grossSaleValue ?? 0),
    balance: Number(r.balance ?? 0),
  });
}
