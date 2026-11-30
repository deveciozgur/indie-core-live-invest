-- =============================================================================
-- Indie Core Live Invest — seed (yalnızca GELİŞTİRME / PROVA için)
--
-- 001_init.sql'den sonra çalıştırın. Tekrar çalıştırılabilir: önce tüm verileri siler.
-- Üretimde etkinlik öncesi:  select public.reset_event_data(true);
-- =============================================================================

begin;

-- Temiz başlangıç
truncate table public.investments, public.investors restart identity cascade;
update public.event_config set active_startup_id = null where id = 1;
delete from public.startups where true;

-- -----------------------------------------------------------------------------
-- 1. Demo girişimler
-- -----------------------------------------------------------------------------
insert into public.startups (name, tagline, description, founders, pitch_order) values
  ('Pixel Forge',  'Bağımsız geliştiriciler için AI destekli sprite stüdyosu', 'Konsept çizimden animasyonlu sprite sheet''e dakikalar içinde.',           'Ece Kaya, Mert Demir',        1),
  ('Loot Loop',    'Roguelike oyunlar için canlı ekonomi motoru',              'Oyun içi ekonomiyi oyuncu davranışına göre gerçek zamanlı dengeler.',     'Can Yılmaz',                  2),
  ('Questly',      'Topluluk görevleriyle Discord''u oyuna çevir',             'Sunucu üyeleri için gamified görev ve rozet sistemi.',                     'Zeynep Arslan, Bora Şahin',   3),
  ('NeonNet',      'Mobil multiplayer için 5 dakikada backend',                'Matchmaking, lobi ve senkronizasyon tek SDK''da.',                         'Deniz Öztürk',                4),
  ('Voxel Valley', 'Çocuklar için kodlama öğreten sandbox oyun',               'Bloklarla mantık kur, dünyanı programla.',                                 'Selin Aydın, Emre Koç',       5);

-- -----------------------------------------------------------------------------
-- 2. Etkinlik ayarı — seed yatırımları için geçici olarak PITCHING + tüm girişimler
-- -----------------------------------------------------------------------------
update public.event_config
   set stage_mode       = 'PITCHING',
       investment_scope = 'ALL_STARTUPS',
       initial_budget   = 1000000,
       data_version     = data_version + 1
 where id = 1;

-- -----------------------------------------------------------------------------
-- 3. Sahte yatırımcılar + yatırımlar
--    Doğrudan INSERT yerine üretimdeki RPC'ler kullanılır; böylece seed aynı
--    zamanda atomik yolun bir duman testidir (bakiyeler tutarlı olmak zorunda).
-- -----------------------------------------------------------------------------
do $$
declare
  v_names    text[] := array['Ahmet Y.','Ayşe K.','Mehmet D.','Elif S.','Can B.','Zeynep T.','Burak Ö.',
                             'Deniz A.','Emre Ç.','Selin G.','Mert U.','Ece P.','Oğuz H.','İrem N.',
                             'Kaan E.','Defne R.','Arda İ.','Yağmur V.','Barış L.','Melis Z.'];
  v_amounts  bigint[] := array[50000, 100000, 100000, 250000, 250000, 500000];
  v_startups uuid[];
  v_weights  int[] := array[2, 3, 6, 4, 5];  -- sıralama ilginç olsun diye farklı popülerlik
  v_inv      uuid;
  v_pick     int;
  v_roll     int;
  i int; j int; k int;
begin
  select array_agg(id order by pitch_order) into v_startups from public.startups;

  for i in 1 .. array_length(v_names, 1) loop
    select investor_id into v_inv
      from public.register_or_get_investor('seed-device-' || lpad(i::text, 8, '0') || '-xxxx', v_names[i]);

    for j in 1 .. (1 + (i % 3)) loop
      -- ağırlıklı rastgele girişim seçimi (deterministik: i,j'ye bağlı)
      v_roll := ((i * 7 + j * 13) % 20) + 1;
      v_pick := 1;
      k := v_weights[1];
      while v_roll > k and v_pick < array_length(v_startups, 1) loop
        v_pick := v_pick + 1;
        k := k + v_weights[v_pick];
      end loop;

      -- Seed tek transaction'da koştuğu için now() sabittir; rate-limit freni
      -- clock_timestamp() kullanır, yine de güvenli olsun diye son işlemi temizle.
      update public.investors set last_invested_at = null where id = v_inv;

      perform public.execute_investment(v_inv, v_startups[v_pick], v_amounts[((i + j) % 6) + 1]);
    end loop;
  end loop;
end $$;

-- Sahne lobi moduna döner (yatırımlar açık kalır)
update public.event_config set stage_mode = 'LOBBY_QR' where id = 1;

-- -----------------------------------------------------------------------------
-- 4. Tutarlılık kontrolü — bir şey yanlışsa seed tamamen geri alınır
-- -----------------------------------------------------------------------------
do $$
declare v_bad int;
begin
  select count(*) into v_bad
    from public.investors i
   where i.remaining_budget + i.total_invested <> 1000000
      or i.total_invested <> coalesce((select sum(amount) from public.investments v where v.investor_id = i.id), 0);
  if v_bad > 0 then
    raise exception 'SEED_INCONSISTENT: % yatırımcı bakiyesi tutarsız', v_bad;
  end if;

  select count(*) into v_bad
    from public.startups s
   where s.total_raised <> coalesce((select sum(amount) from public.investments v where v.startup_id = s.id), 0);
  if v_bad > 0 then
    raise exception 'SEED_INCONSISTENT: % girişim toplamı tutarsız', v_bad;
  end if;
end $$;

commit;
