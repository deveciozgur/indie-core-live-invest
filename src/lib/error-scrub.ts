/**
 * Hata kaydına yazılacak metni temizler (tarayıcıda ve sunucuda aynı kurallar).
 *
 * Amaç: kayıtta kişisel veri, anahtar ya da yatırım tutarı KALMASIN. Hata mesajları bazen
 * değişken değerlerini içerir ("… 250000 …", "… 3f2a… bulunamadı"); burada maskelenir.
 * Maskelenen değerler aynı hatanın tekrarlarının tek satırda toplanmasını da sağlar.
 */

export const MAX_MESSAGE = 300;
export const MAX_STACK = 1500;
export const MAX_ROUTE = 120;
const STACK_LINES = 8;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const EMAIL = /[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi;
// Cihaz parmak izi ("v1:" + özet) ve benzeri önekli kimlikler
const FINGERPRINT = /\b(?:v1|sim):[\w:-]{8,}/g;
// JWT, API anahtarı, özet: 24+ karakterlik kesintisiz harf/rakam dizileri
const TOKEN = /\b[A-Za-z0-9_-]{24,}\b/g;
// 4+ haneli sayılar, binlik ayraçlı olanlar dahil (1.000.000 / 250,000 / 250000)
const BIG_NUMBER = /\d{1,3}(?:[.,\s]\d{3})+|\d{4,}/g;
const QUERY = /\?[^\s)"']*/g;

export function scrubText(input: unknown, max: number): string {
  let text = typeof input === "string" ? input : "";
  text = text
    .replace(QUERY, "")
    .replace(UUID, "[kimlik]")
    .replace(EMAIL, "[e-posta]")
    .replace(FINGERPRINT, "[cihaz]")
    .replace(TOKEN, "[gizli]")
    .replace(BIG_NUMBER, "[sayı]")
    .replace(/[ \t]+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max) : text;
}

/** Yığın izi: ilk birkaç satır; alan adı ve mutlak yollar kısaltılır. */
export function scrubStack(input: unknown): string {
  if (typeof input !== "string" || !input) return "";
  const lines = input
    .split("\n")
    .slice(0, STACK_LINES)
    .map((line) =>
      line
        .replace(/https?:\/\/[^/\s)]+/g, "")
        .replace(/(?:[A-Za-z]:)?[\\/][^\s):]*[\\/]node_modules[\\/]/g, "node_modules/")
        .replace(/file:\/\/\/?[^\s)]*?[\\/](src|\.next)[\\/]/g, "$1/"),
    )
    .join("\n");
  return scrubText(lines.replace(/\n/g, " ⏎ "), MAX_STACK);
}

/** Yalnızca yol: sorgu ve parça atılır (takma ad, jeton vb. taşıyabilir). */
export function scrubRoute(input: unknown): string {
  if (typeof input !== "string" || !input) return "";
  const path = input.split(/[?#]/)[0] ?? "";
  return scrubText(path.startsWith("/") ? path : `/${path}`, MAX_ROUTE);
}

export interface ScrubbedError {
  message: string;
  stack: string;
  route: string;
}

export function scrubError(raw: { message?: unknown; stack?: unknown; route?: unknown }): ScrubbedError | null {
  const message = scrubText(raw.message, MAX_MESSAGE);
  if (!message) return null;
  return { message, stack: scrubStack(raw.stack), route: scrubRoute(raw.route) };
}
