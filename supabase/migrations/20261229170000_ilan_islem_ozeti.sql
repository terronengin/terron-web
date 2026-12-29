-- =====================================================================================
-- Rev.02 / istem 19–20 — Arsa Terminali için gerçekleşen işlem özeti (herkese açık, toplu)
-- =====================================================================================
-- * Yalnızca GERÇEKLEŞMİŞ kayıtlardan: alım = platform_revenue 'buy_fee', satış = sold_positions.
--   Bekleyen/iptal emir yoktur, dahil edilmez.
-- * Kişi bilgisi dönmez (kullanıcı kimliği, e-posta yok); yalnızca adet, tutar, tarih.
-- * SİMÜLASYON (is_real = false) ilanlar için işlem verisi dönmez: örnek ilanlardaki kayıtlar
--   doğrulanmış gerçek hacim değildir.
-- =====================================================================================
CREATE OR REPLACE FUNCTION public.terron_ilan_islem_ozeti(p_property_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  prop public.properties%ROWTYPE;
BEGIN
  SELECT * INTO prop FROM public.properties WHERE id = p_property_id AND is_visible AND listing_status IN ('approved', 'active');
  IF NOT FOUND THEN RETURN jsonb_build_object('bulunamadi', true); END IF;
  IF prop.is_real IS DISTINCT FROM true THEN RETURN jsonb_build_object('simulasyon', true); END IF;

  RETURN jsonb_build_object(
    'simulasyon', false,
    'alim_adet', (SELECT count(*) FROM public.platform_revenue WHERE property_id = prop.id AND type = 'buy_fee'),
    'alim_tl', (SELECT COALESCE(sum(gross_amount), 0) FROM public.platform_revenue WHERE property_id = prop.id AND type = 'buy_fee'),
    'son_alim', (SELECT max(created_at) FROM public.platform_revenue WHERE property_id = prop.id AND type = 'buy_fee'),
    'satis_adet', (SELECT count(*) FROM public.sold_positions WHERE property_id = prop.id),
    'satis_m2', (SELECT COALESCE(sum(m2), 0) FROM public.sold_positions WHERE property_id = prop.id),
    'satis_tl', (SELECT COALESCE(sum(sell_gross), 0) FROM public.sold_positions WHERE property_id = prop.id),
    'son_satis', (SELECT max(sold_at) FROM public.sold_positions WHERE property_id = prop.id),
    'gunluk', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('gun', g.gun, 'tl', g.tl, 'adet', g.adet) ORDER BY g.gun)
      FROM (
        SELECT date_trunc('day', created_at)::date AS gun, sum(gross_amount) AS tl, count(*) AS adet
        FROM public.platform_revenue
        WHERE property_id = prop.id AND type = 'buy_fee' AND created_at > now() - interval '400 days'
        GROUP BY 1
      ) g
    ), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.terron_ilan_islem_ozeti(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.terron_ilan_islem_ozeti(uuid) TO anon, authenticated;
