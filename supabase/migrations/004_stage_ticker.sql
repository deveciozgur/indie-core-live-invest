-- ════════════════════════════════════════════════════════════════════════════
-- 004 — Sahne duyuru bandı (ticker)
--
-- Admin'in dev sahne ekranının altına gönderdiği kısa duyuru. Tek satırlık
-- event_config'te tutulur: sahne/admin Realtime ile anında alır; telefonlar
-- event_config'i zaten yokladığı için ek istek yoktur ve data_version ARTMAZ
-- (500 telefonun girişim listesini yeniden çekmesine gerek yok).
-- Yazma yalnızca service_role ile (Server Action → runAdmin); anon yalnızca okur.
-- Idempotent: tekrar çalıştırılabilir.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.event_config
  add column if not exists ticker_message text;

alter table public.event_config
  drop constraint if exists event_config_ticker_message_len;
alter table public.event_config
  add constraint event_config_ticker_message_len
  check (ticker_message is null or char_length(ticker_message) between 1 and 200);
