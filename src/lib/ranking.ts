import type { Startup } from "@/types/database";

/**
 * Community Choice sıralaması — sahne açıklaması, telefon kartı ve CSV raporu AYNI kuralı
 * kullanmalı; yoksa eşitlikte sahnede bir girişim, kartta başka biri şampiyon görünür.
 * Toplam fon ↓, sonra sunum sırası ↑, son olarak kimlik (tam deterministik).
 */
export function compareRank(
  a: Pick<Startup, "total_raised" | "pitch_order" | "id">,
  b: Pick<Startup, "total_raised" | "pitch_order" | "id">,
): number {
  return b.total_raised - a.total_raised || a.pitch_order - b.pitch_order || a.id.localeCompare(b.id);
}

export function rankStartups<T extends Pick<Startup, "total_raised" | "pitch_order" | "id">>(list: readonly T[]): T[] {
  return [...list].sort(compareRank);
}
