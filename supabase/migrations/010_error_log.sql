-- ════════════════════════════════════════════════════════════════════════════
-- 010 — Hata kaydı (Sentry yerine; ücretli hizmet ve yeni hesap gerektirmez)
--
-- Tarayıcı ve sunucu hataları bu tabloya yazılır; Admin → Sistem → "Son hatalar" kartı okur.
--
-- Gizlilik: IP, cihaz anahtarı, takma ad, çerez ya da tarayıcı kimliği SAKLANMAZ. Mesaj ve
-- yığın izi uygulama katmanında temizlenmiş gelir (src/lib/error-scrub.ts: kimlikler,
-- e-postalar, anahtar benzeri diziler ve uzun sayılar — yatırım tutarları dahil — maskelenir).
--
-- Sınırlar (log_error_event içinde, tek yazma yolu):
--   * Aynı hata (kaynak + yol + mesaj + yığının başı) tek satırdır; tekrarında sayaç artar.
--   * En çok 200 farklı hata satırı. Dolunca yeni hata YAZILMAZ (admin "Temizle" ile boşaltır).
--   * Dakikada en çok 30 yeni satır (hata fırtınası tabloyu ve veritabanını doldurmasın).
--   * 14 gündür görülmeyen satırlar yeni yazımda silinir.
--
-- Yetki: tablo anon/authenticated'a tamamen KAPALI (politika yok, yetki yok). Yazma ve temizleme
-- yalnızca service_role'e açık RPC'lerle yapılır.
--
-- Ekleyici ve idempotent: tekrar çalıştırılabilir. Kod bu tablo yokken de çalışır (kayıt sessizce
-- atlanır). Geri alma bloğu en altta (yorum satırı).
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.error_events (
  id          uuid        primary key default gen_random_uuid(),
  fingerprint text        not null unique check (char_length(fingerprint) = 32),
  source      text        not null check (source in ('client', 'server')),
  route       text        not null default '' check (char_length(route) <= 120),
  message     text        not null check (char_length(message) between 1 and 300),
  stack       text        not null default '' check (char_length(stack) <= 1500),
  build       text        not null default '' check (char_length(build) <= 40),
  count       int         not null default 1 check (count >= 1),
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);

create index if not exists error_events_last_seen_idx on public.error_events (last_seen desc);

alter table public.error_events enable row level security;
-- Supabase yeni tablolarda anon/authenticated'a tüm yetkileri verir → hepsini kaldır. Politika YOK.
revoke all on public.error_events from anon, authenticated;

-- -----------------------------------------------------------------------------
-- log_error_event — tek yazma yolu. true: yazıldı / sayaç arttı; false: sınır nedeniyle atıldı.
-- -----------------------------------------------------------------------------
create or replace function public.log_error_event(
  p_source  text,
  p_route   text,
  p_message text,
  p_stack   text default '',
  p_build   text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source  text := case when p_source = 'server' then 'server' else 'client' end;
  v_route   text := left(coalesce(p_route, ''), 120);
  v_message text := nullif(left(btrim(coalesce(p_message, '')), 300), '');
  v_stack   text := left(coalesce(p_stack, ''), 1500);
  v_build   text := left(coalesce(p_build, ''), 40);
  v_fp      text;
begin
  if v_message is null then
    return false;
  end if;

  v_fp := md5(v_source || '|' || v_route || '|' || v_message || '|' || left(v_stack, 200));

  -- Bilinen hata: yalnızca sayaç ve son görülme
  update public.error_events
     set count     = least(count + 1, 1000000),
         last_seen = now(),
         build     = v_build
   where fingerprint = v_fp;
  if found then
    return true;
  end if;

  -- Eş zamanlı yeni yazımlar sınırı birlikte aşmasın
  lock table public.error_events in share row exclusive mode;

  delete from public.error_events where last_seen < now() - interval '14 days';

  if (select count(*) from public.error_events) >= 200 then
    return false;
  end if;
  if (select count(*) from public.error_events where first_seen > now() - interval '1 minute') >= 30 then
    return false;
  end if;

  insert into public.error_events (fingerprint, source, route, message, stack, build)
  values (v_fp, v_source, v_route, v_message, v_stack, v_build)
  on conflict (fingerprint) do update
    set count = least(public.error_events.count + 1, 1000000), last_seen = now();
  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- clear_error_events — admin "Temizle". Silinen satır sayısını döner.
-- -----------------------------------------------------------------------------
create or replace function public.clear_error_events()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  delete from public.error_events where true;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.log_error_event(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.clear_error_events()                          from public, anon, authenticated;
grant execute on function public.log_error_event(text, text, text, text, text) to service_role;
grant execute on function public.clear_error_events()                          to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (gerekirse elle çalıştırın; kod tablo yokken de çalışır)
-- ════════════════════════════════════════════════════════════════════════════
-- drop function if exists public.clear_error_events();
-- drop function if exists public.log_error_event(text, text, text, text, text);
-- drop table if exists public.error_events;
