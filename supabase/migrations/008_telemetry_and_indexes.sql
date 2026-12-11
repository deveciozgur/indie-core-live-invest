-- ════════════════════════════════════════════════════════════════════════════
-- 008 — Telemetri ve indeks bakımı (sağlık denetimi P2: SEC-06 / PERF-03 / PERF-05)
--
--  1. get_active_investors(): son 5 dakikada yatırım yapan farklı yatırımcı sayısı —
--     YALNIZCA sayı döner. Admin telemetrisi önceden 5 sn'de bir 1000'e kadar satır
--     indirip tarayıcıda sayıyordu; PostgREST'in 1000 satır sınırı yüzünden sayı sessizce
--     kırpılıyordu. Pencere sabit (5 dk) ve son 5 dk'yla sınırlı: created_at indeksiyle
--     kısa bir aralık taraması, anon kullanıcı da çağırabilir (get_join_rate gibi).
--  2. Kullanılmayan indeksler kaldırılır (Supabase danışmanı: unused_index):
--     - investors_nickname_lower_idx (003): admin araması ilike '%q%' kullanır, bu
--       indeksi zaten kullanamaz; her katılım ve ad değişikliğinde boşuna yazılıyordu.
--     - event_config_active_startup_idx (002): tek satırlık tabloda anlamsız.
--
-- Ekleyici bir migration'dır: yeni RPC eklenir, indeks silmek davranışı değiştirmez →
-- eski kodla birlikte çalışır (yeni kodu deploy etmeden ÖNCE uygulayın).
-- Idempotent: tekrar çalıştırılabilir. Geri alma bloğu en altta (yorum satırı).
-- ════════════════════════════════════════════════════════════════════════════

-- -----------------------------------------------------------------------------
-- 1. get_active_investors — yalnızca sayı (isim / kimlik dönmez)
-- -----------------------------------------------------------------------------
create or replace function public.get_active_investors()
returns bigint
language sql
security definer
set search_path = ''
stable
as $$
  select count(distinct i.investor_id)
    from public.investments i
   where i.created_at > now() - interval '5 minutes';
$$;

revoke all on function public.get_active_investors() from public;
grant execute on function public.get_active_investors() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Kullanılmayan indeksler
-- -----------------------------------------------------------------------------
drop index if exists public.investors_nickname_lower_idx;
drop index if exists public.event_config_active_startup_idx;

-- ════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (gerekirse elle çalıştırın)
-- ════════════════════════════════════════════════════════════════════════════
-- create index if not exists investors_nickname_lower_idx on public.investors (lower(nickname));
-- create index if not exists event_config_active_startup_idx on public.event_config (active_startup_id);
-- drop function if exists public.get_active_investors();
