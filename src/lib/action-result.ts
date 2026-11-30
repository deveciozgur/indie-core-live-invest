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
  | "UNKNOWN";

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: ActionErrorCode; fieldErrors?: Record<string, string> };

export const ERROR_MESSAGES: Record<ActionErrorCode, string> = {
  INVALID_FINGERPRINT: "Oturum bilgisi geçersiz. Sayfayı yenile.",
  INVALID_AMOUNT: "Geçersiz miktar.",
  VOTING_CLOSED: "Yatırımlar şu an kapalı.",
  STARTUP_NOT_ACTIVE: "Şu an sadece sahnedeki girişime yatırım yapılabiliyor.",
  STARTUP_NOT_FOUND: "Girişim bulunamadı.",
  INVESTOR_NOT_FOUND: "Oturumun sıfırlanmış, lütfen tekrar katıl.",
  INSUFFICIENT_FUNDS: "Bakiyen yetersiz.",
  RATE_LIMITED: "Biraz yavaş! Tekrar dene.",
  INVALID_ORDER: "Sıralama güncel değil, sayfayı yenileyip tekrar dene.",
  INVESTOR_BANNED: "Hesabın yönetici tarafından engellendi.",
  INVALID_NICKNAME: "Geçersiz takma ad.",
  UNAUTHORIZED: "Bu işlem için yönetici girişi gerekli.",
  LOGIN_LOCKED: "Çok fazla hatalı deneme. 10 dakika sonra tekrar dene.",
  INVALID_CREDENTIALS: "Anahtar hatalı.",
  ADMIN_NOT_CONFIGURED: "Sunucuda ADMIN_SECRET_KEY tanımlı değil veya çok kısa.",
  VALIDATION_FAILED: "Girilen bilgileri kontrol et.",
  CONFIRMATION_MISMATCH: "Onay metni eşleşmedi.",
  NOT_FOUND: "Kayıt bulunamadı.",
  UNKNOWN: "Bir şeyler ters gitti, tekrar dene.",
};

export function errorMessage(code: ActionErrorCode): string {
  return ERROR_MESSAGES[code];
}
