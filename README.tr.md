# Indie Core Live Invest — Sanal Yatırım & Halk Oylaması

[English README](README.md)

Demo Day izleyicileri sahnedeki QR'ı okutur, kayıtsız/şifresiz katılır ve **Indie Coin ($IC)** ile girişimlere yatırım yapar. Dev ekranda canlı yatırım akışı, finalde sondan birinciye dramatik "Halk Oylaması Şampiyonu" açıklaması.

| Sayfa | Kim | Ne yapar |
|---|---|---|
| `/` (veya `/invest`) | İzleyici (mobil) | Takma ad veya "Anonim Melek" → +50K / +100K / +250K / ALL IN / özel miktar → portföy |
| `/stage` (veya `/screen`) | LED ekran (1920×1080 / 4K) | 5 sahne modu: QR Bekleme · Canlı Sunum · Oylama Kilitli · Sonuçlar Gizli · Büyük Açıklama |
| `/admin` | Yönetici | Live Director: sahne modu (1–5 kısayolları), sahneye al, kapsam, ses, girişim CRUD + sürükle-bırak sıralama, bütçe, çift onaylı sıfırlama |

**Teknoloji:** Next.js 16 (App Router, Server Actions, strict TypeScript) · Supabase (PostgreSQL, RLS, Realtime) · Zustand · Tailwind CSS 4 + shadcn/ui · Framer Motion · dnd-kit · zod

## Kurulum

1. **Supabase**: SQL Editor'de sırasıyla çalıştırın
   - [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) — tablolar, RLS, RPC'ler, Realtime (tekrar çalıştırmak güvenlidir)
   - [`supabase/migrations/002_realtime_config_only.sql`](supabase/migrations/002_realtime_config_only.sql) — Realtime yayınını `event_config` ile sınırlar
   - [`supabase/seed.sql`](supabase/seed.sql) — *yalnızca geliştirme*: demo girişimler + 20 sahte yatırımcı
2. `.env.example` → `.env.local` kopyalayıp doldurun:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...   # publishable/anon — tarayıcıda, yalnızca okuma
   SUPABASE_SERVICE_ROLE_KEY=...       # secret/service_role — YALNIZCA sunucu
   ADMIN_SECRET_KEY=...                # /admin anahtarı, en az 16 karakter
   NEXT_PUBLIC_SITE_URL=https://invest.gamedev.ist   # QR, OpenGraph ve kanonik adres (boşsa varsayılan)
   ```
3. `npm install && npm run dev`

## Deploy

Vercel projesi bu depoya bağlıdır: **`main`'e her push otomatik olarak production'a** (https://invest.gamedev.ist) çıkar; diğer dallar Vercel girişi gerektiren önizleme (preview) deploy'u üretir. Ortam değişkenleri Vercel → Project Settings → Environment Variables'tadır (`SUPABASE_SERVICE_ROLE_KEY` ve `ADMIN_SECRET_KEY` yalnızca Production, gizli).

## Komutlar

```
npm run seed -- --investors 150      # demo girişimler + 150 sahte yatırımcı ve yatırım
npm run simulate -- --rate 40        # canlı yatırım akışı, saniyede ~40 (Ctrl+C)
npm run stress                       # eşzamanlılık stres testi (aşağıya bakın)
npm run reset                        # yatırımlar silinir, bütçeler yenilenir
npm run reset -- --delete-investors  # yatırımcılar da silinir — ETKİNLİK ÖNCESİ BUNU ÇALIŞTIRIN
```

> ⚠️ Etkinlikten önce: Admin → **Etkinlik verilerini sıfırla** → "Yatırımcıları da sil" açık (veya `npm run reset -- --delete-investors`).

## Mimari

### Para hareketleri tamamen veritabanında, atomik
`execute_investment` RPC'si tek transaction'da: mod/kapsam kontrolü → yatırımcı satırı **`SELECT … FOR UPDATE`** ile kilit → bakiye kontrolü → `investors ↓`, `startups ↑`, `investments +1`. Kilit sırası hep `investors → startups` (deadlock yok). İstemcinin gösterdiği bakiye yalnızca iyimser bir tahmindir.

### Güvenlik
- Tarayıcı (anon) hiçbir tabloya **yazamaz**; `startups`, `event_config`, `investments` yalnızca okunur. `investors` tamamen kapalıdır.
- Yazma RPC'leri yalnızca `service_role`'e açıktır; her Server Action girdiyi `zod` ile doğrular.
- Cihaz kimliği: tarayıcıda rastgele UUID (`localStorage: ic_investor_token`); veritabanında yalnızca **SHA-256 özeti** tutulur. Yatırımcı kimliği istemciden asla kabul edilmez.
- Admin: imzalı, 12 saat geçerli, httpOnly `__Host-` cookie; IP başına giriş freni; her admin action'ı oturumu kendisi doğrular. Sıfırlama sunucuda da "SIFIRLA" onayı ister.
- Sunucu tarafı kötüye kullanım freni: aynı yatırımcıdan 100 ms içinde ikinci işlem reddedilir.

### Gerçek zamanlı yük stratejisi (300–500 kişi)
Supabase **Free** planında Realtime **200 eşzamanlı bağlantı / 100 mesaj/sn** ile sınırlıdır. Bu yüzden Realtime yalnızca az sayıdaki ekran için ve yalnızca `event_config` (mod değişikliği) için kullanılır (`002_realtime_config_only.sql`):
- **Telefonlar Realtime kullanmaz.** Tek satırlık `event_config`'i birincil anahtarla ~2,5 sn'de bir okur (rastgele kaydırmalı; Free planda API isteği sınırı yok). Mod değişikliği telefona ≲3 sn'de ulaşır; sunucu "yatırım kapalı" derse anında tazelenir. Girişim listesi yalnızca `data_version` değişince çekilir.
- **Sahne / admin**: Realtime yalnızca `event_config`; fon toplamları 1–1,5 sn'de bir toplu okunur (yatırım başına mesaj yok, en fazla saniyede bir yeniden çizim), yatırım akışı imleçli yoklama ile 0,8 sn'de bir gelir.
- **Mobil**: iyimser defter (bekleyen her yatırım ayrı kayıt; hata → yalnızca o kayıt geri alınır), 300 ms buton kısması, titreşim, uçan "−100K".
- **Sahne akışı**: saniyede en fazla ~3,5 balon; birikme "+N yatırım birden!" özetine katlanır; tekrarlar kimlikle ayıklanır; DOM ≤ 9 balon. 1920×1080 tuval GPU ile ölçeklenir.

> Etkinlik günü için öneri: Supabase'i **Pro**'ya yükseltmek (daha güçlü işlemci, 500 Realtime bağlantısı). Mimari Free planda da çalışacak şekilde tasarlandı.

### Takma ad denetimi
İsimler dev ekranda görünür: Unicode normalizasyonu, yön çeviren / sıfır genişlikli karakterlerin silinmesi, "zalgo" işaret sınırı, en fazla 4 emoji, en az bir harf/rakam ve temel TR/EN küfür filtresi (`src/server/nickname.ts`).

### Stres testi sonuçları (`npm run stress`, canlı Supabase, eu-central-1)
| Senaryo | Sonuç |
|---|---|
| 500 yatırımcı **aynı anda aynı** girişime | 500/500 başarılı, ~176 istek/sn, `total_raised` = Σ yatırımlar |
| 25 yarışçı × 25 eşzamanlı istek (her biri bakiyenin %60'ı) | Her yarışçıdan **tam 1** başarı, 600 istek doğru reddedildi — çifte harcama yok |
| Tutarlılık (525 yatırımcı) | Negatif bakiye 0 · `kalan + yatırılan = bütçe` ihlali 0 · defter/girişim toplamı ihlali 0 |

## Sahne akışı
1. **QR Bekleme** — salon dolarken dev QR, yeni katılanların isimleri, canlı sayaç.
2. Admin'de **Sahneye al** (veya "Sıradaki") → otomatik **Canlı Sunum**.
3. Sunumlar bitince **Oylama Kilitli** (3) → **Sonuçlar Gizli** (4).
4. **Büyük Açıklama** (5, onay ister) → 4. ve sonrası alttan üste açılır → 3., 2., 1. kürsüye konfeti ve fanfarla çıkar → Gecenin Balinası, En Hızlı Parmak, En Cömert Melek, Halkın Sevgilisi.

Sahne ekranında fare oynatılınca sağ üstte tam ekran / ses butonları görünür; ses için ekrana bir kez tıklanmalıdır (tarayıcı kuralı).
