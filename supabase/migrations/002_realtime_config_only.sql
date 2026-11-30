-- =============================================================================
-- 002 — Realtime yayınını yalnızca event_config ile sınırla
--
-- Neden (denetim bulgusu, KRİTİK):
--   Supabase Free planında Realtime: 200 eşzamanlı bağlantı, 100 mesaj/sn.
--   500 telefon + her yatırımda startups UPDATE + investments INSERT yayını bu
--   sınırları aşar; 200'den sonraki telefonlar canlı güncelleme alamaz, yoğun
--   anlarda mesajlar düşer.
--
-- Yeni model:
--   - Telefonlar Realtime KULLANMAZ; tek satırlık event_config'i birincil anahtarla
--     periyodik okur (PostgREST, ucuz, Free planda istek sınırı yok).
--   - Sahne/admin: Realtime yalnızca event_config (mod değişikliği anında gelsin),
--     fon toplamları ve yatırım akışı toplu yoklama ile (saniyede ~1–2 istek).
--   - startups/investments yayından çıkınca yoğun anlarda WAL çözümleme yükü de düşer.
-- =============================================================================

do $$
declare t text;
begin
  foreach t in array array['startups', 'investments'] loop
    begin
      execute format('alter publication supabase_realtime drop table public.%I', t);
    exception when undefined_object then null;  -- zaten yayında değil
    end;
  end loop;

  begin
    alter publication supabase_realtime add table public.event_config;
  exception when duplicate_object then null;
  end;
end $$;

-- Sahne akışının "son yatırımlar" yoklaması created_at üzerinden aralık okur;
-- 001'deki investments_created_at_idx bunu karşılar. Admin'in sık okuduğu küçük
-- event_config FK'si için index (performans denetimi önerisi).
create index if not exists event_config_active_startup_idx on public.event_config (active_startup_id);
