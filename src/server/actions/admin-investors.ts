"use server";

import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { getServiceClient } from "@/lib/supabase/admin";
import type { InvestorAdminRow } from "@/types/database";
import { nicknameSchema, uuidSchema } from "@/server/validation";
import { ActionError, runAdmin, unwrap } from "./_runner";

/*
 * Yatırımcı moderasyonu (yalnızca admin). investors tablosu herkese kapalıdır;
 * bu aksiyonlar service_role ile okur/yazar ve parmak izini ASLA döndürmez.
 * Her moderasyon RPC'si data_version'ı artırır → sahne akışı ve lobi eski adı
 * hemen bırakır. list_version artmaz (007) → telefonlar bu yüzden yeniden istek atmaz.
 */

const PAGE_SIZE = 50;

const listSchema = z.object({
  query: z.string().trim().max(32).optional().default(""),
  filter: z.enum(["all", "banned"]).optional().default("all"),
  offset: z.number().int().min(0).max(100_000).optional().default(0),
});

export interface InvestorList {
  rows: InvestorAdminRow[];
  total: number;
  hasMore: boolean;
}

/** En yeniler önce; takma ada göre arama (büyük/küçük harf duyarsız). */
export async function listInvestors(input: z.input<typeof listSchema> = {}): Promise<ActionResult<InvestorList>> {
  return runAdmin(async () => {
    const { query, filter, offset } = listSchema.parse(input);
    let q = getServiceClient()
      .from("investors")
      .select("id, nickname, remaining_budget, total_invested, is_banned, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);
    if (query) {
      // PostgREST ilike deseni: % ve _ joker karakterlerini kaçışla
      q = q.ilike("nickname", `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    }
    if (filter === "banned") q = q.eq("is_banned", true);

    const res = await q;
    const rows = unwrap(res);
    const total = res.count ?? rows.length;
    return { rows, total, hasMore: offset + rows.length < total };
  });
}

/** Adı değiştirir; aynı denetim kuralları (temizleme, küfür filtresi) uygulanır. */
export async function renameInvestor(investorId: string, nickname: string): Promise<ActionResult> {
  return runAdmin(async () => {
    const id = uuidSchema.parse(investorId);
    const parsed = nicknameSchema.safeParse(nickname);
    if (!parsed.success) {
      throw new ActionError("VALIDATION_FAILED", { nickname: parsed.error.issues[0]?.message ?? "Geçersiz takma ad." });
    }
    unwrap(await getServiceClient().rpc("admin_rename_investor", { p_investor_id: id, p_nickname: parsed.data }));
    return null;
  });
}

/**
 * Engelle / engeli kaldır. `voidInvestments` (yalnızca engellerken) yatırımları geri
 * alır: girişim toplamları düşer, bakiye iade edilir. Geri alınan yatırımlar engel
 * kaldırılınca GERİ GELMEZ.
 */
export async function setInvestorBanned(
  investorId: string,
  banned: boolean,
  voidInvestments = false,
): Promise<ActionResult<{ voidedCount: number; voidedAmount: number }>> {
  return runAdmin(async () => {
    const id = uuidSchema.parse(investorId);
    if (typeof banned !== "boolean" || typeof voidInvestments !== "boolean") throw new ActionError("VALIDATION_FAILED");
    // Açıklama sırasında geçersiz kılma toplamları değiştirir: sahne sıralamayı sabitlemiş,
    // telefonlar ise taze toplamla şampiyon hesaplar → ikisi ayrışırdı. Engelleme serbest.
    if (banned && voidInvestments) {
      const cfg = unwrap(await getServiceClient().from("event_config").select("stage_mode").eq("id", 1).single());
      if (cfg.stage_mode === "LEADERBOARD_REVEAL") throw new ActionError("REVEAL_IN_PROGRESS");
    }

    const rows = unwrap(
      await getServiceClient().rpc("admin_set_investor_banned", {
        p_investor_id: id,
        p_banned: banned,
        p_void_investments: banned && voidInvestments,
      }),
    );
    const row = rows[0];
    return { voidedCount: row?.voided_count ?? 0, voidedAmount: row?.voided_amount ?? 0 };
  });
}
