-- =====================================================================================
-- FAZ 2b — MÜŞTERİ VERİSİ GİZLİLİĞİ (KVKK)
-- =====================================================================================
-- Sorun: property_inquiries ve property_reservations tablolarında `..._all_authenticated`
-- politikası USING (true) idi: giriş yapan HER kullanıcı tüm müşterilerin ad, telefon ve
-- e-postasını okuyup değiştirebiliyordu. Ayrıca anon (girişsiz) doğrudan ekleme açıktı.
--
-- Sonrası:
--   * Okuma / güncelleme yalnız admin (admin paneli: app/admin/page.tsx).
--   * Yeni kayıt yalnız sunucu API'leri üzerinden (service role):
--     app/api/property-inquiries, app/api/property-reservations.
-- =====================================================================================

BEGIN;

DROP POLICY IF EXISTS "property_inquiries_insert_anon" ON public.property_inquiries;
DROP POLICY IF EXISTS "property_inquiries_all_authenticated" ON public.property_inquiries;
DROP POLICY IF EXISTS "property_reservations_insert_anon" ON public.property_reservations;
DROP POLICY IF EXISTS "property_reservations_all_authenticated" ON public.property_reservations;
DROP POLICY IF EXISTS property_inquiries_admin_select ON public.property_inquiries;
DROP POLICY IF EXISTS property_inquiries_admin_update ON public.property_inquiries;
DROP POLICY IF EXISTS property_reservations_admin_select ON public.property_reservations;
DROP POLICY IF EXISTS property_reservations_admin_update ON public.property_reservations;

ALTER TABLE public.property_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_reservations ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, DELETE ON public.property_inquiries FROM anon, authenticated;
REVOKE INSERT, DELETE ON public.property_reservations FROM anon, authenticated;
REVOKE SELECT, UPDATE ON public.property_inquiries FROM anon;
REVOKE SELECT, UPDATE ON public.property_reservations FROM anon;

CREATE POLICY property_inquiries_admin_select ON public.property_inquiries
  FOR SELECT TO authenticated USING (public.terron_is_admin());
CREATE POLICY property_inquiries_admin_update ON public.property_inquiries
  FOR UPDATE TO authenticated USING (public.terron_is_admin()) WITH CHECK (public.terron_is_admin());
CREATE POLICY property_reservations_admin_select ON public.property_reservations
  FOR SELECT TO authenticated USING (public.terron_is_admin());
CREATE POLICY property_reservations_admin_update ON public.property_reservations
  FOR UPDATE TO authenticated USING (public.terron_is_admin()) WITH CHECK (public.terron_is_admin());

COMMIT;
