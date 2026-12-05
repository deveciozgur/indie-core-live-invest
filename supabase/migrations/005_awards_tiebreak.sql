-- ════════════════════════════════════════════════════════════════════════════
-- 005 — get_awards: tam deterministik eşitlik kuralları
--
-- "En Geniş Destekçi Tabanı" (crowd_favorite) yalnızca destekçi sayısına göre
-- sıralanıyordu; eşitlikte Postgres her çağrıda farklı satır döndürebilir. Sahne,
-- moderasyon sonrası ödülleri yeniden çektiğinde ödül canlı yayında başka bir
-- girişime atlayabiliyordu. Diğer ödüllere de son çare olarak kimlik eklendi.
-- Gövde 003 ile aynı (engellenenler hariç); yalnızca ORDER BY'lar genişletildi.
-- Idempotent.
-- ════════════════════════════════════════════════════════════════════════════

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
       from v order by v.amount desc, v.created_at asc, v.id asc limit 1),
    (select jsonb_build_object('nickname', min(v.investor_nickname), 'count', count(*))
       from v group by v.investor_id order by count(*) desc, min(v.created_at) asc, v.investor_id asc limit 1),
    (select jsonb_build_object('nickname', min(v.investor_nickname), 'amount', sum(v.amount))
       from v group by v.investor_id order by sum(v.amount) desc, min(v.created_at) asc, v.investor_id asc limit 1),
    (select jsonb_build_object('startup_id', v.startup_id, 'backers', count(distinct v.investor_id))
       from v group by v.startup_id order by count(distinct v.investor_id) desc, sum(v.amount) desc, v.startup_id asc limit 1);
$$;

revoke all on function public.get_awards() from public;
grant execute on function public.get_awards() to anon, authenticated, service_role;
