import "server-only";

import { z } from "zod";
import { getServiceClient } from "@/lib/supabase/admin";
import type { InvestorAdminRow } from "@/types/database";

/** PostgREST tek yanıtta en fazla 1000 satır döner. */
const MAX_ROWS = 1000;

export const investorListSchema = z.object({
  query: z.string().trim().max(32).optional().default(""),
  filter: z.enum(["all", "banned"]).optional().default("all"),
  limit: z.coerce.number().int().min(1).max(MAX_ROWS).optional().default(50),
});

export interface InvestorList {
  rows: InvestorAdminRow[];
  total: number;
  hasMore: boolean;
}

/**
 * Moderasyon listesi: en yeniler önce; takma ada göre arama (büyük/küçük harf duyarsız).
 * Yetki kontrolü ÇAĞIRANA aittir (api/admin/investors). Parmak izi ASLA döndürülmez.
 */
export async function fetchInvestorList({ query, filter, limit }: z.output<typeof investorListSchema>): Promise<InvestorList> {
  let q = getServiceClient()
    .from("investors")
    .select("id, nickname, remaining_budget, total_invested, is_banned, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (query) {
    // PostgREST ilike deseni: % ve _ joker karakterlerini kaçışla
    q = q.ilike("nickname", `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  }
  if (filter === "banned") q = q.eq("is_banned", true);

  const { data, count, error } = await q;
  if (error) throw error;
  const total = count ?? data.length;
  return { rows: data, total, hasMore: data.length < total && limit < MAX_ROWS };
}
