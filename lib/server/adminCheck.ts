import { createClient } from "@supabase/supabase-js";
import { getServiceRoleKey } from "./supabaseServiceRole";

/**
 * Sunucu tarafı asıl yönetici kontrolü: hesap kimliği public.terron_admins tablosunda mı?
 * (E-posta metni tek başına yetmez; veritabanındaki terron_is_admin() ile aynı kural.)
 */
export async function isAdminUserId(userId?: string | null): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getServiceRoleKey();
  if (!url || !key || !userId) return false;
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.from("terron_admins").select("user_id").eq("user_id", userId).maybeSingle();
  return !error && !!data;
}
