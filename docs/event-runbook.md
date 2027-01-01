# Etkinlik günü runbook'u

Canlı Demo Day için adım adım kontrol listesi. Teknik ayrıntılar: `README.md`, `CLAUDE.md`.

## T-7 … T-2 gün

- [ ] **Son deploy.** Bekleyen Dependabot PR'larını ya şimdi birleştirin ya da etkinlik sonrasına bırakın. Bu tarihten sonra `main`'e push yok.
- [ ] **Supabase projesi aktif mi?** Supabase → `invest-gamedev-ist` (`onerbrksmucgiywyxcna`) → durum `ACTIVE_HEALTHY`. (Free plan 1 hafta hareketsiz projeyi duraklatır; GitHub Actions'taki **Uptime** işi 6 saatte bir `/api/health`'i çağırarak bunu önler — Actions sekmesinde son çalışmaların yeşil olduğunu kontrol edin.)
- [ ] **Admin anahtarı** Vercel → Settings → Environment Variables → `ADMIN_SECRET_KEY` ≥ 32 rastgele karakter. Değiştirirseniz yeniden deploy gerekir.
- [ ] **Girişimler** Admin → Girişimler: adlar, logolar, sunum sırası.
- [ ] **Migration'lar uygulandı mı?** `supabase/migrations/README.md` tablosunda "Applied" sütunu; 010 (hata kaydı) ve 011 (giriş sayacı) uygulanmadıysa özellikler sessizce kapalı kalır, uygulama çalışmaya devam eder.
- [ ] **Prova** (birkaç gerçek telefon + sahne ekranı): Lobi → Sunum (yatırım) → Kilit → Bekleyiş → Açıklama. Sesleri ve QR'ı salonda deneyin.
- [ ] **Provadan sonra sıfırla** (aşağıda).

## T-1 gün / etkinlik sabahı

- [ ] **Yedek:** `npm run backup` (veri, JSON → `backups/`, gitignore'da). Mümkünse ayrıca `pg_dump` (README → Backups).
- [ ] **Sıfırla:** Admin → Sistem → Sıfırla, "yatırımcıları da sil" işaretli (ya da `npm run reset -- --delete-investors`). Geri alınamaz.
- [ ] `/api/health` → `{"ok":true}`.
- [ ] Sahne bilgisayarı: `https://invest.gamedev.ist/stage` tam ekran, ses için bir kez tıklayın, admin'de ses açık.
- [ ] Admin cihazında giriş yapılı; yedek bir cihazda da.

## Kapılar açılınca

- [ ] Sahne **Lobi (QR)** modunda. Admin telemetri: Realtime "bağlı", "Yeni katılım / dk" izleniyor.
- [ ] **Deploy yok.** (Yeni build Server Action kimliklerini değiştirir; telefonlar bir kez yenilenerek kurtulur ama risk almayın.)
- Yine de bir deploy olursa: telefonlar birkaç dakika içinde, yatırım yapılmıyorken ve ekrana dokunulmuyorken kendiliğinden yenilenir; sahne yalnızca Lobi modundayken yenilenir; admin'de "Yeni sürüm yayında" uyarısı çıkar, **Yenile**'ye uygun bir anda siz basarsınız. Otomatik yenilemeyi kapatmak gerekirse Vercel'de `NEXT_PUBLIC_AUTO_RELOAD=off` ekleyip yeniden deploy edin.
- [ ] Oturma tamamlanınca **Admin → Sistem → Yeni katılım: kapalı**. (Oylama kilitlenince zaten kendiliğinden kapanır.)

## Şov sırasında

- Şüpheli takma ad / toplu katılım: Admin → Yatırımcılar → engelle (+ "yatırımları geçersiz kıl", varsayılan). Açıklama sırasında geçersiz kılma reddedilir — gerekiyorsa açıklamadan **önce** yapın.
- Bir admin cihazı kaybolursa: Admin → Sistem → **Diğer oturumları kapat**.
- Beklenmeyen bir davranış olursa: Admin → Sistem → **Son hatalar** (tarayıcı ve sunucu hataları, kişisel veri içermez). Kart kendiliğinden yenilenmez; "Yenile"ye basın.
- Telefon "bağlantı sorunu" derse: bakiye sunucudan yeniden çekilir; kullanıcı bakiyesini kontrol edip tekrar dener.
- Açıklamaya geçmeden önce **Kilit** (VOTING_LOCKED) adımını atlamayın: son saniye yatırımları kapanır, açıklama taze toplamlarla başlar.

## Bir şey ters giderse

| Belirti | Ne yapılır |
|---|---|
| Sahne "Yeniden bağlanıyor…" | 3 sn'de bir kendini yeniler. Sürerse sayfayı yenileyin. |
| Tüm site hata veriyor (yeni deploy sonrası) | Vercel → Deployments → önceki sağlam deploy → **Instant Rollback** (prova: ~5 sn'de devreye girdi). Sonra sorunu düzeltip **Promote** ile geri alın; rollback sonrası `main` push'ları otomatik yayına çıkmaz. |
| Supabase yanıt vermiyor | `/api/health` 503 döner. Supabase durum sayfası + proje durumunu kontrol edin; duraklatılmışsa "Restore". |
| Toplu sahte katılım | Katılımı kapatın; Vercel Firewall kuralı (`join`, 200/dk/IP) zaten sınırlar. |

## Etkinlik sonrası

- [ ] Admin → Sistem → **Etkinlik raporu (CSV)** indirin.
- [ ] `npm run backup` ile son durumu yedekleyin.
- [ ] Admin → Sistem → **Son hatalar** kartına bakın; not aldıktan sonra temizleyin.
- [ ] Ertelenen işler:
  - **Docker ile gerçek yerel Supabase** (isteğe bağlı): yalnızca Realtime'ı sınamak gerekirse. Elle deneme için `npm run dev:fake` yeterli.
- Ücretli hizmet gerektirmeden çözülenler (Ocak 2027): hata izleme → yerleşik hata kaydı (Son hatalar); admin girişi hız sınırı → veritabanındaki ortak sayaç; deneme veritabanı → `npm run dev:fake` ve tarayıcı testlerindeki sahte Supabase; Skew Protection → sayfaların sürümü kendi denetleyip uygun anda yenilenmesi.
