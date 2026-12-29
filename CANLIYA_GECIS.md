# Canlıya geçiş planı (Faz 1 + Faz 2 + yeni tasarım + yönetici)

Durum (29 Aralık 2026): Faz 1+2 kodu `main`de ve Vercel'de yayında. Canlı veritabanı hâlâ **kapalı (paused)**.
Yeni tasarım ve yönetici değişikliği `tasarim-premium` dalında, GitHub'a gönderilmedi.
Tüm adımlar test veritabanında (`terron-test`) denendi.

Sıra önemlidir: **önce kod, sonra veritabanı**. Böylece veritabanı açıldığı anda eski, açık veren kod çalışmıyor olur.

| # | Adım | Kim | Geri alınabilir mi |
|---|------|-----|--------------------|
| 1 | `tasarim-premium` dalını `main`'e birleştir, GitHub'a gönder (Faz 1+2 zaten gönderildi) | Claude (sizin "evet"inizle) | Evet (git geri alınır) |
| 2 | Vercel yeni `main`'i otomatik yayınlar. Veritabanı kapalı olduğu için site bu sırada "bağlanamıyor" görünür | Otomatik | Evet (Vercel'de eski sürüme dönülür) |
| 3 | Supabase'de canlı projeyi aç (Restore) | Siz (tek tıklama) veya Claude | — |
| 4 | **Hemen:** `supabase/ops/00_yedek_al.sql` — para tablolarının kopyası | Claude | Silmez |
| 5 | **Hemen:** `migrations/20261228120000_faz1_rls_lockdown.sql` — istemciden para yazmayı kapatır | Claude | Yedekten geri dönülür |
| 6 | `migrations/20261228130000_faz2_guvenli_alim_satim.sql` , `20261228140000_faz2b_musteri_verisi_gizlilik.sql` ve `20261229120000_admin_tablosu.sql` | Claude | Yedekten geri dönülür |
| 7 | `supabase/ops/01_canli_on_kontrol_SALT_OKUNUR.sql` — bakiyeler, çekim talepleri, stok tutarlılığı raporu | Claude | Salt okunur |
| 8 | **Mutabakat:** rapordaki her bakiyeyi gerçek banka havaleleriyle karşılaştır, karar ver | **Siz** | — |
| 9 | Kararları `supabase/ops/02_bakiye_duzeltme.sql`'e yaz ve çalıştır (her biri açıklamalı, deftere yazılır) | Claude | Ters kayıtla düzeltilir |
| 10 | `supabase/ops/03_acilis_bakiyeleri.sql` — kalan bakiyeler deftere "açılış bakiyesi" olarak yazılır | Claude | Hayır (defter değiştirilemez) |
| 11 | Vercel'e `NEXT_PUBLIC_ADMIN_EMAILS` (Gmail adresiniz) ekle, yeniden yayınla | Siz (Claude tıklama tıklama anlatır) | Evet |
| 12 | Canlı sitede Gmail ile hesap açın; hesap `terron_admins` tablosuna eklenir | Siz + Claude | Evet (satır silinir) |
| 13 | Canlı sitede kendi hesabınızla 1 m² al + sat denemesi | Siz + Claude | — |

## 8. adım tamamlanana kadar
- Alım/satım teknik olarak açık olur ama **yeni kullanıcıya bakiye verilmez** (Faz 1). Bedava 1.000.000 ₺ olan eski hesaplar bu sürede o bakiyeyle alım yapabilir.
  İstenirse 7. adımdan sonra mutabakat bitene kadar bütün ilanlar `is_visible = false` yapılarak alım tamamen durdurulabilir.
- Para çekme kapalı kalır (Faz 1).
- **Bekleyen çekim taleplerini ödemeyin**; önce 7. adımdaki raporla karşılaştırın.

## Vercel'de kontrol edilecek ortam değişkenleri
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (canlı proje),
`NEXT_PUBLIC_MAPBOX_TOKEN`, `TWELVEDATA_API_KEY`, `OPENAI_API_KEY`. Yeni: `NEXT_PUBLIC_ADMIN_EMAILS` (virgülle ayrılmış yönetici e-postaları).

## Bu geçişte henüz yapılmayanlar (sonraki fazlar)
- Cüzdan penceresindeki "simülasyon amaçlıdır" yazısı ve giriş ekranındaki sabit kullanıcı sayısı.
- Gerçek ödeme altyapısı, para çekme, kimlik doğrulama (KYC) ve hukuki uygunluk (SPK, 6493).
- Supabase Auth: "sızdırılmış şifre koruması" açılmalı.
