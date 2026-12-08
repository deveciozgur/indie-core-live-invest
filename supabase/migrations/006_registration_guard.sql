-- ════════════════════════════════════════════════════════════════════════════
-- 006 — Katılım koruması (oy bütünlüğü)
--
--  - event_config.registration_open: yeni yatırımcı katılımı açık mı. Oylama
--    kilitlendiğinde (VOTING_LOCKED / LEADERBOARD_SUSPENSE / LEADERBOARD_REVEAL'e
--    GEÇİŞTE) tetikleyici otomatik kapatır; admin her an elle açıp kapatabilir;
--    reset_event_data yeniden açar.
--  - event_config.join_alert_per_min: admin telemetrisindeki "olağandışı katılım"
--    alarm eşiği (dakikada yeni katılım). Tüm admin cihazları aynı değeri görür.
--  - register_or_get_investor: YALNIZCA bu parmak izi için kayıt yoksa ve takma ad
--    verilmişse katılım kapalıyken REGISTRATION_CLOSED fırlatır. Mevcut yatırımcılar
--    hiçbir koşulda etkilenmez (oturum açar, mod izin veriyorsa yatırım yapar).
--    Dönüş tipi AYNI (create or replace).
--  - get_join_rate(): son 60 sn'deki yeni katılım sayısı + eşik (yalnızca sayı; isim
--    veya parmak izi dönmez). Admin telemetrisi anon istemciyle okur.
--
-- Ekleyici bir migration'dır: yeni kolonların varsayılanları mevcut davranışı korur
-- (katılım açık), RPC imzaları değişmez → eski kodla birlikte çalışır.
-- Idempotent: tekrar çalıştırılabilir. Geri alma bloğu en altta (yorum satırı).
-- ════════════════════════════════════════════════════════════════════════════

-- -----------------------------------------------------------------------------
-- 1. Kolonlar
-- -----------------------------------------------------------------------------
alter table public.event_config
  add column if not exists registration_open boolean not null default true;

alter table public.event_config
  add column if not exists join_alert_per_min int not null default 60;

alter table public.event_config
  drop constraint if exists event_config_join_alert_per_min_range;
alter table public.event_config
  add constraint event_config_join_alert_per_min_range
  check (join_alert_per_min between 1 and 10000);

-- -----------------------------------------------------------------------------
-- 2. Oylama kilitlenince katılımı otomatik kapat
--    Yalnızca stage_mode DEĞİŞTİĞİNDE çalışır (WHEN koşulu); mod değişmeden yapılan
--    elle açma/kapama etkilenmez. event_config_touch ile çakışmaz: ikisi de NEW'in
--    farklı alanlarını yazar (Postgres BEFORE tetikleyicilerini ad sırasıyla çalıştırır).
--    security definer gerekmez: tablo sahibinin yetkisiyle zaten yazan bir UPDATE'in
--    içinde çalışır.
-- -----------------------------------------------------------------------------
create or replace function public.auto_close_registration()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.stage_mode in ('VOTING_LOCKED', 'LEADERBOARD_SUSPENSE', 'LEADERBOARD_REVEAL') then
    new.registration_open := false;
  end if;
  return new;
end;
$$;

revoke all on function public.auto_close_registration() from public, anon, authenticated;

drop trigger if exists event_config_registration_autoclose on public.event_config;
create trigger event_config_registration_autoclose
  before update of stage_mode on public.event_config
  for each row
  when (old.stage_mode is distinct from new.stage_mode)
  execute function public.auto_close_registration();

-- -----------------------------------------------------------------------------
-- 3. register_or_get_investor — katılım kapalıyken YENİ kayıt yok
--    Gövde 003 ile aynı; tek ek: yeni kayıttan önce registration_open kontrolü.
-- -----------------------------------------------------------------------------
create or replace function public.register_or_get_investor(
  p_fingerprint text,
  p_nickname    text default null
)
returns table (
  investor_id      uuid,
  nickname         text,
  remaining_budget bigint,
  total_invested   bigint,
  is_new           boolean,
  is_banned        boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_nick   text := nullif(left(btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g')), 32), '');
  v_budget bigint;
  v_open   boolean;
  v_id     uuid;
begin
  if p_fingerprint is null or char_length(p_fingerprint) not between 16 and 200 then
    raise exception 'INVALID_FINGERPRINT' using errcode = 'P0001';
  end if;

  if v_nick is not null then
    select c.initial_budget, c.registration_open into v_budget, v_open
      from public.event_config c where c.id = 1;

    -- Var olan kayıt her zaman döner; yalnızca YENİ katılım kapalıyken reddedilir.
    if not v_open and not exists (
      select 1 from public.investors i where i.device_fingerprint = p_fingerprint
    ) then
      raise exception 'REGISTRATION_CLOSED' using errcode = 'P0001';
    end if;

    insert into public.investors (device_fingerprint, nickname, remaining_budget)
    values (p_fingerprint, v_nick, v_budget)
    on conflict (device_fingerprint) do nothing
    returning investors.id into v_id;
  end if;

  return query
    select i.id, i.nickname, i.remaining_budget, i.total_invested, coalesce(i.id = v_id, false), i.is_banned
      from public.investors i
     where i.device_fingerprint = p_fingerprint;
end;
$$;

revoke all on function public.register_or_get_investor(text, text) from public, anon, authenticated;
grant execute on function public.register_or_get_investor(text, text) to service_role;

-- -----------------------------------------------------------------------------
-- 4. reset_event_data — sıfırlama katılımı yeniden AÇAR
--    Gövde 001 ile aynı; tek ek: registration_open = true.
--    (LOBBY_QR kapatan modlardan biri olmadığı için tetikleyici bunu ezmez.)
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
         data_version      = data_version + 1
   where id = 1;
end;
$$;

revoke all on function public.reset_event_data(boolean) from public, anon, authenticated;
grant execute on function public.reset_event_data(boolean) to service_role;

-- -----------------------------------------------------------------------------
-- 5. get_join_rate — admin telemetrisi için katılım hızı (yalnızca sayı)
--    Engellenenler dahil sayılır: alarmın amacı toplu/hileli katılımı görmek.
-- -----------------------------------------------------------------------------
create or replace function public.get_join_rate()
returns table (
  joins_last_minute bigint,
  alert_threshold   int
)
language sql
security definer
set search_path = ''
stable
as $$
  select
    (select count(*) from public.investors i where i.created_at > now() - interval '60 seconds'),
    (select c.join_alert_per_min from public.event_config c where c.id = 1);
$$;

revoke all on function public.get_join_rate() from public;
grant execute on function public.get_join_rate() to anon, authenticated, service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (elle çalıştırın; önce eski kodu yayına alın):
--
-- drop function if exists public.get_join_rate();
-- drop trigger if exists event_config_registration_autoclose on public.event_config;
-- drop function if exists public.auto_close_registration();
-- -- register_or_get_investor ve reset_event_data: 003 / 001'deki gövdeleri
-- -- (create or replace ile) yeniden çalıştırın.
-- alter table public.event_config drop constraint if exists event_config_join_alert_per_min_range;
-- alter table public.event_config drop column if exists join_alert_per_min;
-- alter table public.event_config drop column if exists registration_open;
-- ════════════════════════════════════════════════════════════════════════════
