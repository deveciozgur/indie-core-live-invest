-- ════════════════════════════════════════════════════════════════════════════
-- 007 — Operasyon sağlamlaştırma (sağlık denetimi P1 maddeleri)
--
--  1. event_config.list_version: YALNIZCA girişim listesi değiştiğinde (ekleme, silme,
--     içerik/sıra düzenleme) ve sıfırlamada artar. Moderasyon (engelleme / ad değiştirme)
--     artık bunu ARTIRMAZ → telefonlar her engellemede liste + oturum yeniden çekmez
--     (500 telefonluk istek sürüsü). data_version eskisi gibi her şeyde artar; sahne ve
--     admin moderasyonu onunla izlemeye devam eder.
--  2. reset_event_data: event_config'ten sonra investors → startups tablolarını kilitler
--     (yatırımla aynı sıra). Sürmekte olan yatırımlar bitince sıfırlama başlar; yeni
--     yatırımlar sıfırlamanın arkasında bekler → kilitlenme (deadlock) olmaz.
--     Ayrıca list_version'ı artırır (telefonlar bakiyeyi/listeyi yeniden çeker).
--  3. Yatırım almış (total_raised > 0) bir girişim silinemez: STARTUP_HAS_INVESTMENTS.
--     Aksi halde yatırımlar CASCADE ile silinip yatırımcı bakiyeleri tutarsız kalıyordu.
--     Önce sıfırlama yapılırsa (toplamlar 0) silme serbesttir (npm run reset --wipe-startups).
--  4. event_config.admin_sessions_valid_after: bu andan önce açılmış admin oturumları
--     geçersizdir ("diğer tüm oturumları kapat"). Varsayılan 'epoch' → mevcut oturumlar
--     etkilenmez.
--
-- Ekleyici bir migration'dır: yeni kolonların varsayılanları mevcut davranışı korur,
-- RPC imzaları değişmez → eski kodla birlikte çalışır (yeni kodu deploy etmeden ÖNCE uygulayın).
-- Idempotent: tekrar çalıştırılabilir. Geri alma bloğu en altta (yorum satırı).
-- ════════════════════════════════════════════════════════════════════════════

-- -----------------------------------------------------------------------------
-- 1. Kolonlar
-- -----------------------------------------------------------------------------
alter table public.event_config
  add column if not exists list_version int not null default 0;

alter table public.event_config
  add column if not exists admin_sessions_valid_after timestamptz not null default 'epoch';

-- -----------------------------------------------------------------------------
-- 2. Girişim listesi değişince her iki sürüm de artar (001'deki tetikleyici fonksiyonu;
--    tetikleyici tanımı aynı kalır: insert/delete/içerik-sıra güncellemesi, statement-level)
-- -----------------------------------------------------------------------------
create or replace function public.bump_data_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.event_config
     set data_version = data_version + 1,
         list_version = list_version + 1
   where id = 1;
  return null;
end;
$$;

revoke all on function public.bump_data_version() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. reset_event_data — tablo kilidi + list_version
--    Gövde 006 ile aynı; ekler: LOCK TABLE (yatırımla aynı sıra) ve list_version + 1.
--    EXCLUSIVE kip okumaları (anon SELECT) engellemez; yalnızca yazanları bekletir.
-- -----------------------------------------------------------------------------
create or replace function public.reset_event_data(p_delete_investors boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget bigint;
begin
  select initial_budget into v_budget from public.event_config where id = 1 for update;

  -- Yatırım sırası: investors → startups → investments. Aynı sırayla kilitle.
  lock table public.investors, public.startups in exclusive mode;

  truncate table public.investments;

  update public.startups set total_raised = 0 where total_raised <> 0;

  if p_delete_investors then
    delete from public.investors where true;
  else
    update public.investors
       set remaining_budget = v_budget,
           total_invested   = 0,
           last_invested_at = null
     where true;
  end if;

  update public.event_config
     set stage_mode        = 'LOBBY_QR',
         active_startup_id = null,
         registration_open = true,
         data_version      = data_version + 1,
         list_version      = list_version + 1
   where id = 1;
end;
$$;

revoke all on function public.reset_event_data(boolean) from public, anon, authenticated;
grant execute on function public.reset_event_data(boolean) to service_role;

-- -----------------------------------------------------------------------------
-- 4. Yatırım almış girişim silinemez
-- -----------------------------------------------------------------------------
create or replace function public.guard_startup_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.total_raised > 0 then
    raise exception 'STARTUP_HAS_INVESTMENTS' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

revoke all on function public.guard_startup_delete() from public, anon, authenticated;

drop trigger if exists startups_guard_delete on public.startups;
create trigger startups_guard_delete
  before delete on public.startups
  for each row execute function public.guard_startup_delete();

-- ════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (gerekirse elle çalıştırın; önce 006 kodu ile uyumlu sürüme dönün)
-- ════════════════════════════════════════════════════════════════════════════
-- drop trigger if exists startups_guard_delete on public.startups;
-- drop function if exists public.guard_startup_delete();
-- create or replace function public.bump_data_version()
-- returns trigger language plpgsql security definer set search_path = '' as $$
-- begin
--   update public.event_config set data_version = data_version + 1 where id = 1;
--   return null;
-- end; $$;
-- -- reset_event_data: 006_registration_guard.sql bölüm 4'teki tanımı yeniden çalıştırın.
-- alter table public.event_config drop column if exists admin_sessions_valid_after;
-- alter table public.event_config drop column if exists list_version;
