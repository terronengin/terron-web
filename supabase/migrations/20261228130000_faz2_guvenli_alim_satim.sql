-- =====================================================================================
-- FAZ 2 — GÜVENLİ ALIM / SATIM (tek transaction, satır kilidi, sunucuda fiyat, hesap defteri)
-- =====================================================================================
-- Önkoşul: 20261228120000_faz1_rls_lockdown.sql (istemci para/stok tablolarına yazamaz).
--
-- Bu migration'dan sonra para hareketi YALNIZCA şu fonksiyonlarla olur:
--   * terron_buy_property(property_id, m2, max_total)  — tek arsa alımı (giriş yapan kullanıcı)
--   * terron_buy_cart(items jsonb)                      — sepet; hepsi ya olur ya hiçbiri
--   * terron_sell_position(position_id, min_net)        — pozisyonu kapat (giriş yapan kullanıcı)
--   * terron_admin_adjust_balance(...)                  — yalnız sunucu (service role), admin API'si
-- Her hareket `wallet_ledger` tablosuna silinemez bir satır olarak yazılır.
--
-- Fiyat istemciden ALINMAZ: lib/propertySalePrice.ts → getTerronSalePricePerM2 ile aynı formül
-- (area verisi olmayan ilanlar için) burada, kilitli satır üzerinden hesaplanır.
-- `max_total` / `min_net`: istemcinin ekranda gördüğü tutar; fiyat aleyhe değiştiyse işlem reddedilir.
-- =====================================================================================

BEGIN;

-- 0) Canlı veritabanında bu sütun yoktu (elle kurulmuş şema). Varsayılan "görünür": davranış değişmez;
--    gerektiğinde ilan bazında alımı durdurmak için kullanılır.
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS is_visible boolean NOT NULL DEFAULT true;

-- 1) Bakiye asla eksiye düşemez.
ALTER TABLE public.wallets DROP CONSTRAINT IF EXISTS wallets_balance_nonnegative;
ALTER TABLE public.wallets ADD CONSTRAINT wallets_balance_nonnegative CHECK (balance >= 0);

-- 2) Hesap defteri: her kuruşun nereden geldiği. Yalnız ekleme yapılır.
CREATE TABLE IF NOT EXISTS public.wallet_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  delta numeric NOT NULL,
  balance_after numeric NOT NULL CHECK (balance_after >= 0),
  kind text NOT NULL CHECK (kind IN ('buy', 'sell', 'admin_credit', 'admin_debit', 'opening_balance')),
  property_id uuid,
  position_id uuid,
  actor_id uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user_created ON public.wallet_ledger (user_id, created_at DESC);

ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.wallet_ledger FROM anon, authenticated;
DROP POLICY IF EXISTS wallet_ledger_select_own ON public.wallet_ledger;
CREATE POLICY wallet_ledger_select_own ON public.wallet_ledger FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.terron_is_admin());

-- Defter değiştirilemez / silinemez (service role dahil).
CREATE OR REPLACE FUNCTION public.terron_ledger_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'wallet_ledger kayıtları değiştirilemez veya silinemez';
END;
$$;
DROP TRIGGER IF EXISTS trg_wallet_ledger_immutable ON public.wallet_ledger;
CREATE TRIGGER trg_wallet_ledger_immutable BEFORE UPDATE OR DELETE ON public.wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION public.terron_ledger_immutable();

-- NOT: Mevcut bakiyelerin deftere "açılış bakiyesi" olarak yazılması BU dosyada YOK.
-- Canlıda bakiyelerin bir kısmı bedava verilmiş sahte bakiye olabilir; önce gerçek havalelerle
-- mutabakat yapılmalı, sonra supabase/ops/03_acilis_bakiyeleri.sql çalıştırılmalı.

-- 3) Fiyat: getTerronSalePricePerM2 (lib/propertySalePrice.ts) ile birebir.
CREATE OR REPLACE FUNCTION public.terron_sale_price_per_m2(p public.properties)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE
  total numeric := GREATEST(1, COALESCE(p.total_area_m2, 1));
  avail numeric;
  sold numeric;
  dev01 numeric := LEAST(1, GREATEST(0, COALESCE(p.development_score, 50) / 100.0));
  trend01 numeric := LEAST(1, GREATEST(0, (COALESCE(p.last_30d_change, 0) + 12) / 24.0));
  pressure numeric;
  base numeric := COALESCE(NULLIF(p.price_per_m2, 0), 1);
  low_penalty numeric := 1;
BEGIN
  avail := CASE WHEN p.available_m2 IS NOT NULL THEN GREATEST(0, p.available_m2)
                ELSE GREATEST(0, COALESCE(p.total_area_m2, 0) - COALESCE(p.sold_m2, 0)) END;
  sold := CASE WHEN p.sold_m2 IS NOT NULL THEN GREATEST(0, p.sold_m2)
               ELSE GREATEST(0, COALESCE(p.total_area_m2, 0) - avail) END;
  pressure := LEAST(1, GREATEST(0, (sold / total) * 0.65 + dev01 * 0.22 + trend01 * 0.13));
  IF pressure < 0.22 THEN low_penalty := 1 - (0.22 - pressure) * 0.1; END IF;
  RETURN GREATEST(1, base * (1 + pressure * 0.16) * low_penalty);
END;
$$;

-- 4) İç fonksiyon: tek kalem alım. Çağıran transaction'ı içinde çalışır; hata = tümü geri alınır.
CREATE OR REPLACE FUNCTION public.terron__buy_one(p_user uuid, p_property_id uuid, p_m2 numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  prop public.properties%ROWTYPE;
  bal numeric;
  avail numeric;
  min_buy numeric;
  max_buy numeric;
  px numeric;
  gross numeric;
  fee numeric;
  total numeric;
  pos_id uuid;
BEGIN
  IF p_m2 IS NULL OR p_m2 <= 0 OR p_m2 > 1e9 THEN
    RAISE EXCEPTION 'Geçersiz m² miktarı' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO prop FROM public.properties WHERE id = p_property_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'İlan bulunamadı' USING ERRCODE = 'P0001'; END IF;
  IF prop.listing_status NOT IN ('approved', 'active') OR prop.is_visible = false THEN
    RAISE EXCEPTION 'Bu ilan satışa açık değil' USING ERRCODE = 'P0001';
  END IF;

  avail := CASE WHEN prop.available_m2 IS NOT NULL THEN GREATEST(0, prop.available_m2)
                ELSE GREATEST(0, COALESCE(prop.total_area_m2, 0) - COALESCE(prop.sold_m2, 0)) END;
  min_buy := GREATEST(1, COALESCE(prop.min_buy_m2, 1));
  max_buy := COALESCE(prop.max_buy_m2, avail);
  IF p_m2 < min_buy THEN RAISE EXCEPTION 'Minimum alım % m²', min_buy USING ERRCODE = 'P0001'; END IF;
  IF p_m2 > avail THEN RAISE EXCEPTION 'Bu arsada sadece % m² kaldı', avail USING ERRCODE = 'P0001'; END IF;
  IF p_m2 > max_buy THEN RAISE EXCEPTION 'Tek seferde en fazla % m² alınabilir', max_buy USING ERRCODE = 'P0001'; END IF;

  px := public.terron_sale_price_per_m2(prop);
  gross := round(px * p_m2);
  fee := round(gross * 0.005);
  total := gross + fee;

  SELECT balance INTO bal FROM public.wallets WHERE user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cüzdan bulunamadı' USING ERRCODE = 'P0001'; END IF;
  IF bal < total THEN
    RAISE EXCEPTION 'Yetersiz bakiye (gereken ₺%, bakiye ₺%)', total, bal USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.properties
     SET available_m2 = avail - p_m2,
         sold_m2 = COALESCE(sold_m2, 0) + p_m2,
         updated_at = now()
   WHERE id = prop.id;

  UPDATE public.wallets SET balance = balance - total WHERE user_id = p_user;

  INSERT INTO public.positions (user_id, property_id, m2, total_paid, entry_price_m2, amount, entry_price, units)
  VALUES (p_user, prop.id, p_m2, total, px, total, px, p_m2)
  RETURNING id INTO pos_id;

  INSERT INTO public.platform_revenue (user_id, property_id, type, gross_amount, fee_rate, fee_amount)
  VALUES (p_user, prop.id, 'buy_fee', gross, 0.005, fee);

  INSERT INTO public.wallet_ledger (user_id, delta, balance_after, kind, property_id, position_id, actor_id)
  VALUES (p_user, -total, bal - total, 'buy', prop.id, pos_id, p_user);

  RETURN jsonb_build_object(
    'position_id', pos_id, 'property_id', prop.id, 'm2', p_m2,
    'price_per_m2', px, 'gross', gross, 'fee', fee, 'total_paid', total,
    'balance', bal - total
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.terron__buy_one(uuid, uuid, numeric) FROM PUBLIC, anon, authenticated;

-- 5) Tek arsa alımı (istemci bunu çağırır).
CREATE OR REPLACE FUNCTION public.terron_buy_property(p_property_id uuid, p_m2 numeric, p_max_total numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  res jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli' USING ERRCODE = '28000'; END IF;
  res := public.terron__buy_one(uid, p_property_id, p_m2);
  IF p_max_total IS NOT NULL AND (res->>'total_paid')::numeric > p_max_total THEN
    RAISE EXCEPTION 'Fiyat değişti: yeni tutar ₺%. Lütfen tekrar deneyin.', res->>'total_paid' USING ERRCODE = 'P0001';
  END IF;
  RETURN res;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.terron_buy_property(uuid, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.terron_buy_property(uuid, numeric, numeric) TO authenticated;

-- 6) Sepet: [{"property_id": "...", "m2": 10}, ...]; hepsi ya olur ya hiçbiri.
CREATE OR REPLACE FUNCTION public.terron_buy_cart(p_items jsonb, p_max_total numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  it jsonb;
  res jsonb;
  results jsonb := '[]'::jsonb;
  grand numeric := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli' USING ERRCODE = '28000'; END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'Sepet geçersiz' USING ERRCODE = 'P0001';
  END IF;
  FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    res := public.terron__buy_one(uid, (it->>'property_id')::uuid, (it->>'m2')::numeric);
    grand := grand + (res->>'total_paid')::numeric;
    results := results || jsonb_build_array(res);
  END LOOP;
  IF p_max_total IS NOT NULL AND grand > p_max_total THEN
    RAISE EXCEPTION 'Fiyat değişti: yeni sepet tutarı ₺%. Lütfen tekrar deneyin.', grand USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('items', results, 'total_paid', grand,
    'balance', (SELECT balance FROM public.wallets WHERE user_id = uid));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.terron_buy_cart(jsonb, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.terron_buy_cart(jsonb, numeric) TO authenticated;

-- 7) Satış: pozisyonun tamamını kapatır.
CREATE OR REPLACE FUNCTION public.terron_sell_position(p_position_id uuid, p_min_net numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  pos public.positions%ROWTYPE;
  prop public.properties%ROWTYPE;
  sim public.properties%ROWTYPE;
  bal numeric;
  px numeric;
  gross numeric;
  fee numeric;
  net numeric;
  entry_gross numeric;
  profit numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli' USING ERRCODE = '28000'; END IF;

  SELECT * INTO pos FROM public.positions WHERE id = p_position_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pozisyon bulunamadı' USING ERRCODE = 'P0001'; END IF;
  IF pos.m2 IS NULL OR pos.m2 <= 0 THEN RAISE EXCEPTION 'Geçersiz m²' USING ERRCODE = 'P0001'; END IF;

  SELECT * INTO prop FROM public.properties WHERE id = pos.property_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'İlan bulunamadı' USING ERRCODE = 'P0001'; END IF;

  -- Satış fiyatı, satılan m² arsaya GERİ DÖNDÜKTEN SONRAKİ duruma göre hesaplanır.
  -- Aksi halde kişi kendi büyük alımının yarattığı talep primini anında satıp kâra
  -- çevirebiliyordu (test: 500 m² al-sat = +101.773 ₺). Başkalarının alımlarıyla oluşan
  -- fiyat artışı korunur.
  sim := prop;
  sim.available_m2 := COALESCE(prop.available_m2, 0) + pos.m2;
  sim.sold_m2 := GREATEST(0, COALESCE(prop.sold_m2, 0) - pos.m2);
  px := public.terron_sale_price_per_m2(sim);
  gross := round(px * pos.m2);
  fee := round(gross * 0.01);
  net := gross - fee;
  IF p_min_net IS NOT NULL AND net < p_min_net THEN
    RAISE EXCEPTION 'Fiyat değişti: yeni net tutar ₺%. Lütfen tekrar deneyin.', net USING ERRCODE = 'P0001';
  END IF;

  SELECT balance INTO bal FROM public.wallets WHERE user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cüzdan bulunamadı' USING ERRCODE = 'P0001'; END IF;

  UPDATE public.properties
     SET available_m2 = COALESCE(available_m2, 0) + pos.m2,
         sold_m2 = GREATEST(0, COALESCE(sold_m2, 0) - pos.m2),
         updated_at = now()
   WHERE id = prop.id;

  UPDATE public.wallets SET balance = balance + net WHERE user_id = uid;

  INSERT INTO public.platform_revenue (user_id, property_id, type, gross_amount, fee_rate, fee_amount)
  VALUES (uid, prop.id, 'sell_fee', gross, 0.01, fee);

  entry_gross := round(COALESCE(pos.total_paid, 0) / 1.005);
  profit := gross - entry_gross;
  INSERT INTO public.sold_positions (user_id, property_id, property_title, city, m2, total_paid,
    sell_gross, sell_fee, sell_net, profit_try, profit_pct)
  VALUES (uid, prop.id, prop.title, prop.city, pos.m2, COALESCE(pos.total_paid, 0), gross, fee, net, profit,
    CASE WHEN entry_gross > 0 THEN profit / entry_gross * 100 ELSE 0 END);

  INSERT INTO public.wallet_ledger (user_id, delta, balance_after, kind, property_id, position_id, actor_id)
  VALUES (uid, net, bal + net, 'sell', prop.id, pos.id, uid);

  DELETE FROM public.positions WHERE id = pos.id;

  RETURN jsonb_build_object('netProceeds', net, 'sellFee', fee, 'grossSaleValue', gross,
    'price_per_m2', px, 'balance', bal + net);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.terron_sell_position(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.terron_sell_position(uuid, numeric) TO authenticated;

-- 8) Admin bakiye düzeltmesi (havale onayı vb.). Yalnız sunucu (service role) çağırır;
--    API rotası çağıranın admin olduğunu doğrular ve p_actor olarak geçirir.
CREATE OR REPLACE FUNCTION public.terron_admin_adjust_balance(p_user uuid, p_delta numeric, p_actor uuid, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  bal numeric;
BEGIN
  IF p_delta IS NULL OR p_delta = 0 OR abs(p_delta) > 1e12 THEN
    RAISE EXCEPTION 'Geçersiz tutar' USING ERRCODE = 'P0001';
  END IF;
  IF p_actor IS NULL THEN RAISE EXCEPTION 'İşlemi yapan admin belirtilmeli' USING ERRCODE = 'P0001'; END IF;
  IF coalesce(trim(p_note), '') = '' THEN
    RAISE EXCEPTION 'Açıklama zorunlu (ör. havale dekont no)' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.wallets (user_id, balance) VALUES (p_user, 0) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance INTO bal FROM public.wallets WHERE user_id = p_user FOR UPDATE;
  IF bal + p_delta < 0 THEN RAISE EXCEPTION 'Bakiye bu tutarı karşılamıyor' USING ERRCODE = 'P0001'; END IF;

  UPDATE public.wallets SET balance = balance + p_delta WHERE user_id = p_user;
  INSERT INTO public.wallet_ledger (user_id, delta, balance_after, kind, actor_id, note)
  VALUES (p_user, p_delta, bal + p_delta, CASE WHEN p_delta > 0 THEN 'admin_credit' ELSE 'admin_debit' END, p_actor, p_note);

  RETURN jsonb_build_object('balance', bal + p_delta, 'delta', p_delta);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.terron_admin_adjust_balance(uuid, numeric, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.terron_admin_adjust_balance(uuid, numeric, uuid, text) TO service_role;

-- İç yardımcıların da yalnız sunucu tarafından çağrılabilmesi.
REVOKE EXECUTE ON FUNCTION public.terron_sale_price_per_m2(public.properties) FROM anon;
REVOKE EXECUTE ON FUNCTION public.terron_ledger_immutable() FROM PUBLIC, anon, authenticated;

COMMIT;
