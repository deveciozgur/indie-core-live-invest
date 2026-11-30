-- =============================================================================
-- 003 — Yatırımcı moderasyonu: admin'den ad değiştirme ve engelleme
--
-- İsimler dev LED ekranda görünür. Otomatik filtre her şeyi yakalayamaz; yönetici
-- bir adı anında değiştirebilmeli veya yatırımcıyı engelleyebilmelidir.
--
--  - investors.is_banned: engellenen yatırımcı yeni yatırım YAPAMAZ (execute_investment),
--    adı herkese açık hiçbir yerde görünmez (akış, lobi, ödüller → "Gizli Melek").
--  - Engellerken isteğe bağlı olarak yatırımları GERİ ALINABİLİR (çoklu hesapla hile vb.):
--    girişim toplamları düşer, bakiye iade edilir — tek transaction'da.
--  - Ad değişikliği investments.investor_nickname kopyalarını da günceller.
--  - Her moderasyon data_version'ı artırır → sahne akışı ve lobi eski adı anında bırakır.
-- =============================================================================

alter table public.investors add column if not exists is_banned boolean not null default false;

-- Herkese açık yerlerde engelli yatırımcının yerine görünen ad
create or replace function public.masked_nickname()
returns text language sql immutable set search_path = '' as $$ select 'Gizli Melek'::text $$;

-- -----------------------------------------------------------------------------
-- register_or_get_investor — dönüşe is_banned eklendi (dönüş tipi değiştiği için yeniden oluşturulur)
-- -----------------------------------------------------------------------------
drop function if exists public.register_or_get_investor(text, text);

create function public.register_or_get_investor(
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
    select i.id, i.nickname, i.remaining_budget, i.total_invested, coalesce(i.id = v_id, false), i.is_banned
      from public.investors i
     where i.device_fingerprint = p_fingerprint;
end;
$$;

revoke all on function public.register_or_get_investor(text, text) from public, anon, authenticated;
grant execute on function public.register_or_get_investor(text, text) to service_role;

-- -----------------------------------------------------------------------------
-- execute_investment — engelli yatırımcı yatırım yapamaz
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

  select * into v_investor from public.investors where id = p_investor_id for update;

  if not found then
    raise exception 'INVESTOR_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_investor.is_banned then
    raise exception 'INVESTOR_BANNED' using errcode = 'P0001';
  end if;

  if v_investor.last_invested_at is not null
     and v_investor.last_invested_at > clock_timestamp() - interval '100 milliseconds' then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;

  if v_investor.remaining_budget < p_amount then
    raise exception 'INSUFFICIENT_FUNDS' using errcode = 'P0001';
  end if;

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
    raise exception 'STARTUP_NOT_FOUND' using errcode = 'P0001';
  end if;

  insert into public.investments (investor_id, startup_id, investor_nickname, amount)
  values (p_investor_id, p_startup_id, v_investor.nickname, p_amount)
  returning id into v_inv_id;

  return query select v_investor.remaining_budget, v_investor.total_invested, v_total, v_inv_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- admin_rename_investor
-- -----------------------------------------------------------------------------
create or replace function public.admin_rename_investor(p_investor_id uuid, p_nickname text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nick   text := nullif(left(btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g')), 32), '');
  v_banned boolean;
begin
  if v_nick is null then
    raise exception 'INVALID_NICKNAME' using errcode = 'P0001';
  end if;

  update public.investors set nickname = v_nick where id = p_investor_id returning is_banned into v_banned;
  if not found then
    raise exception 'INVESTOR_NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Engelliyse herkese açık kopyalar gizli kalır
  if not v_banned then
    update public.investments set investor_nickname = v_nick where investor_id = p_investor_id;
  end if;

  update public.event_config set data_version = data_version + 1 where id = 1;
end;
$$;

-- -----------------------------------------------------------------------------
-- admin_set_investor_banned
--   p_void_investments = true → yatırımları silinir, girişim toplamları düşer,
--   bakiye iade edilir. Kilit sırası execute_investment ile aynı: investors → startups.
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_investor_banned(
  p_investor_id      uuid,
  p_banned           boolean,
  p_void_investments boolean default false
)
returns table (voided_count bigint, voided_amount bigint)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_inv    public.investors;
  v_count  bigint := 0;
  v_amount bigint := 0;
begin
  select * into v_inv from public.investors where id = p_investor_id for update;
  if not found then
    raise exception 'INVESTOR_NOT_FOUND' using errcode = 'P0001';
  end if;

  update public.investors set is_banned = p_banned where id = p_investor_id;

  if p_banned and p_void_investments then
    select count(*), coalesce(sum(amount), 0) into v_count, v_amount
      from public.investments where investor_id = p_investor_id;

    -- Girişim toplamlarını düş (kimlik sırasıyla kilitle → iki eşzamanlı iptal birbirini kilitlemez)
    perform 1 from public.startups s
     where s.id in (select startup_id from public.investments where investor_id = p_investor_id)
     order by s.id for update;

    update public.startups s
       set total_raised = greatest(0, s.total_raised - x.amount)
      from (select startup_id, sum(amount) as amount
              from public.investments where investor_id = p_investor_id
             group by startup_id) x
     where s.id = x.startup_id;

    delete from public.investments where investor_id = p_investor_id;

    -- Gerçekten silinen tutar kadar iade (defter tutarlılığı: kalan + yatırılan = bütçe)
    update public.investors
       set remaining_budget = remaining_budget + v_amount,
           total_invested   = greatest(0, total_invested - v_amount)
     where id = p_investor_id;
  end if;

  -- Herkese açık kopyalar: engellenince maskele, kaldırılınca gerçek adı geri yükle
  update public.investments
     set investor_nickname = case when p_banned then public.masked_nickname() else v_inv.nickname end
   where investor_id = p_investor_id;

  update public.event_config set data_version = data_version + 1 where id = 1;

  return query select v_count, v_amount;
end;
$$;

revoke all on function public.masked_nickname() from public, anon, authenticated;
revoke all on function public.admin_rename_investor(uuid, text) from public, anon, authenticated;
revoke all on function public.admin_set_investor_banned(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.admin_rename_investor(uuid, text) to service_role;
grant execute on function public.admin_set_investor_banned(uuid, boolean, boolean) to service_role;
grant execute on function public.masked_nickname() to service_role;

-- -----------------------------------------------------------------------------
-- Herkese açık istatistik/ödüller: engelli yatırımcılar görünmez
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
    (select count(*) from public.investors where not is_banned),
    (select count(*) from public.investments),
    (select coalesce(sum(amount), 0)::bigint from public.investments),
    coalesce((
      select jsonb_agg(jsonb_build_object('nickname', r.nickname, 'joined_at', r.created_at)
                       order by r.created_at desc)
        from (select i.nickname, i.created_at
                from public.investors i
               where not i.is_banned
               order by i.created_at desc
               limit least(greatest(coalesce(p_recent_limit, 12), 0), 50)) r
    ), '[]'::jsonb);
$$;

create or replace function public.get_awards()
returns table (
  whale          jsonb,
  fastest_finger jsonb,
  most_generous  jsonb,
  crowd_favorite jsonb
)
language sql
security definer
set search_path = ''
stable
as $$
  with v as (
    select x.* from public.investments x
      join public.investors i on i.id = x.investor_id
     where not i.is_banned
  )
  select
    (select jsonb_build_object('nickname', v.investor_nickname, 'amount', v.amount, 'startup_id', v.startup_id)
       from v order by v.amount desc, v.created_at asc limit 1),
    (select jsonb_build_object('nickname', min(v.investor_nickname), 'count', count(*))
       from v group by v.investor_id order by count(*) desc, min(v.created_at) asc limit 1),
    (select jsonb_build_object('nickname', min(v.investor_nickname), 'amount', sum(v.amount))
       from v group by v.investor_id order by sum(v.amount) desc, min(v.created_at) asc limit 1),
    (select jsonb_build_object('startup_id', v.startup_id, 'backers', count(distinct v.investor_id))
       from v group by v.startup_id order by count(distinct v.investor_id) desc limit 1);
$$;

revoke all on function public.get_event_stats(int) from public;
revoke all on function public.get_awards() from public;
grant execute on function public.get_event_stats(int) to anon, authenticated, service_role;
grant execute on function public.get_awards() to anon, authenticated, service_role;

-- Admin listesi için (ad araması + en yeniler)
create index if not exists investors_nickname_lower_idx on public.investors (lower(nickname));
