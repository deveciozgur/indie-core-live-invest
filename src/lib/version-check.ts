/**
 * Sürüm denetimi — saf mantık ve sabitler (kanca: src/hooks/use-version-check.ts).
 *
 * Amaç (Vercel Pro'daki Skew Protection'ın yerine): yeni bir dağıtımdan sonra açık kalan sayfa
 * eski koddadır ve Server Action çağrıları başarısız olur. Sayfa kendi sürüm kimliğini
 * /api/version ile karşılaştırır; farklıysa UYGUN BİR ANDA kendini yeniler.
 *
 * Güvenlik kuralları (etkinlikte 500 telefon ve sahne ekranı var):
 *  - Tek bir yanıtla harekete geçilmez: iki ardışık denetim de farklı sürüm göstermelidir.
 *  - Yatırım beklerken, bir alana yazarken ya da son saniyelerde dokunulmuşken yenilenmez.
 *  - Sahne yalnızca lobi modunda yenilenir; admin hiç yenilenmez (yalnızca uyarı gösterir).
 *  - Telefonlar aynı anda yenilenmesin diye rastgele bir gecikme eklenir.
 *  - Sekme başına 10 dakikada en fazla bir, oturum başına en fazla üç otomatik yenileme;
 *    sessionStorage yoksa hiç yenilenmez (döngü koruması).
 *  - Sürüm kimliği boşsa (yerel geliştirme) ya da NEXT_PUBLIC_AUTO_RELOAD=off ise devre dışıdır.
 */

export const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "";

/** Derleme zamanı kapatma anahtarı: denetim sürer, yalnızca otomatik yenileme yapılmaz. */
export const AUTO_RELOAD_ENABLED = process.env.NEXT_PUBLIC_AUTO_RELOAD !== "off";

// Yalnızca tarayıcı testleri için kısa süreler (playwright.config.ts); üretimde tanımsızdır
const FAST = process.env.NEXT_PUBLIC_VERSION_CHECK_FAST === "1";

export const TIMINGS = FAST
  ? { firstCheckMinMs: 500, firstCheckSpreadMs: 0, intervalMs: 1_000, intervalJitterMs: 0, resumeMinGapMs: 500, confirmGapMs: 500, idleMs: 2_000, tickMs: 250, spreadMs: 0 }
  : {
      firstCheckMinMs: 60_000,
      firstCheckSpreadMs: 60_000,
      intervalMs: 240_000,
      intervalJitterMs: 120_000,
      resumeMinGapMs: 30_000,
      /** İki farklı-sürüm yanıtı arasında en az bu kadar süre olmalı */
      confirmGapMs: 20_000,
      /** Son dokunuştan beri geçmesi gereken süre */
      idleMs: 10_000,
      tickMs: 2_000,
      /** Yenilemeden önce rastgele bekleme (yük yayma) */
      spreadMs: 20_000,
    };

export const FETCH_TIMEOUT_MS = 5_000;
export const RELOAD_MIN_GAP_MS = 10 * 60_000;
export const MAX_RELOADS_PER_SESSION = 3;
const STORAGE_KEY = "ic_version_reload";

/** Sunucunun bildirdiği sürüm, sayfanınkinden farklı mı? Boş kimlikler "bilinmiyor" sayılır. */
export function isDifferentBuild(current: string, remote: unknown): boolean {
  return typeof remote === "string" && remote !== "" && current !== "" && remote !== current;
}

export interface ReloadConditions {
  /** Ekrana özel koşul (telefon: bekleyen yatırım yok; sahne: lobi modu) */
  screenAllows: boolean;
  visible: boolean;
  /** Bir metin alanı odakta mı (tutar / ad yazılıyor) */
  typing: boolean;
  /** Son kullanıcı etkileşiminden beri geçen süre */
  idleForMs: number;
}

/** Şu an yenilemek güvenli mi? */
export function canReloadNow(c: ReloadConditions, idleMs: number = TIMINGS.idleMs): boolean {
  return c.screenAllows && c.visible && !c.typing && c.idleForMs >= idleMs;
}

interface ReloadRecord {
  at: number;
  count: number;
}

type MinimalStorage = Pick<Storage, "getItem" | "setItem">;

/**
 * Döngü koruması: izin varsa yenilemeyi kaydeder ve `true` döner. Depolama yoksa ya da
 * bozuksa `false` (korumasız yenileme yapılmaz).
 */
export function claimReload(storage: MinimalStorage | null | undefined, now: number): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as Partial<ReloadRecord>) : null;
    const at = typeof prev?.at === "number" ? prev.at : 0;
    const count = typeof prev?.count === "number" ? prev.count : 0;
    if (count >= MAX_RELOADS_PER_SESSION) return false;
    if (now - at < RELOAD_MIN_GAP_MS) return false;
    storage.setItem(STORAGE_KEY, JSON.stringify({ at: now, count: count + 1 } satisfies ReloadRecord));
    return true;
  } catch {
    return false;
  }
}
