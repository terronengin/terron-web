-- =====================================================================================
-- Rev.02 / istem 13–14 — Ücretsiz DEMO hesabı (sanal para)
-- =====================================================================================
-- İlkeler:
--  * Demo bakiyesi, pozisyonları ve kayıt defteri GERÇEK tablolardan (wallets, positions,
--    wallet_ledger, platform_revenue) tamamen ayrıdır. Hiçbir demo fonksiyonu onlara yazmaz.
--  * Demo alımı ilanın satılan/kalan m²'sini DEĞİŞTİRMEZ (gerçek hacimle karışmaz).
--  * Demo bakiyesi çekilemez, gerçek hesaba aktarılamaz: bunu yapan bir fonksiyon yoktur.
--  * İstemci tablolara doğrudan yazamaz; yalnızca aşağıdaki SECURITY DEFINER fonksiyonlar.
--  * Satış sonucu AÇIKÇA SENTETİK bir senaryodur (rastgele fiyat sapması, kısmi gerçekleşme,
--    alıcı bulunamaması). Gerçek alıcı/kullanıcı üretilmez.
-- =====================================================================================

-- Ücretler ve senaryo ayarları (tek satır, yönetici değiştirebilir)
CREATE TABLE IF NOT EXISTS public.demo_ayarlar (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  baslangic_bakiye numeric NOT NULL DEFAULT 100000,
  alim_orani numeric NOT NULL DEFAULT 0.005,
  satis_orani numeric NOT NULL DEFAULT 0.01,
  fiyat_sapma numeric NOT NULL DEFAULT 0.06,      -- satışta ±%6'ya kadar sentetik fiyat hareketi
  alici_yok_olasilik numeric NOT NULL DEFAULT 0.10,
  kismi_olasilik numeric NOT NULL DEFAULT 0.20
);
INSERT INTO public.demo_ayarlar (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.demo_wallets (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  balance numeric NOT NULL CHECK (balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  reset_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.demo_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES public.properties (id) ON DELETE CASCADE,
  m2 numeric NOT NULL CHECK (m2 > 0),
  total_paid numeric NOT NULL CHECK (total_paid >= 0),
  entry_price_m2 numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS demo_positions_user_idx ON public.demo_positions (user_id);

CREATE TABLE IF NOT EXISTS public.demo_ledger (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('start', 'buy', 'sell', 'sell_partial', 'sell_no_buyer', 'reset')),
  delta numeric NOT NULL DEFAULT 0,
  balance_after numeric NOT NULL,
  property_id uuid,
  m2 numeric,
  price_per_m2 numeric,
  fee numeric,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS demo_ledger_user_idx ON public.demo_ledger (user_id, created_at DESC);

ALTER TABLE public.demo_ayarlar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.demo_ayarlar, public.demo_wallets, public.demo_positions, public.demo_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.demo_wallets, public.demo_positions, public.demo_ledger TO authenticated;

DROP POLICY IF EXISTS demo_wallets_own ON public.demo_wallets;
CREATE POLICY demo_wallets_own ON public.demo_wallets FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS demo_positions_own ON public.demo_positions;
CREATE POLICY demo_positions_own ON public.demo_positions FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS demo_ledger_own ON public.demo_ledger;
CREATE POLICY demo_ledger_own ON public.demo_ledger FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Demo defteri değiştirilemez (sıfırlama yalnızca yeni bir "reset" satırı ekler).
-- Silme yalnızca hesap silinince (auth.users CASCADE) olur; istemcinin silme yetkisi yoktur.
CREATE OR REPLACE FUNCTION public.demo_ledger_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'demo_ledger kayıtları değiştirilemez';
END;
$$;
DROP TRIGGER IF EXISTS demo_ledger_no_change ON public.demo_ledger;
CREATE TRIGGER demo_ledger_no_change BEFORE UPDATE ON public.demo_ledger
  FOR EACH ROW EXECUTE FUNCTION public.demo_ledger_immutable();

-- Demo durumu (yoksa 100.000 ₺ sanal bakiye ile başlatır)
CREATE OR REPLACE FUNCTION public.demo_start()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  cfg public.demo_ayarlar%ROWTYPE;
  bal numeric;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli' USING ERRCODE = '28000'; END IF;
  SELECT * INTO cfg FROM public.demo_ayarlar WHERE id;
  INSERT INTO public.demo_wallets (user_id, balance) VALUES (uid, cfg.baslangic_bakiye)
  ON CONFLICT (user_id) DO NOTHING;
  IF FOUND THEN
    INSERT INTO public.demo_ledger (user_id, kind, delta, balance_after, note)
    VALUES (uid, 'start', cfg.baslangic_bakiye, cfg.baslangic_bakiye, 'Demo başlatıldı (sanal para)');
  END IF;
  SELECT balance INTO bal FROM public.demo_wallets WHERE user_id = uid;
  RETURN jsonb_build_object('balance', bal, 'alim_orani', cfg.alim_orani, 'satis_orani', cfg.satis_orani,
                            'baslangic', cfg.baslangic_bakiye);
END;
$$;

-- Demo alımı: gerçek ilan fiyatıyla, sanal bakiyeden. İlan stoğuna dokunmaz.
CREATE OR REPLACE FUNCTION public.demo_buy(p_property_id uuid, p_m2 numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  cfg public.demo_ayarlar%ROWTYPE;
  prop public.properties%ROWTYPE;
  bal numeric;
  avail numeric;
  min_buy numeric;
  px numeric;
  gross numeric;
  fee numeric;
  total numeric;
  pos_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli' USING ERRCODE = '28000'; END IF;
  IF p_m2 IS NULL OR p_m2 <= 0 OR p_m2 > 1e7 OR p_m2 <> trunc(p_m2) THEN
    RAISE EXCEPTION 'Geçersiz m² miktarı' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO cfg FROM public.demo_ayarlar WHERE id;
  SELECT * INTO prop FROM public.properties WHERE id = p_property_id;
  IF NOT FOUND OR prop.listing_status NOT IN ('approved', 'active') OR prop.is_visible = false THEN
    RAISE EXCEPTION 'Bu ilan demoda kullanılamıyor' USING ERRCODE = 'P0001';
  END IF;
  avail := CASE WHEN prop.available_m2 IS NOT NULL THEN GREATEST(0, prop.available_m2)
                ELSE GREATEST(0, COALESCE(prop.total_area_m2, 0) - COALESCE(prop.sold_m2, 0)) END;
  min_buy := GREATEST(1, COALESCE(prop.min_buy_m2, 1));
  IF p_m2 < min_buy THEN RAISE EXCEPTION 'Minimum alım % m²', min_buy USING ERRCODE = 'P0001'; END IF;
  IF p_m2 > avail THEN RAISE EXCEPTION 'Bu arsada sadece % m² kaldı', avail USING ERRCODE = 'P0001'; END IF;

  px := public.terron_sale_price_per_m2(prop);
  gross := round(px * p_m2);
  fee := round(gross * cfg.alim_orani);
  total := gross + fee;

  INSERT INTO public.demo_wallets (user_id, balance) VALUES (uid, cfg.baslangic_bakiye) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance INTO bal FROM public.demo_wallets WHERE user_id = uid FOR UPDATE;
  IF bal < total THEN
    RAISE EXCEPTION 'Sanal bakiye yetersiz (gereken ₺%, bakiye ₺%)', total, bal USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.demo_wallets SET balance = balance - total WHERE user_id = uid;
  INSERT INTO public.demo_positions (user_id, property_id, m2, total_paid, entry_price_m2)
  VALUES (uid, prop.id, p_m2, total, px) RETURNING id INTO pos_id;
  INSERT INTO public.demo_ledger (user_id, kind, delta, balance_after, property_id, m2, price_per_m2, fee)
  VALUES (uid, 'buy', -total, bal - total, prop.id, p_m2, px, fee);

  RETURN jsonb_build_object('position_id', pos_id, 'm2', p_m2, 'price_per_m2', px, 'gross', gross,
                            'fee', fee, 'total_paid', total, 'balance', bal - total);
END;
$$;

-- Demo satışı: SENTETİK senaryo. Alıcı bulunamayabilir, emir kısmen gerçekleşebilir,
-- fiyat ±fiyat_sapma kadar oynayabilir. Satış ücreti gerçekleşen tutardan düşülür.
CREATE OR REPLACE FUNCTION public.demo_sell(p_position_id uuid, p_m2 numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  cfg public.demo_ayarlar%ROWTYPE;
  pos public.demo_positions%ROWTYPE;
  prop public.properties%ROWTYPE;
  bal numeric;
  r numeric := random();
  drift numeric;
  px numeric;
  filled numeric;
  gross numeric;
  fee numeric;
  net numeric;
  cost_part numeric;
  outcome text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli' USING ERRCODE = '28000'; END IF;
  SELECT * INTO cfg FROM public.demo_ayarlar WHERE id;
  SELECT * INTO pos FROM public.demo_positions WHERE id = p_position_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Demo payı bulunamadı' USING ERRCODE = 'P0001'; END IF;
  IF p_m2 IS NULL OR p_m2 <= 0 OR p_m2 > pos.m2 OR p_m2 <> trunc(p_m2) THEN
    RAISE EXCEPTION 'Geçersiz satış miktarı (en fazla % m²)', pos.m2 USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO prop FROM public.properties WHERE id = pos.property_id;
  SELECT balance INTO bal FROM public.demo_wallets WHERE user_id = uid FOR UPDATE;

  IF r < cfg.alici_yok_olasilik THEN
    INSERT INTO public.demo_ledger (user_id, kind, delta, balance_after, property_id, m2, note)
    VALUES (uid, 'sell_no_buyer', 0, bal, pos.property_id, 0, 'Senaryo: alıcı bulunamadı, emir gerçekleşmedi');
    RETURN jsonb_build_object('outcome', 'no_buyer', 'filled_m2', 0, 'net', 0, 'balance', bal);
  END IF;

  IF r < cfg.alici_yok_olasilik + cfg.kismi_olasilik THEN
    filled := GREATEST(1, floor(p_m2 * (0.3 + random() * 0.5)));
    outcome := 'partial';
  ELSE
    filled := p_m2;
    outcome := 'full';
  END IF;
  filled := LEAST(filled, p_m2);

  drift := (random() * 2 - 1) * cfg.fiyat_sapma;
  px := round(public.terron_sale_price_per_m2(prop) * (1 + drift), 2);
  gross := round(px * filled);
  fee := round(gross * cfg.satis_orani);
  net := gross - fee;
  cost_part := round(pos.total_paid * filled / pos.m2, 2);

  IF filled >= pos.m2 THEN
    DELETE FROM public.demo_positions WHERE id = pos.id;
  ELSE
    UPDATE public.demo_positions SET m2 = m2 - filled, total_paid = total_paid - cost_part WHERE id = pos.id;
  END IF;
  UPDATE public.demo_wallets SET balance = balance + net WHERE user_id = uid;
  INSERT INTO public.demo_ledger (user_id, kind, delta, balance_after, property_id, m2, price_per_m2, fee, note)
  VALUES (uid, CASE WHEN outcome = 'partial' THEN 'sell_partial' ELSE 'sell' END, net, bal + net,
          pos.property_id, filled, px, fee,
          'Sentetik senaryo: fiyat sapması %' || round(drift * 100, 1)::text);

  RETURN jsonb_build_object('outcome', outcome, 'filled_m2', filled, 'requested_m2', p_m2, 'price_per_m2', px,
                            'drift', drift, 'gross', gross, 'fee', fee, 'net', net,
                            'profit', net - cost_part, 'balance', bal + net);
END;
$$;

-- Demo sıfırlama: tüm demo payları silinir, bakiye başlangıca döner (defter korunur).
CREATE OR REPLACE FUNCTION public.demo_reset()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  cfg public.demo_ayarlar%ROWTYPE;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli' USING ERRCODE = '28000'; END IF;
  SELECT * INTO cfg FROM public.demo_ayarlar WHERE id;
  DELETE FROM public.demo_positions WHERE user_id = uid;
  INSERT INTO public.demo_wallets (user_id, balance, reset_at) VALUES (uid, cfg.baslangic_bakiye, now())
  ON CONFLICT (user_id) DO UPDATE SET balance = cfg.baslangic_bakiye, reset_at = now();
  INSERT INTO public.demo_ledger (user_id, kind, delta, balance_after, note)
  VALUES (uid, 'reset', 0, cfg.baslangic_bakiye, 'Demo sıfırlandı');
  RETURN jsonb_build_object('balance', cfg.baslangic_bakiye);
END;
$$;

REVOKE ALL ON FUNCTION public.demo_start(), public.demo_buy(uuid, numeric), public.demo_sell(uuid, numeric), public.demo_reset()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.demo_start(), public.demo_buy(uuid, numeric), public.demo_sell(uuid, numeric), public.demo_reset()
  TO authenticated;
REVOKE ALL ON FUNCTION public.demo_ledger_immutable() FROM PUBLIC, anon, authenticated;
