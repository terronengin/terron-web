/**
 * Yönetici e-postaları.
 * Asıl yetki veritabanındadır: public.terron_admins tablosu + terron_is_admin() (RLS/RPC bunu kullanır).
 * Buradaki liste yalnızca arayüzde "Admin paneli" düğmesini göstermek ve admin API'lerinde ilk kontrol içindir.
 * E-postalar koda yazılmaz; ortam değişkeninden gelir: NEXT_PUBLIC_ADMIN_EMAILS="a@x.com,b@y.com"
 * (yerelde .env.local, canlıda Vercel ayarları).
 */
export const ADMIN_EMAIL = "admin@terron.com";

const ADMIN_EMAILS = new Set(
  [ADMIN_EMAIL, ...String(process.env.NEXT_PUBLIC_ADMIN_EMAILS || "").split(",")]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

export function isAdminEmail(email?: string | null) {
  return ADMIN_EMAILS.has(String(email || "").trim().toLowerCase());
}
