import "server-only";

import { getServiceClient } from "@/lib/supabase/admin";

/**
 * "Diğer tüm admin oturumlarını kapat" eşiği (event_config.admin_sessions_valid_after, migration 007).
 * Bu andan ÖNCE açılmış admin oturumları geçersizdir.
 *
 * Okunamazsa (veritabanı kesintisi, 007 henüz uygulanmamış) `null` döner ve kontrol atlanır:
 * kısa bir kesinti şov sırasında yönetmeni panelden atmasın. İptal olağandışı bir önlemdir;
 * asıl koruma güçlü ADMIN_SECRET_KEY'dir.
 */
export async function readSessionsValidAfter(): Promise<number | null> {
  try {
    const { data, error } = await getServiceClient()
      .from("event_config")
      .select("admin_sessions_valid_after")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) {
      if (error) console.error("[admin] oturum iptal eşiği okunamadı:", error.code, error.message);
      return null;
    }
    const ms = Date.parse(data.admin_sessions_valid_after);
    return Number.isFinite(ms) ? ms : null;
  } catch (e) {
    console.error("[admin] oturum iptal eşiği okunamadı:", e);
    return null;
  }
}

/** Şu andan önce açılmış tüm admin oturumlarını geçersiz kılar. */
export async function revokeSessionsBefore(at: Date): Promise<void> {
  const { error } = await getServiceClient()
    .from("event_config")
    .update({ admin_sessions_valid_after: at.toISOString() })
    .eq("id", 1);
  if (error) throw error;
}
