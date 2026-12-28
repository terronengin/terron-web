-- =====================================================================================
-- CANLI ÖN KONTROL — SALT OKUNUR (hiçbir şeyi değiştirmez)
-- =====================================================================================
-- Ne zaman: Canlı Supabase projesi açıldıktan ve Faz 1 kilidi uygulandıktan HEMEN sonra,
-- Faz 2'den ve açılış bakiyelerinden ÖNCE.
-- Amaç: (1) canlı şema migration'ların varsaydığı şemayla uyumlu mu,
--       (2) mevcut bakiyelerin ne kadarı bedava verilen sahte bakiye,
--       (3) bekleyen çekim talepleri ve açık pozisyonlar ne durumda.
-- =====================================================================================

-- A) Şema uyumu: migration'ların dokunduğu sütunlar var mı?
SELECT 'A_sutun' AS bolum, t.tablo, t.sutun,
       EXISTS (SELECT 1 FROM information_schema.columns c
               WHERE c.table_schema = 'public' AND c.table_name = t.tablo AND c.column_name = t.sutun) AS var_mi
FROM (VALUES
  ('wallets','user_id'), ('wallets','balance'),
  ('positions','id'), ('positions','user_id'), ('positions','property_id'), ('positions','m2'),
  ('positions','total_paid'), ('positions','entry_price_m2'), ('positions','amount'),
  ('positions','entry_price'), ('positions','units'), ('positions','created_at'),
  ('properties','price_per_m2'), ('properties','available_m2'), ('properties','sold_m2'),
  ('properties','total_area_m2'), ('properties','min_buy_m2'), ('properties','max_buy_m2'),
  ('properties','development_score'), ('properties','last_30d_change'),
  ('properties','listing_status'), ('properties','is_visible'), ('properties','is_real'),
  ('properties','updated_at'), ('platform_revenue','fee_amount'), ('sold_positions','profit_pct'),
  ('withdrawal_requests','status')
) AS t(tablo, sutun)
ORDER BY var_mi, tablo, sutun;

-- B) wallets.user_id tekil mi? (Faz 1 trigger'ı ON CONFLICT (user_id) kullanır)
SELECT 'B_tekil_user_id' AS bolum,
       EXISTS (
         SELECT 1 FROM pg_index i
         JOIN pg_class c ON c.oid = i.indrelid
         JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ANY (i.indkey)
         WHERE c.relname = 'wallets' AND c.relnamespace = 'public'::regnamespace
           AND (i.indisunique OR i.indisprimary) AND a.attname = 'user_id' AND i.indnatts = 1
       ) AS user_id_tekil,
       (SELECT count(*) FROM (SELECT user_id FROM public.wallets GROUP BY user_id HAVING count(*) > 1) d) AS cift_cuzdanli_kullanici;

-- C) Şu anki erişim kuralları (Faz 1 öncesi elle açılmış olanlar da görünür)
SELECT 'C_politika' AS bolum, tablename, policyname, cmd, roles::text, qual, with_check
FROM pg_policies WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- D) Bakiye dağılımı: kaç cüzdan tam 1.000.000 ₺ (bedava başlangıç) ya da üstünde?
SELECT 'D_bakiye_ozet' AS bolum,
       count(*)                                           AS cuzdan_sayisi,
       count(*) FILTER (WHERE balance = 0)                AS sifir,
       count(*) FILTER (WHERE balance = 1000000)          AS tam_1_milyon,
       count(*) FILTER (WHERE balance > 0 AND balance <> 1000000) AS diger,
       sum(balance)                                       AS toplam_bakiye,
       max(balance)                                       AS en_yuksek
FROM public.wallets;

-- E) En yüksek 50 bakiye (e-posta ile) — gerçek havalelerle karşılaştırmak için
SELECT 'E_en_yuksek' AS bolum, u.email, w.balance, u.created_at AS uyelik
FROM public.wallets w LEFT JOIN auth.users u ON u.id = w.user_id
ORDER BY w.balance DESC
LIMIT 50;

-- F) Bekleyen çekim talepleri (ÖDEMEYİN — önce gerçek yatırımla karşılaştırın)
SELECT 'F_cekim' AS bolum, r.status, count(*) AS adet, sum(r.amount) AS toplam
FROM public.withdrawal_requests r GROUP BY r.status;

SELECT 'F_cekim_detay' AS bolum, u.email, r.amount, r.bank_name, r.status, r.created_at
FROM public.withdrawal_requests r LEFT JOIN auth.users u ON u.id = r.user_id
WHERE r.status = 'pending'
ORDER BY r.amount DESC;

-- G) Açık pozisyonlar ve platform geliri
SELECT 'G_pozisyon' AS bolum, count(*) AS acik_pozisyon, count(DISTINCT user_id) AS kullanici,
       sum(total_paid) AS toplam_odenen
FROM public.positions;

SELECT 'G_gelir' AS bolum, type, count(*) AS adet, sum(fee_amount) AS toplam_komisyon
FROM public.platform_revenue GROUP BY type;

-- H) Stok tutarlılığı: arsadaki satılan m² ile açık pozisyonların toplamı uyuşuyor mu?
SELECT 'H_stok_uyumsuz' AS bolum, p.id, p.title, p.sold_m2, coalesce(sum(pos.m2), 0) AS pozisyon_m2,
       p.available_m2, p.total_area_m2
FROM public.properties p LEFT JOIN public.positions pos ON pos.property_id = p.id
GROUP BY p.id
HAVING abs(coalesce(p.sold_m2, 0) - coalesce(sum(pos.m2), 0)) > 0.001
    OR coalesce(p.available_m2, 0) < 0
ORDER BY p.title
LIMIT 100;

-- I) Admin hesabı var mı ve e-postası doğrulanmış mı?
SELECT 'I_admin' AS bolum, email, email_confirmed_at IS NOT NULL AS dogrulanmis, created_at
FROM auth.users WHERE lower(email) = 'admin@terron.com';

-- J) Repo'daki migration tablolarından hangileri canlıda var?
SELECT 'J_tablo' AS bolum, x.tablo, to_regclass('public.' || x.tablo) IS NOT NULL AS var_mi
FROM (VALUES ('properties'),('wallets'),('positions'),('profiles'),('platform_revenue'),
             ('property_inquiries'),('property_reservations'),('site_config'),
             ('sold_positions'),('withdrawal_requests'),('wallet_ledger')) AS x(tablo);
