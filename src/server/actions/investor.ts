"use server";

import { createHash } from "node:crypto";
import type { ActionResult } from "@/lib/action-result";
import { getServiceClient } from "@/lib/supabase/admin";
import type { InvestorPublic } from "@/types/database";
import { isJoinRateLimited } from "@/server/join-rate-limit";
import { amountSchema, deviceTokenSchema, nicknameSchema, uuidSchema } from "@/server/validation";
import { ActionError, run, unwrap } from "./_runner";

/*
 * Yatırımcı (mobil) aksiyonları.
 *
 * KİMLİK MODELİ
 *   İstemci ilk açılışta uuid() (src/lib/uuid.ts) ile bir cihaz anahtarı üretir ve
 *   localStorage'da saklar. Bu anahtar bir PAROLA gibidir: veritabanına HAM hali
 *   değil, SHA-256 özeti (device_fingerprint) yazılır. Böylece veritabanı sızsa
 *   bile kimse başkası adına yatırım yapamaz.
 *
 *   Yatırımcı UUID'si (investors.id) investments tablosunda herkese açıktır;
 *   bu yüzden hiçbir aksiyon istemciden investor_id KABUL ETMEZ.
 *
 * PERFORMANS
 *   Next.js aynı istemcinin action'larını sırayla gönderir. Bu aksiyonlar cookie
 *   yazmaz ve revalidate etmez → yanıt sayfa yeniden çizimi taşımaz, sadece veri.
 */

function fingerprintOf(token: string): string {
  return `v1:${createHash("sha256").update(token).digest("hex")}`;
}

export interface InvestorSession {
  investor: InvestorPublic;
  /** Girişim bazında bu yatırımcının toplam yatırımı */
  portfolio: { startup_id: string; amount: number }[];
  /** Toplam yatırım işlemi adedi (etkinlik sonu yatırımcı kartı) */
  investmentCount: number;
}

/** PostgREST varsayılan satır sınırı (max-rows) 1000; daha büyük sayfa istenmez. */
const PORTFOLIO_PAGE = 1000;

async function loadPortfolio(investorId: string): Promise<Pick<InvestorSession, "portfolio" | "investmentCount">> {
  const db = getServiceClient();
  const totals = new Map<string, number>();
  let count = 0;
  // Çok sayıda küçük yatırım 1000 satır sınırını aşabilir → kararlı sırayla sayfala
  for (let from = 0; ; from += PORTFOLIO_PAGE) {
    const page = unwrap(
      await db
        .from("investments")
        .select("startup_id, amount")
        .eq("investor_id", investorId)
        .order("id", { ascending: true })
        .range(from, from + PORTFOLIO_PAGE - 1),
    );
    for (const r of page) totals.set(r.startup_id, (totals.get(r.startup_id) ?? 0) + r.amount);
    count += page.length;
    if (page.length < PORTFOLIO_PAGE) break;
  }
  return { portfolio: [...totals].map(([startup_id, amount]) => ({ startup_id, amount })), investmentCount: count };
}

/** Uygulama açılışında: bu cihaz daha önce katıldı mı? Katılmadıysa `null`. */
export async function getInvestorSession(token: string): Promise<ActionResult<InvestorSession | null>> {
  return run(async () => {
    const fp = fingerprintOf(deviceTokenSchema.parse(token));
    const rows = unwrap(await getServiceClient().rpc("register_or_get_investor", { p_fingerprint: fp }));
    const row = rows[0];
    if (!row) return null;

    return {
      investor: {
        id: row.investor_id,
        nickname: row.nickname,
        remaining_budget: row.remaining_budget,
        total_invested: row.total_invested,
        is_banned: row.is_banned,
      },
      ...(await loadPortfolio(row.investor_id)),
    };
  });
}

/** Takma adla etkinliğe katılır. Aynı cihaz tekrar çağırırsa mevcut kaydı döner (idempotent). */
export async function joinEvent(token: string, nickname: string): Promise<ActionResult<InvestorSession>> {
  return run(async () => {
    const fp = fingerprintOf(deviceTokenSchema.parse(token));
    const nick = nicknameSchema.parse(nickname);
    // Toplu sahte katılıma karşı IP başına sınır (yalnızca katılım; yatırım etkilenmez)
    if (await isJoinRateLimited()) throw new ActionError("JOIN_RATE_LIMITED");

    const rows = unwrap(
      await getServiceClient().rpc("register_or_get_investor", { p_fingerprint: fp, p_nickname: nick }),
    );
    const row = rows[0];
    if (!row) throw new ActionError("UNKNOWN");

    return {
      investor: {
        id: row.investor_id,
        nickname: row.nickname,
        remaining_budget: row.remaining_budget,
        total_invested: row.total_invested,
        is_banned: row.is_banned,
      },
      ...(row.is_new ? { portfolio: [], investmentCount: 0 } : await loadPortfolio(row.investor_id)),
    };
  });
}

export interface InvestResult {
  remaining_budget: number;
  total_invested: number;
  startup_total: number;
  investment_id: string;
}

/**
 * Atomik yatırım. Bakiye kontrolü ve kilitleme tamamen veritabanında
 * (execute_investment → SELECT … FOR UPDATE). İstemcinin gösterdiği bakiye
 * yalnızca iyimser (optimistic) bir tahmindir; gerçek değer bu yanıttır.
 *
 * `requestId` (istemcinin iyimser kayıt kimliği) tekrar korumasıdır (migration 009):
 * aynı kimlikle ikinci çağrı ücret kesmeden ilk sonucun güncel halini döner. Bu yüzden
 * istemci, yanıtı kaybolan bir isteği aynı kimlikle güvenle tekrar deneyebilir.
 */
export async function invest(
  token: string,
  startupId: string,
  amount: number,
  requestId?: string,
): Promise<ActionResult<InvestResult>> {
  return run(async () => {
    const fp = fingerprintOf(deviceTokenSchema.parse(token));
    const sid = uuidSchema.parse(startupId);
    const amt = amountSchema.parse(amount);
    const rid = requestId === undefined ? undefined : uuidSchema.parse(requestId);

    const sb = getServiceClient();
    const args = { p_fingerprint: fp, p_startup_id: sid, p_amount: amt };
    let res = await sb.rpc("execute_investment_for_device", rid ? { ...args, p_request_id: rid } : args);
    // 009 uygulanmadan önce: 4 argümanlı imza yok (PGRST202) → korumasız eski çağrı
    if (rid && res.error?.code === "PGRST202") res = await sb.rpc("execute_investment_for_device", args);
    const rows = unwrap(res);
    const row = rows[0];
    if (!row) throw new ActionError("UNKNOWN");
    return row;
  });
}
