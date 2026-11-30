-- =============================================================================
-- Indie Core Live Invest — 001_init
--
-- Tasarım ilkeleri
--   * Tüm para hareketleri tek bir PostgreSQL transaction'ı içinde, RPC ile yapılır.
--     Uygulama katmanı bakiye hesaplamaz; sadece RPC'yi çağırır.
--   * Çifte harcamayı (double spending) önlemek için yatırımcı satırı
--     `SELECT ... FOR UPDATE` ile kilitlenir. Aynı yatırımcının eşzamanlı
--     istekleri sıraya girer; ikinci istek ilkinin düşürdüğü bakiyeyi görür.
--   * Kilit sırası her zaman sabittir: investors → startups. Bu sayede iki
--     transaction birbirini beklerken kilitlenmez (deadlock oluşmaz).
--   * İstemci (anon/authenticated) hiçbir tabloya YAZAMAZ. Okuma RLS ile açılır,
--     yazma RPC'leri yalnızca service_role'e (Next.js Server Actions) açıktır.
--   * `investors` tablosu herkese KAPALIDIR: device_fingerprint bir kimlik
--     belgesidir; sızarsa başkasının bakiyesi harcanabilir.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. ENUM TİPLERİ
-- -----------------------------------------------------------------------------

do $$ begin
  create type public.stage_mode as enum (
    'LOBBY_QR',              -- Bekleme: dev QR + katılım akışı
    'PITCHING',              -- Canlı sunum: aktif girişim + yatırım akışı
    'VOTING_LOCKED',         -- Oylama kilitli, sonuçlar hesaplanıyor
    'LEADERBOARD_SUSPENSE',  -- Liste görünür, rakamlar gizli
    'LEADERBOARD_REVEAL'     -- Dramatik açıklama
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.investment_scope as enum ('ACTIVE_ONLY', 'ALL_STARTUPS');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 1. TABLOLAR
-- -----------------------------------------------------------------------------

create table if not exists public.startups (
  id            uuid        primary key default gen_random_uuid(),
  name          text        not null check (char_length(name) between 1 and 80),
  tagline       text        not null default '' check (char_length(tagline) <= 140),
  description   text        not null default '' check (char_length(description) <= 600),
  logo_url      text                 check (logo_url is null or logo_url ~* '^https?://'),
  founders      text,
  pitch_order   int         not null,
  total_raised  bigint      not null default 0 check (total_raised >= 0),
  created_at    timestamptz not null default now()
);

-- Tekil (singleton) yapılandırma satırı
create table if not exists public.event_config (
  id                int              primary key default 1 check (id = 1),
  stage_mode        public.stage_mode       not null default 'LOBBY_QR',
  active_startup_id uuid             references public.startups(id) on delete set null,
  investment_scope  public.investment_scope not null default 'ALL_STARTUPS',
  initial_budget    bigint           not null default 1000000 check (initial_budget > 0),
  sound_enabled     boolean          not null default true,
  -- reset_event_data() TRUNCATE kullanır; TRUNCATE satır bazlı realtime olayı
  -- üretmez. İstemciler bu sayaç değişince verilerini baştan çeker.
  data_version      int              not null default 0,
  updated_at        timestamptz      not null default now()
);

insert into public.event_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.investors (
  id                 uuid        primary key default gen_random_uuid(),
  device_fingerprint text        not null unique check (char_length(device_fingerprint) between 16 and 200),
  nickname           text        not null check (char_length(nickname) between 1 and 32),
  remaining_budget   bigint      not null check (remaining_budget >= 0),
  total_invested     bigint      not null default 0 check (total_invested >= 0),
  -- Sunucu tarafı kötüye kullanım freni (script ile milisaniyede bir istek vb.)
  last_invested_at   timestamptz,
  created_at         timestamptz not null default now()
);

create table if not exists public.investments (
  id                uuid        primary key default gen_random_uuid(),
  investor_id       uuid        not null references public.investors(id) on delete cascade,
  startup_id        uuid        not null references public.startups(id)  on delete cascade,
  -- Sahne akışı için kopyalanır: investors tablosu herkese kapalı olduğundan
  -- realtime payload'ı isim çözümlemesi gerektirmeden ekrana basılabilsin.
  investor_nickname text        not null,
  amount            bigint      not null check (amount > 0),
  created_at        timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2. INDEX'LER
-- -----------------------------------------------------------------------------

create index if not exists startups_pitch_order_idx     on public.startups (pitch_order);
create index if not exists investors_created_at_idx     on public.investors (created_at desc);
create index if not exists investments_startup_idx      on public.investments (startup_id);
create index if not exists investments_investor_idx     on public.investments (investor_id);
create index if not exists investments_created_at_idx   on public.investments (created_at desc);
create index if not exists investments_amount_idx       on public.investments (amount desc);

-- -----------------------------------------------------------------------------
-- 3. updated_at TETİKLEYİCİSİ
-- -----------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists event_config_touch on public.event_config;
create trigger event_config_touch
  before update on public.event_config
  for each row execute function public.touch_updated_at();

-- Girişim listesi (içerik/sıra) değişince data_version artar.
-- Mobil istemciler startups tablosuna abone OLMAZ (her yatırımda total_raised
-- UPDATE'i 500 telefona yayılmasın diye); bunun yerine tek satırlık event_config'i
-- dinler ve sürüm değişince listeyi yeniden çeker. total_raised bilerek listede yok.
-- Statement-level: 10 girişimi yeniden sıralamak tek bir artış üretir.
create or replace function public.bump_data_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.event_config set data_version = data_version + 1 where id = 1;
  return null;
end;
$$;

drop trigger if exists startups_bump_version on public.startups;
create trigger startups_bump_version
  after insert or delete or update of name, tagline, description, logo_url, founders, pitch_order
  on public.startups
  for each statement execute function public.bump_data_version();

-- -----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY + YETKİLER
-- -----------------------------------------------------------------------------

alter table public.startups     enable row level security;
alter table public.event_config enable row level security;
alter table public.investors    enable row level security;
alter table public.investments  enable row level security;

-- Supabase yeni tablolarda anon/authenticated'a tüm yetkileri verir.
-- RLS zaten yazmayı engeller; yine de katmanlı savunma için yazma yetkilerini kaldır.
revoke insert, update, delete, truncate on public.startups, public.event_config,
  public.investors, public.investments from anon, authenticated;
revoke select on public.investors from anon, authenticated;
-- Okuma yetkisi Supabase varsayılanına bırakılmaz; açıkça verilir (RLS satırları süzer).
grant select on public.startups, public.event_config, public.investments to anon, authenticated;

drop policy if exists "startups: public read"     on public.startups;
drop policy if exists "event_config: public read" on public.event_config;
drop policy if exists "investments: public read"  on public.investments;

create policy "startups: public read"     on public.startups     for select to anon, authenticated using (true);
create policy "event_config: public read" on public.event_config for select to anon, authenticated using (true);
create policy "investments: public read"  on public.investments  for select to anon, authenticated using (true);
-- investors: bilerek politika YOK.

-- -----------------------------------------------------------------------------
-- 5. RPC: register_or_get_investor
--    p_nickname NULL ise sadece arar (kayıt açmaz) → "oturumum var mı?" sorgusu.
--    Aynı parmak izi ile eşzamanlı iki kayıt isteği ON CONFLICT ile güvenle birleşir.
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
  is_new           boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_nick   text := nullif(left(btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g')), 32), '');
  v_budget bigint;
  v_id     uuid;
begin
  if p_fingerprint is null or char_length(p_fingerprint) not between 16 and 200 then
    raise exception 'INVALID_FINGERPRINT' using errcode = 'P0001';
  end if;

  if v_nick is not null then
    select c.initial_budget into v_budget from public.event_config c where c.id = 1;

    insert into public.investors (device_fingerprint, nickname, remaining_budget)
    values (p_fingerprint, v_nick, v_budget)
    on conflict (device_fingerprint) do nothing
    returning investors.id into v_id;
  end if;

  return query
    select i.id, i.nickname, i.remaining_budget, i.total_invested, coalesce(i.id = v_id, false)
      from public.investors i
     where i.device_fingerprint = p_fingerprint;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. RPC: execute_investment — ATOMİK YATIRIM
--
--    Tek transaction:
--      1) Etkinlik durumu kontrolü (mod + kapsam)
--      2) Yatırımcı satırı FOR UPDATE ile kilitlenir
--      3) Bakiye kontrolü
--      4) investors ↓, startups ↑, investments +1
--    Herhangi bir adım hata verirse tamamı geri alınır.
-- -----------------------------------------------------------------------------

create or replace function public.execute_investment(
  p_investor_id uuid,
  p_startup_id  uuid,
  p_amount      bigint
)
returns table (
  remaining_budget bigint,
  total_invested   bigint,
  startup_total    bigint,
  investment_id    uuid
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_config   public.event_config;
  v_investor public.investors;
  v_total    bigint;
  v_inv_id   uuid;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;

  select * into v_config from public.event_config where id = 1;

  if v_config.stage_mode not in ('LOBBY_QR', 'PITCHING') then
    raise exception 'VOTING_CLOSED' using errcode = 'P0001';
  end if;

  if v_config.investment_scope = 'ACTIVE_ONLY'
     and v_config.active_startup_id is distinct from p_startup_id then
    raise exception 'STARTUP_NOT_ACTIVE' using errcode = 'P0001';
  end if;

  -- (2) Satır kilidi: aynı yatırımcının diğer istekleri burada bekler.
  select * into v_investor
    from public.investors
   where id = p_investor_id
     for update;

  if not found then
    raise exception 'INVESTOR_NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Kötüye kullanım freni: aynı yatırımcıdan 100 ms içinde ikinci işlem yok.
  if v_investor.last_invested_at is not null
     and v_investor.last_invested_at > clock_timestamp() - interval '100 milliseconds' then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;

  -- (3) Bakiye kontrolü — kilit altında okunan değer üzerinden.
  if v_investor.remaining_budget < p_amount then
    raise exception 'INSUFFICIENT_FUNDS' using errcode = 'P0001';
  end if;

  -- (4) Hareketler
  update public.investors
     set remaining_budget = remaining_budget - p_amount,
         total_invested   = total_invested + p_amount,
         last_invested_at = clock_timestamp()
   where id = p_investor_id
  returning * into v_investor;

  update public.startups
     set total_raised = total_raised + p_amount
   where id = p_startup_id
  returning total_raised into v_total;

  if not found then
    raise exception 'STARTUP_NOT_FOUND' using errcode = 'P0001';  -- tüm transaction geri alınır
  end if;

  insert into public.investments (investor_id, startup_id, investor_nickname, amount)
  values (p_investor_id, p_startup_id, v_investor.nickname, p_amount)
  returning id into v_inv_id;

  return query select v_investor.remaining_budget, v_investor.total_invested, v_total, v_inv_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6b. RPC: execute_investment_for_device
--     Server Action'ın kullandığı giriş noktası. Yatırımcı kimliği istemciden
--     ASLA alınmaz (investments.investor_id herkese açıktır); cihaz parmak izinden
--     veritabanında çözülür ve aynı transaction içinde execute_investment çağrılır.
--     Tek round-trip → düşük gecikme.
-- -----------------------------------------------------------------------------

create or replace function public.execute_investment_for_device(
  p_fingerprint text,
  p_startup_id  uuid,
  p_amount      bigint
)
returns table (
  remaining_budget bigint,
  total_invested   bigint,
  startup_total    bigint,
  investment_id    uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select i.id into v_id from public.investors i where i.device_fingerprint = p_fingerprint;
  if v_id is null then
    raise exception 'INVESTOR_NOT_FOUND' using errcode = 'P0001';
  end if;
  return query select * from public.execute_investment(v_id, p_startup_id, p_amount);
end;
$$;

-- -----------------------------------------------------------------------------
-- 6c. RPC: reorder_startups — sürükle-bırak / yukarı-aşağı sıralama
--     Tüm girişim kimliklerini yeni sırayla alır; tek UPDATE ile atomik yazar.
--     Eksik/fazla/yinelenen kimlik → INVALID_ORDER (yarım sıralama olmaz).
-- -----------------------------------------------------------------------------

create or replace function public.reorder_startups(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected int;
begin
  -- Eşzamanlı iki admin sıralaması birbirinin üstüne yazmasın
  lock table public.startups in share row exclusive mode;

  select count(*) into v_expected from public.startups;

  if p_ids is null
     or cardinality(p_ids) <> v_expected
     or (select count(distinct x) from unnest(p_ids) x) <> v_expected
     or exists (select 1 from unnest(p_ids) x where not exists (select 1 from public.startups s where s.id = x)) then
    raise exception 'INVALID_ORDER' using errcode = 'P0001';
  end if;

  update public.startups s
     set pitch_order = t.ord
    from unnest(p_ids) with ordinality as t(id, ord)
   where s.id = t.id
     and s.pitch_order is distinct from t.ord::int;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. RPC: reset_event_data — prova verisini temizler
--    Varsayılan: yatırımcılar kalır, bakiyeleri güncel initial_budget'a döner.
--    p_delete_investors = true: yatırımcılar da silinir (etkinlik öncesi tam temizlik).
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
         data_version      = data_version + 1
   where id = 1;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. HERKESE AÇIK OKUMA RPC'LERİ (sahne ekranı)
--    investors tablosu kapalı olduğundan sayaç ve isim akışı buradan gelir.
--    Yalnızca takma ad ve zaman döner; parmak izi asla dönmez.
-- -----------------------------------------------------------------------------

create or replace function public.get_event_stats(p_recent_limit int default 12)
returns table (
  investor_count   bigint,
  investment_count bigint,
  total_invested   bigint,
  recent_joins     jsonb
)
language sql
security definer
set search_path = ''
stable
as $$
  select
    (select count(*) from public.investors),
    (select count(*) from public.investments),
    (select coalesce(sum(amount), 0)::bigint from public.investments),
    coalesce((
      select jsonb_agg(jsonb_build_object('nickname', r.nickname, 'joined_at', r.created_at)
                       order by r.created_at desc)
        from (select i.nickname, i.created_at
                from public.investors i
               order by i.created_at desc
               limit least(greatest(coalesce(p_recent_limit, 12), 0), 50)) r
    ), '[]'::jsonb);
$$;

create or replace function public.get_awards()
returns table (
  whale          jsonb,  -- Gecenin Balinası: tek seferde en büyük yatırım
  fastest_finger jsonb,  -- En Hızlı Parmak: en çok işlem yapan
  most_generous  jsonb,  -- En Cömert: toplamda en çok yatıran
  crowd_favorite jsonb   -- En Çok Destekçi: en fazla farklı yatırımcıya sahip girişim
)
language sql
security definer
set search_path = ''
stable
as $$
  select
    (select jsonb_build_object('nickname', v.investor_nickname, 'amount', v.amount, 'startup_id', v.startup_id)
       from public.investments v
      order by v.amount desc, v.created_at asc
      limit 1),
    (select jsonb_build_object('nickname', min(v.investor_nickname), 'count', count(*))
       from public.investments v
      group by v.investor_id
      order by count(*) desc, min(v.created_at) asc
      limit 1),
    (select jsonb_build_object('nickname', min(v.investor_nickname), 'amount', sum(v.amount))
       from public.investments v
      group by v.investor_id
      order by sum(v.amount) desc, min(v.created_at) asc
      limit 1),
    (select jsonb_build_object('startup_id', v.startup_id, 'backers', count(distinct v.investor_id))
       from public.investments v
      group by v.startup_id
      order by count(distinct v.investor_id) desc
      limit 1);
$$;

-- -----------------------------------------------------------------------------
-- 9. FONKSİYON YETKİLERİ
-- -----------------------------------------------------------------------------

revoke all on function public.register_or_get_investor(text, text)        from public, anon, authenticated;
revoke all on function public.execute_investment(uuid, uuid, bigint)       from public, anon, authenticated;
revoke all on function public.reset_event_data(boolean)                    from public, anon, authenticated;
revoke all on function public.get_event_stats(int)                         from public;
revoke all on function public.get_awards()                                 from public;
revoke all on function public.touch_updated_at()                           from public, anon, authenticated;
revoke all on function public.bump_data_version()                          from public, anon, authenticated;
revoke all on function public.execute_investment_for_device(text, uuid, bigint) from public, anon, authenticated;
revoke all on function public.reorder_startups(uuid[])                     from public, anon, authenticated;

grant execute on function public.execute_investment_for_device(text, uuid, bigint) to service_role;
grant execute on function public.reorder_startups(uuid[])                  to service_role;

grant execute on function public.register_or_get_investor(text, text)      to service_role;
grant execute on function public.execute_investment(uuid, uuid, bigint)    to service_role;
grant execute on function public.reset_event_data(boolean)                 to service_role;
grant execute on function public.get_event_stats(int)                      to anon, authenticated, service_role;
grant execute on function public.get_awards()                              to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 10. REALTIME
--     investors bilerek yayına eklenmez (gizli + her yatırımda UPDATE üretir).
-- -----------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['event_config', 'startups', 'investments'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
