-- Canlı veritabanında RLS'si kapalı kalmış, herkesin (anon anahtarla) okuyup yazabildiği tablolar.
-- Uygulama bunları tarayıcıdan kullanmıyor; site_config yalnız sunucu (service role) API'leriyle okunur/yazılır.
-- Sonrası: RLS açık. Politika yok = istemci erişemez; service role etkilenmez.
-- district_boundaries harita verisidir: herkes OKUR, kimse yazamaz.
-- Tablo yoksa atlanır (test ve canlı şemaları farklı).

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['invites','orders','property_media','property_submissions',
                           'seller_payouts','seller_profiles','site_config','district_boundaries']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON public.%I FROM anon, authenticated', t);
    END IF;
  END LOOP;

  IF to_regclass('public.district_boundaries') IS NOT NULL THEN
    DROP POLICY IF EXISTS district_boundaries_read_all ON public.district_boundaries;
    CREATE POLICY district_boundaries_read_all ON public.district_boundaries
      FOR SELECT TO anon, authenticated USING (true);
  END IF;
END $$;
