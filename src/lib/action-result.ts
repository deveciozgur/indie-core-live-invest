import type { RpcErrorCode } from "@/types/database";

/**
 * Tüm Server Action'ların döndürdüğü tek tip sonuç.
 * Action'lar asla ham hata fırlatmaz; istemci her zaman `ok` alanına bakar.
 * (Bu dosya istemci tarafında da kullanılır — sunucuya özel bir şey içermez.)
 */

export type ActionErrorCode =
  | RpcErrorCode
  | "UNAUTHORIZED"
  | "LOGIN_LOCKED"
  | "INVALID_CREDENTIALS"
  | "ADMIN_NOT_CONFIGURED"
  | "VALIDATION_FAILED"
  | "CONFIRMATION_MISMATCH"
  | "NOT_FOUND"
  | "JOIN_RATE_LIMITED"
  | "REVEAL_IN_PROGRESS"
  | "UNKNOWN";

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: ActionErrorCode; fieldErrors?: Record<string, string> };

export const ERROR_MESSAGES: Record<ActionErrorCode, string> = {
  INVALID_FINGERPRINT: "Oturum bilgisi geçersiz. Lütfen sayfayı yenileyin.",
  INVALID_AMOUNT: "Geçersiz miktar.",
  INVALID_REQUEST: "İşlem doğrulanamadı. Lütfen tekrar deneyin.",
  VOTING_CLOSED: "Yatırımlar şu anda kapalı.",
  STARTUP_NOT_ACTIVE: "Şu anda yalnızca sahnedeki girişime yatırım yapılabilir.",
  STARTUP_NOT_FOUND: "Girişim bulunamadı.",
  INVESTOR_NOT_FOUND: "Oturumunuz sıfırlandı. Lütfen etkinliğe yeniden katılın.",
  INSUFFICIENT_FUNDS: "Yetersiz bakiye.",
  RATE_LIMITED: "Çok hızlı işlem yapıldı. Lütfen birkaç saniye sonra tekrar deneyin.",
  INVALID_ORDER: "Sıralama güncel değil. Lütfen sayfayı yenileyip tekrar deneyin.",
  INVESTOR_BANNED: "Hesabınız etkinlik yönetimi tarafından askıya alındı.",
  INVALID_NICKNAME: "Geçersiz takma ad.",
  REGISTRATION_CLOSED: "Yeni katılım şu anda kapalıdır. Etkinlik ekibiyle iletişime geçebilirsiniz.",
  STARTUP_HAS_INVESTMENTS: "Yatırım almış bir girişim silinemez. Silmek için önce etkinlik verilerini sıfırlayın.",
  UNAUTHORIZED: "Bu işlem için yönetici girişi gerekli.",
  LOGIN_LOCKED: "Çok fazla hatalı deneme yapıldı. Lütfen 10 dakika sonra tekrar deneyin.",
  INVALID_CREDENTIALS: "Yönetici anahtarı hatalı.",
  ADMIN_NOT_CONFIGURED: "Sunucuda ADMIN_SECRET_KEY tanımlı değil veya çok kısa.",
  VALIDATION_FAILED: "Lütfen girilen bilgileri kontrol edin.",
  CONFIRMATION_MISMATCH: "Onay metni eşleşmedi.",
  NOT_FOUND: "Kayıt bulunamadı.",
  JOIN_RATE_LIMITED: "Şu anda yoğun katılım isteği alıyoruz. Lütfen bir dakika sonra tekrar deneyin.",
  REVEAL_IN_PROGRESS: "Sonuçlar açıklanırken yatırımlar geçersiz kılınamaz (sahnedeki sıralama değişirdi). Yatırımcıyı yalnızca engelleyebilirsiniz.",
  UNKNOWN: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.",
};

export function errorMessage(code: ActionErrorCode): string {
  return ERROR_MESSAGES[code];
}
