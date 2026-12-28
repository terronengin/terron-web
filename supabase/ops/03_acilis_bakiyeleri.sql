-- =====================================================================================
-- AÇILIŞ BAKİYELERİNİ DEFTERE YAZ — mutabakattan SONRA, bir kez
-- =====================================================================================
-- Ön koşul:
--   1) 20261228120000_faz1_rls_lockdown.sql ve 20261228130000_faz2_guvenli_alim_satim.sql uygulandı.
--   2) 01_canli_on_kontrol_SALT_OKUNUR.sql çalıştırıldı, bakiyeler gerçek havalelerle karşılaştırıldı.
--   3) Sahte / bedava bakiyeler (ör. otomatik verilen 1.000.000 ₺) için platform sahibi karar verdi
--      ve gerekli düzeltmeler 02_bakiye_duzeltme.sql ile (her biri açıklamalı) yapıldı.
--
-- Bu betik, defterde hiç kaydı olmayan her cüzdanın O ANKİ bakiyesini "opening_balance" olarak yazar.
-- Bundan sonra her cüzdan için: bakiye = defterdeki delta toplamı olmalıdır (aşağıdaki kontrol).
-- =====================================================================================

BEGIN;

INSERT INTO public.wallet_ledger (user_id, delta, balance_after, kind, note)
SELECT w.user_id, w.balance, w.balance, 'opening_balance', 'Faz 2 geçişi: mutabakat sonrası açılış bakiyesi'
FROM public.wallets w
WHERE NOT EXISTS (SELECT 1 FROM public.wallet_ledger l WHERE l.user_id = w.user_id);

-- Kontrol: uyumsuz cüzdan sayısı 0 olmalı. Değilse COMMIT yerine ROLLBACK yapın.
SELECT count(*) AS uyumsuz_cuzdan
FROM public.wallets w
WHERE w.balance <> (SELECT coalesce(sum(delta), 0) FROM public.wallet_ledger l WHERE l.user_id = w.user_id);

COMMIT;
