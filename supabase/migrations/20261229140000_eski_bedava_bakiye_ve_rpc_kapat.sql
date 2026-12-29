-- Canlı veritabanında bulunan eski (oyun dönemi) kalıntılar:
--  1) handle_new_user tetikleyicisi her yeni kullanıcıya 1.000.000 ₺ bakiye veriyordu ve Faz 1'deki
--     0 ₺ tetikleyicisinden ÖNCE çalışıyordu (ad sırası). Artık yalnız profil satırı açar; cüzdan
--     terron_create_wallet_for_new_user tarafından 0 ₺ ile açılır.
--  2) rpc_execute_trade / rpc_execute_trade_admin: eski "varlık alım-satım" fonksiyonları. Uygulama
--     kullanmıyor. _admin sürümü girişsiz (anon) bile çağrılabiliyor ve İSTENEN kullanıcının
--     bakiyesini değiştirebiliyordu. Çağrı yetkisi kaldırıldı (fonksiyonlar silinmedi).
-- Fonksiyon yoksa atlanır (test şeması farklı).

DO $$
BEGIN
  IF to_regprocedure('public.handle_new_user()') IS NOT NULL THEN
    CREATE OR REPLACE FUNCTION public.handle_new_user()
    RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
    BEGIN
      INSERT INTO public.profiles(id, full_name)
      VALUES (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
      ON CONFLICT (id) DO NOTHING;
      RETURN new;
    END;
    $f$;
    REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
  END IF;

  IF to_regprocedure('public.rpc_execute_trade(uuid,text,integer)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.rpc_execute_trade(uuid, text, integer) FROM PUBLIC, anon, authenticated;
    ALTER FUNCTION public.rpc_execute_trade(uuid, text, integer) SET search_path = public;
  END IF;
  IF to_regprocedure('public.rpc_execute_trade_admin(uuid,uuid,text,integer)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.rpc_execute_trade_admin(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
    ALTER FUNCTION public.rpc_execute_trade_admin(uuid, uuid, text, integer) SET search_path = public;
  END IF;
END $$;
