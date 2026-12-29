-- Yönetici listesi tabloya taşındı (Faz 1'deki "rol tablosuna taşınmalı" notu).
-- Yetki e-posta metnine değil HESABIN KENDİSİNE (auth.users.id) bağlıdır:
-- biri sizin adresinizle önce kayıt olsa bile listede onun kimliği olmadığı için yönetici olamaz.
-- Yönetici e-postaları bu dosyaya yazılmaz; hesap açıldıktan sonra ayrıca eklenir:
--   INSERT INTO public.terron_admins(user_id)
--   SELECT id FROM auth.users WHERE lower(email) = lower('ornek@eposta.com') AND email_confirmed_at IS NOT NULL;
-- Tabloyu kimse okuyamaz/yazamaz (RLS açık, politika yok); yalnız aşağıdaki fonksiyon okur.

CREATE TABLE IF NOT EXISTS public.terron_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.terron_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.terron_admins FROM anon, authenticated;

-- Eski yönetici hesabı (varsa) çalışmaya devam etsin.
INSERT INTO public.terron_admins(user_id)
SELECT id FROM auth.users WHERE lower(email) = 'admin@terron.com'
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.terron_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.terron_admins a WHERE a.user_id = auth.uid());
$$;
