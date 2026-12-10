import "server-only";

import { z } from "zod";
import { INVESTMENT_SCOPES, STAGE_MODES } from "@/types/database";
import { emojiCount, isOffensive, NICKNAME_RULES, sanitizeNickname } from "@/server/nickname";

/**
 * Sunucu tarafı girdi doğrulama. İstemciden gelen HİÇBİR değere güvenilmez;
 * TypeScript tipleri çalışma zamanında koruma sağlamaz.
 */

/** Postgres BIGINT güvenli sınırı (JS Number.MAX_SAFE_INTEGER altında). */
const MAX_AMOUNT = 1_000_000_000_000;

/** Sahne duyuru bandı: boş → kaldır. Satır sonları tek boşluğa indirgenir. */
export const tickerSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(z.string().max(200, "Duyuru en fazla 200 karakter olabilir."));

export const uuidSchema = z.uuid({ error: "Geçersiz kimlik." });

/** localStorage'daki cihaz anahtarı — istemcide `uuid()` (src/lib/uuid.ts) ile üretilir. */
export const deviceTokenSchema = z.uuid({ error: "Geçersiz cihaz anahtarı." });

export const nicknameSchema = z
  .string()
  .max(200, "Takma ad çok uzun.") // temizlemeden önce kaba sınır (bellek/işlem)
  .transform(sanitizeNickname)
  .pipe(
    z
      .string()
      .min(1, "Takma ad boş olamaz.")
      .max(32, "Takma ad en fazla 32 karakter olabilir.")
      .refine((s) => /[\p{L}\p{N}]/u.test(s), "Takma ad en az bir harf veya rakam içermelidir.")
      .refine((s) => emojiCount(s) <= NICKNAME_RULES.MAX_EMOJI, `En fazla ${NICKNAME_RULES.MAX_EMOJI} emoji kullanabilirsiniz.`)
      .refine((s) => !isOffensive(s), "Bu takma ad sahnede gösterilemez; lütfen farklı bir ad girin."),
  );

export const amountSchema = z
  .number({ error: "Geçersiz tutar." })
  .int("Tutar tam sayı olmalıdır.")
  .positive("Tutar sıfırdan büyük olmalıdır.")
  .max(MAX_AMOUNT, "Tutar izin verilen sınırı aşıyor.");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `En fazla ${max} karakter.`)
    .optional()
    .transform((s) => s ?? "");

export const startupInputSchema = z.object({
  name: z.string().trim().min(1, "Girişim adı zorunlu.").max(80, "En fazla 80 karakter."),
  tagline: optionalText(140),
  description: optionalText(600),
  founders: optionalText(200).transform((s) => (s === "" ? null : s)),
  logo_url: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((s) => (s ? s : null))
    .refine((s) => s === null || /^https:\/\/\S+$/i.test(s), "Logo adresi https:// ile başlamalı."),
  pitch_order: z.number().int().min(0).max(10_000).optional(),
});
export type StartupInput = z.input<typeof startupInputSchema>;

export const stageModeSchema = z.enum(STAGE_MODES);
export const investmentScopeSchema = z.enum(INVESTMENT_SCOPES);
export const initialBudgetSchema = amountSchema;

/** Admin telemetrisi: dakikada bu kadar yeni katılım "olağandışı" sayılır (DB check ile aynı aralık). */
export const joinAlertSchema = z
  .number({ error: "Geçersiz eşik." })
  .int("Eşik tam sayı olmalı.")
  .min(1, "Eşik en az 1 olmalı.")
  .max(10_000, "Eşik en fazla 10.000 olabilir.");

export const reorderSchema = z.array(uuidSchema).min(1).max(500);

export { RESET_CONFIRMATION } from "@/lib/constants";

/** Zod hatalarını { alan: ilk mesaj } biçimine çevirir (form alanlarında göstermek için). */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    out[key] ??= issue.message;
  }
  return out;
}
