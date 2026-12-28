import { NextResponse } from "next/server";
import { createClient, type User } from "@supabase/supabase-js";

/**
 * İstekteki "Authorization: Bearer <token>" başlığını Supabase ile doğrular.
 * Başarılıysa { user } döner; değilse istemciye gönderilecek hazır bir hata yanıtı döner.
 */
export async function requireUser(
  req: Request
): Promise<{ user: User; response?: undefined } | { user?: undefined; response: NextResponse }> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return { response: NextResponse.json({ ok: false, error: "Supabase yapılandırması eksik" }, { status: 500 }) };
  }

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { response: NextResponse.json({ ok: false, error: "Yetki gerekli" }, { status: 401 }) };
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
    error,
  } = await authClient.auth.getUser(token);
  if (error || !user?.id) {
    return { response: NextResponse.json({ ok: false, error: "Oturum geçersiz" }, { status: 401 }) };
  }
  return { user };
}
