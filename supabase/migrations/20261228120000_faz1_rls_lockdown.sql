-- =====================================================================================
-- FAZ 1 ACİL DURDURMA — para ve stok tablolarında istemci yazmasını kapat (RLS)
-- =====================================================================================
-- Sorun: Tarayıcıdaki kod (anon anahtar + kullanıcı oturumu) `wallets`, `properties` ve
-- `positions` tablolarını doğrudan güncelliyordu (lib/buyFlow.ts, app/dashboard/page.tsx).
-- Yani herhangi bir kullanıcı tarayıcı konsolundan kendi bakiyesini istediği sayıya
-- çekebilir, sahte pozisyon ekleyip /api/portfolio/sell ile "satarak" bakiye üretebilirdi.
--
-- Bu migration'dan sonra:
--   * wallets          : kullanıcı yalnız KENDİ satırını OKUR. Yazma yalnız servis rolü (API).
--   * positions        : kullanıcı yalnız KENDİ satırlarını OKUR. Yazma yalnız servis rolü.
--   * properties       : herkes OKUR (harita/market için, eski davranış). Yazma yalnız servis
--                        rolü ve admin hesabı (admin paneli ilan onayı istemciden yapıyor).
--   * platform_revenue : RLS açık; yalnız admin okur. Yazma yalnız servis rolü.
--   * Admin hesabı (lib/admin/isAdmin.ts ile aynı e-posta) admin paneli için hepsini okuyabilir.
--   * Yeni kayıt olan her kullanıcıya otomatik 0 ₺ bakiyeli cüzdan açılır (trigger).
--
-- !!! BİLEREK KIRILAN ŞEY: İstemciden yapılan SATIN ALMA artık çalışmaz (cüzdan/stok/pozisyon
-- yazımı reddedilir). Satın almayı sunucuya taşımak (Postgres fonksiyonu + transaction +
-- satır kilidi + defter tablosu) Faz 2'dir. Faz 2 hazır olana kadar satın alma kapalı kalır.
--
-- !!! Bu tablolarda canlı veritabanında elle (Supabase panelinden) oluşturulmuş politikalar
-- olabilir. Bu dosya onların HEPSİNİ siler ve yukarıdaki kurallarla değiştirir.
--
-- ÇALIŞTIRMA SIRASI: Önce TEST Supabase projesinde, sonra kullanıcı onayıyla canlıda.
-- Servis rolü (SUPABASE_SERVICE_ROLE_KEY) RLS'den etkilenmez; API rotaları çalışmaya devam eder.
-- =====================================================================================

BEGIN;

-- 0) Admin kontrolü (lib/admin/isAdmin.ts ile aynı e-posta). Faz 4'te rol tablosuna taşınmalı.
CREATE OR REPLACE FUNCTION public.terron_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', '')) = 'admin@terron.com';
$$;

-- 1) Bu dört tablodaki mevcut tüm politikaları kaldır (deterministik başlangıç).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT policyname, tablename
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('wallets', 'positions', 'properties', 'platform_revenue')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- 2) RLS'yi aç.
ALTER TABLE public.wallets          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.positions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_revenue ENABLE ROW LEVEL SECURITY;

-- 3) Tablo düzeyinde de istemci yazma yetkisini geri al (RLS'ye ek ikinci kilit).
REVOKE INSERT, UPDATE, DELETE ON public.wallets          FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.positions        FROM anon, authenticated;
REVOKE INSERT, DELETE         ON public.properties       FROM anon, authenticated;
REVOKE UPDATE                 ON public.properties       FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.platform_revenue FROM anon, authenticated;
-- Not: authenticated'ın properties UPDATE yetkisi yalnız admin politikası için duruyor;
-- RLS politikası olmayan kullanıcılar için UPDATE zaten reddedilir.

-- 4) wallets: yalnız kendi satırını oku; admin hepsini okur.
CREATE POLICY wallets_select_own ON public.wallets
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.terron_is_admin());

-- 5) positions: yalnız kendi satırlarını oku; admin hepsini okur.
CREATE POLICY positions_select_own ON public.positions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.terron_is_admin());

-- 6) properties: herkes okur (eski davranış: harita/market girişsiz de görünüyor).
CREATE POLICY properties_select_all ON public.properties
  FOR SELECT TO anon, authenticated
  USING (true);

-- Admin paneli (app/admin/page.tsx) ilan onay/doğrulama/not güncellemesini istemciden yapıyor.
CREATE POLICY properties_update_admin ON public.properties
  FOR UPDATE TO authenticated
  USING (public.terron_is_admin())
  WITH CHECK (public.terron_is_admin());

-- 7) platform_revenue: yalnız admin okur.
CREATE POLICY platform_revenue_select_admin ON public.platform_revenue
  FOR SELECT TO authenticated
  USING (public.terron_is_admin());

-- 8) Yeni kullanıcıya 0 ₺ bakiyeli cüzdan (istemci artık cüzdan oluşturamıyor).
CREATE OR REPLACE FUNCTION public.terron_create_wallet_for_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.wallets (user_id, balance)
  VALUES (NEW.id, 0)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS terron_on_auth_user_created ON auth.users;
CREATE TRIGGER terron_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.terron_create_wallet_for_new_user();

-- Cüzdanı olmayan mevcut kullanıcılar için 0 ₺ cüzdan aç (mevcut bakiyelere DOKUNMAZ).
INSERT INTO public.wallets (user_id, balance)
SELECT u.id, 0
FROM auth.users u
ON CONFLICT (user_id) DO NOTHING;

-- 9) Supabase güvenlik denetimi (terron-test'te doğrulandı): sabit search_path ve
--    trigger fonksiyonunun dışarıdan çağrılamaması. Revoke sonrası trigger çalışıyor.
ALTER FUNCTION public.terron_is_admin() SET search_path = public;
DO $$ BEGIN
  IF to_regprocedure('public.set_property_reservations_updated_at()') IS NOT NULL THEN
    ALTER FUNCTION public.set_property_reservations_updated_at() SET search_path = public;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.terron_create_wallet_for_new_user() FROM PUBLIC, anon, authenticated;

COMMIT;

-- -------------------------------------------------------------------------------------
-- GERİ ALMA (yalnız acil durumda, test projesinde denenmiş olarak):
--   ALTER TABLE public.wallets DISABLE ROW LEVEL SECURITY;   -- vb.
--   DROP TRIGGER IF EXISTS terron_on_auth_user_created ON auth.users;
-- Geri almak açıkları yeniden açar; önerilmez.
-- -------------------------------------------------------------------------------------
