-- ════════════════════════════════════════════════════════════════════════════
-- 009 — Yatırım için tekrar koruması (idempotency, sağlık denetimi REL-01)
--
-- Telefon her yatırım için zaten bir uuid üretiyor (iyimser kayıt kimliği). Bu migration
-- o kimliği yatırımın birincil anahtarı yapar (`investments.id`):
--  - execute_investment(…, p_investment_id) → insert'te bu kimliği kullanır.
--  - execute_investment_for_device(…, p_request_id):
--      yatırımcı satırını kilitler (FOR UPDATE, kilit sırası yine investors → startups),
--      sonra bu kimlikle bir yatırım VAR MI bakar:
--        • varsa ve bu yatırımcınınsa → tekrar ÜCRET KESMEDEN güncel bakiyeyi döner;
--        • başka yatırımcınınsa → 'INVALID_REQUEST';
--        • yoksa → normal yatırım.
--    Kilit sayesinde aynı kimlikle eşzamanlı iki çağrı sıraya girer; birincil anahtar da
--    son güvencedir. Böylece istemci "bağlantı koptu, yanıt gelmedi" durumunda AYNI
--    kimlikle güvenle tekrar deneyebilir.
--
-- Geriye uyumlu: yeni parametreler `default null`. Eski kod (3 adlandırılmış argüman) ve
-- scripts/ aynı fonksiyona düşer ve eskisi gibi çalışır. Belirsizlik olmaması için eski
-- 3 argümanlı imzalar silinip 4 argümanlı olarak yeniden oluşturulur — betiği BÜTÜN
-- olarak (tek transaction) çalıştırın. Yeni kodu deploy etmeden ÖNCE uygulayın.
-- Idempotent: tekrar çalıştırılabilir. Geri alma bloğu en altta (yorum satırı).
-- ════════════════════════════════════════════════════════════════════════════

drop function if exists public.execute_investment_for_device(text, uuid, bigint);
drop function if exists public.execute_investment(uuid, uuid, bigint);

-- -----------------------------------------------------------------------------
-- 1. execute_investment — 001'deki gövdenin aynısı; yalnızca insert'te p_investment_id
-- -----------------------------------------------------------------------------
create or replace function public.execute_investment(
  p_investor_id   uuid,
  p_startup_id    uuid,
  p_amount        bigint,
  p_investment_id uuid default null
)
returns table(remaining_budget bigint, total_invested bigint, startup_total bigint, investment_id uuid)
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

  insert into public.investments (id, investor_id, startup_id, investor_nickname, amount)
  values (coalesce(p_investment_id, gen_random_uuid()), p_investor_id, p_startup_id, v_investor.nickname, p_amount)
  returning id into v_inv_id;

  return query select v_investor.remaining_budget, v_investor.total_invested, v_total, v_inv_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. execute_investment_for_device — tekrar kontrolü burada
-- -----------------------------------------------------------------------------
create or replace function public.execute_investment_for_device(
  p_fingerprint text,
  p_startup_id  uuid,
  p_amount      bigint,
  p_request_id  uuid default null
)
returns table(remaining_budget bigint, total_invested bigint, startup_total bigint, investment_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_investor public.investors;
  v_prev     public.investments;
begin
  select * into v_investor from public.investors i where i.device_fingerprint = p_fingerprint;
  if not found then
    raise exception 'INVESTOR_NOT_FOUND' using errcode = 'P0001';
  end if;

  if p_request_id is not null then
    -- Aynı istek eşzamanlı gelirse sıraya girsin (execute_investment de aynı satırı kilitler)
    select * into v_investor from public.investors where id = v_investor.id for update;

    select * into v_prev from public.investments where id = p_request_id;
    if found then
      if v_prev.investor_id is distinct from v_investor.id then
        raise exception 'INVALID_REQUEST' using errcode = 'P0001';
      end if;
      -- Daha önce işlenmiş → ücret kesmeden güncel durumu dön
      return query
        select v_investor.remaining_budget,
               v_investor.total_invested,
               (select s.total_raised from public.startups s where s.id = v_prev.startup_id),
               v_prev.id;
      return;
    end if;
  end if;

  return query select * from public.execute_investment(v_investor.id, p_startup_id, p_amount, p_request_id);
end;
$$;

revoke all on function public.execute_investment(uuid, uuid, bigint, uuid)             from public, anon, authenticated;
revoke all on function public.execute_investment_for_device(text, uuid, bigint, uuid)  from public, anon, authenticated;
grant execute on function public.execute_investment(uuid, uuid, bigint, uuid)            to service_role;
grant execute on function public.execute_investment_for_device(text, uuid, bigint, uuid) to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (gerekirse elle, BÜTÜN olarak çalıştırın)
-- Önce bu migration'dan ÖNCEKİ koda dönün (yeni kod p_request_id gönderir).
-- ════════════════════════════════════════════════════════════════════════════
-- drop function if exists public.execute_investment_for_device(text, uuid, bigint, uuid);
-- drop function if exists public.execute_investment(uuid, uuid, bigint, uuid);
-- ardından 001_init.sql'deki "6. RPC: execute_investment" ve "6b. execute_investment_for_device"
-- bölümlerini ve aynı dosyadaki ilgili revoke/grant satırlarını yeniden çalıştırın.
