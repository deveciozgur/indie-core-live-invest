-- ════════════════════════════════════════════════════════════════════════════
-- 011 — Admin girişi için ortak (veritabanında) hatalı deneme sayacı
--
-- Neden: süreç belleğindeki sayaç her serverless örneğinde ayrı tutulur; Vercel Firewall'daki
-- ikinci hız sınırı kuralı ise ücretli plan ister. Bu tablo tüm örnekler için ortak sayaçtır.
--
--  * Anahtar IP'nin kendisi DEĞİLDİR: uygulama, IP'yi sunucu anahtarıyla özetleyip (HMAC) gönderir.
--  * 10 dakikalık pencerede 5 hatalı deneme → kilit. Pencere dolunca sayaç baştan başlar.
--  * Kilit yalnızca HATALI denemeleri reddetmek içindir: uygulama doğru anahtarı kilit varken de
--    kabul eder (salonun tek IP'yi paylaştığı günde başkasının denemeleri yönetmeni kilitlemesin).
--  * Bir günden eski satırlar her hatalı denemede silinir; tablo en çok 5000 satır tutar.
--
-- Yetki: tablo anon/authenticated'a tamamen KAPALI; üç RPC yalnızca service_role'e açık.
-- Ekleyici ve idempotent. Kod bu tablo yokken de çalışır (sayaç atlanır, giriş engellenmez).
-- Geri alma bloğu en altta (yorum satırı).
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.admin_login_attempts (
  key          text        primary key check (char_length(key) = 64),
  count        int         not null default 1 check (count >= 1),
  window_start timestamptz not null default now()
);

alter table public.admin_login_attempts enable row level security;
revoke all on public.admin_login_attempts from anon, authenticated;

-- Hatalı denemeyi sayar; deneme sonrası kilitli mi döner.
create or replace function public.admin_login_failed(p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if p_key is null or char_length(p_key) <> 64 then
    return false;
  end if;

  delete from public.admin_login_attempts where window_start < now() - interval '1 day';

  insert into public.admin_login_attempts as a (key) values (p_key)
  on conflict (key) do update
    set count        = case when a.window_start < now() - interval '10 minutes' then 1 else least(a.count + 1, 1000000) end,
        window_start = case when a.window_start < now() - interval '10 minutes' then now() else a.window_start end
  returning a.count into v_count;

  -- Çok sayıda farklı anahtarla şişirme: en eski pencereler atılır
  if (select count(*) from public.admin_login_attempts) > 5000 then
    delete from public.admin_login_attempts
     where key in (select key from public.admin_login_attempts order by window_start asc limit 1000);
  end if;

  return v_count >= 5;
end;
$$;

-- Şu an kilitli mi (saymadan).
create or replace function public.admin_login_locked(p_key text)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (
    select 1 from public.admin_login_attempts a
     where a.key = p_key and a.count >= 5 and a.window_start >= now() - interval '10 minutes'
  );
$$;

-- Başarılı girişte sayaç sıfırlanır.
create or replace function public.admin_login_clear(p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.admin_login_attempts where key = p_key;
$$;

revoke all on function public.admin_login_failed(text) from public, anon, authenticated;
revoke all on function public.admin_login_locked(text) from public, anon, authenticated;
revoke all on function public.admin_login_clear(text)  from public, anon, authenticated;
grant execute on function public.admin_login_failed(text) to service_role;
grant execute on function public.admin_login_locked(text) to service_role;
grant execute on function public.admin_login_clear(text)  to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (gerekirse elle çalıştırın; kod tablo yokken de çalışır)
-- ════════════════════════════════════════════════════════════════════════════
-- drop function if exists public.admin_login_clear(text);
-- drop function if exists public.admin_login_locked(text);
-- drop function if exists public.admin_login_failed(text);
-- drop table if exists public.admin_login_attempts;
