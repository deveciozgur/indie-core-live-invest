import "server-only";

/**
 * CSV hücre/satır yardımcıları (etkinlik raporu). "use server" dosyası yalnızca async
 * fonksiyon dışa aktarabildiği için ayrı modülde; birim testleri de buradan çağırır.
 */

export type CsvValue = string | number | boolean | null | undefined;

/** RFC 4180 + Excel formül enjeksiyonuna karşı (=,+,-,@ ile başlayan metinler) koruma */
export function cell(v: CsvValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "Evet" : "Hayır";
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";,\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Alan ayırıcı ";" (Türkçe Excel liste ayırıcısı). */
export const row = (...cols: CsvValue[]) => cols.map(cell).join(";");
