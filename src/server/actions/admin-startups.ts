"use server";

import type { ActionResult } from "@/lib/action-result";
import { getServiceClient } from "@/lib/supabase/admin";
import type { Startup } from "@/types/database";
import { reorderSchema, startupInputSchema, uuidSchema, type StartupInput } from "@/server/validation";
import { ActionError, runAdmin, unwrap } from "./_runner";

/*
 * Girişim CRUD. Liste değişiklikleri startups tablosundaki tetikleyici ile
 * event_config.data_version + list_version'ı artırır → mobil istemciler listeyi yeniden çeker.
 * Yatırım almış girişim silinemez (STARTUP_HAS_INVESTMENTS, migration 007).
 * Admin/sahne ekranları startups tablosunu Realtime ile zaten dinler; bu yüzden
 * revalidatePath kullanılmaz (her yanıtın sayfa yeniden çizimi taşımaması için).
 */

export async function createStartup(input: StartupInput): Promise<ActionResult<Startup>> {
  return runAdmin(async () => {
    const parsed = startupInputSchema.parse(input);
    const sb = getServiceClient();

    // Sıra verilmediyse sona ekle
    let pitchOrder = parsed.pitch_order;
    if (pitchOrder === undefined) {
      const last = unwrap(
        await sb.from("startups").select("pitch_order").order("pitch_order", { ascending: false }).limit(1).maybeSingle(),
      );
      pitchOrder = (last?.pitch_order ?? 0) + 1;
    }

    return unwrap(
      await sb
        .from("startups")
        .insert({ ...parsed, pitch_order: pitchOrder })
        .select()
        .single(),
    );
  });
}

export async function updateStartup(id: string, input: StartupInput): Promise<ActionResult<Startup>> {
  return runAdmin(async () => {
    const startupId = uuidSchema.parse(id);
    const { pitch_order, ...fields } = startupInputSchema.parse(input);

    const row = unwrap(
      await getServiceClient()
        .from("startups")
        .update(pitch_order === undefined ? fields : { ...fields, pitch_order })
        .eq("id", startupId)
        .select()
        .maybeSingle(),
    );
    if (!row) throw new ActionError("NOT_FOUND");
    return row;
  });
}

/**
 * Girişimi siler. Yatırım almış (total_raised > 0) girişim silinemez: veritabanı
 * STARTUP_HAS_INVESTMENTS fırlatır (migration 007) — aksi halde yatırımlar CASCADE ile
 * silinir, bakiyeler iade edilmezdi. Önce sıfırlama yapılırsa silme serbesttir.
 * Sahnedeki girişim silinirse event_config.active_startup_id NULL olur.
 */
export async function deleteStartup(id: string): Promise<ActionResult> {
  return runAdmin(async () => {
    const startupId = uuidSchema.parse(id);
    const deleted = unwrap(await getServiceClient().from("startups").delete().eq("id", startupId).select("id"));
    if (deleted.length === 0) throw new ActionError("NOT_FOUND");
    return null;
  });
}

/** Sürükle-bırak sonrası tüm listeyi yeni sırasıyla atomik olarak kaydeder. */
export async function reorderStartups(orderedIds: string[]): Promise<ActionResult> {
  return runAdmin(async () => {
    const ids = reorderSchema.parse(orderedIds);
    unwrap(await getServiceClient().rpc("reorder_startups", { p_ids: ids }));
    return null;
  });
}

/** Yukarı/aşağı ok butonları için: bir girişimi bir sıra kaydırır. */
export async function moveStartup(id: string, direction: "up" | "down"): Promise<ActionResult> {
  return runAdmin(async () => {
    const startupId = uuidSchema.parse(id);
    if (direction !== "up" && direction !== "down") throw new ActionError("VALIDATION_FAILED");

    const sb = getServiceClient();
    const rows = unwrap(await sb.from("startups").select("id").order("pitch_order").order("created_at"));
    const ids = rows.map((r) => r.id);
    const i = ids.indexOf(startupId);
    if (i === -1) throw new ActionError("NOT_FOUND");

    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= ids.length) return null; // zaten en başta/sonda

    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    // reorder_startups tam listeyi doğrular: arada eklenen/silinen olursa INVALID_ORDER döner.
    unwrap(await sb.rpc("reorder_startups", { p_ids: ids }));
    return null;
  });
}
