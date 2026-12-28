-- =====================================================================================
-- YEDEK — canlı veritabanı açıldıktan hemen sonra, herhangi bir değişiklikten ÖNCE
-- =====================================================================================
-- Para ile ilgili tabloların birebir kopyasını ayrı bir şemaya alır. Hiçbir şeyi silmez.
-- Bu şemaya uygulama erişemez (yalnız veritabanı sahibi).
-- =====================================================================================

BEGIN;
CREATE SCHEMA IF NOT EXISTS yedek_20261229;
REVOKE ALL ON SCHEMA yedek_20261229 FROM PUBLIC, anon, authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['wallets','positions','properties','platform_revenue','sold_positions',
                           'withdrawal_requests','profiles','property_inquiries','property_reservations','site_config']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL AND to_regclass('yedek_20261229.' || t) IS NULL THEN
      EXECUTE format('CREATE TABLE yedek_20261229.%I AS TABLE public.%I', t, t);
    END IF;
  END LOOP;
END $$;

-- Politikaların metni de saklansın (geri dönmek gerekirse)
CREATE TABLE IF NOT EXISTS yedek_20261229.politikalar AS
  SELECT * FROM pg_policies WHERE schemaname = 'public';
COMMIT;

SELECT table_name, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM yedek_20261229.%I', table_name), false, true, '')))[1]::text AS satir
FROM information_schema.tables WHERE table_schema = 'yedek_20261229' ORDER BY 1;
