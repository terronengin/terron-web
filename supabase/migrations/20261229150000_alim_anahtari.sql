-- =====================================================================================
-- Rev.02 / istem 04 — gerçek parayla ALIM'ı kapatan anahtar (29 Aralık 2026, sahibin kararı)
-- =====================================================================================
-- Hukuki model ve güvenlik onayı tamamlanana kadar yeni alım yapılamaz.
-- Satış, çekim ve bakiye görüntüleme bu dosyadan etkilenmez.
--
-- Açmak için (yalnızca yetkili karar sonrası):
--   UPDATE public.terron_ayarlar SET acik = true, guncellendi = now() WHERE anahtar = 'alim';
--
-- NOT: terron__buy_one, canlıdaki tanımı okunarak başına tek bir kontrol eklenir (gövdenin
-- kalanı aynen korunur). Faz 2 dosyası yeniden çalıştırılırsa bu kontrol silinir; o durumda
-- bu dosyayı da yeniden çalıştırın.
-- =====================================================================================

CREATE TABLE IF NOT EXISTS public.terron_ayarlar (
  anahtar text PRIMARY KEY,
  acik boolean NOT NULL,
  aciklama text,
  guncellendi timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.terron_ayarlar ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.terron_ayarlar FROM PUBLIC, anon, authenticated;

INSERT INTO public.terron_ayarlar (anahtar, acik, aciklama)
VALUES ('alim', false, 'Gerçek parayla yeni alım. Hukuk ve güvenlik onayı olmadan açılmaz (Rev.02/04).')
ON CONFLICT (anahtar) DO UPDATE SET acik = false, aciklama = EXCLUDED.aciklama, guncellendi = now();

CREATE OR REPLACE FUNCTION public.terron_islem_acik(p_anahtar text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT acik FROM public.terron_ayarlar WHERE anahtar = p_anahtar), false);
$$;
REVOKE ALL ON FUNCTION public.terron_islem_acik(text) FROM PUBLIC, anon, authenticated;

-- Alım fonksiyonunun başına kontrol ekle (tek ve sepet alımı ikisi de terron__buy_one'dan geçer).
DO $do$
DECLARE
  d text;
BEGIN
  d := pg_get_functiondef('public.terron__buy_one(uuid,uuid,numeric)'::regprocedure);
  IF position('terron_islem_acik' IN d) = 0 THEN
    d := regexp_replace(
      d,
      E'BEGIN\\n',
      E'BEGIN\n  IF NOT public.terron_islem_acik(''alim'') THEN\n    RAISE EXCEPTION ''Satın alma şu an kapalı. Gerçek parayla işlemler, hukuki ve güvenlik onayları tamamlanınca açılacak.'' USING ERRCODE = ''P0001'';\n  END IF;\n'
    );
    EXECUTE d;
  END IF;
END
$do$;
