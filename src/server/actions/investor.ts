"use server";

import { createHash } from "node:crypto";
import type { ActionResult } from "@/lib/action-result";
import { getServiceClient } from "@/lib/supabase/admin";
import type { InvestorPublic } from "@/types/database";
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

async function loadPortfolio(investorId: string): Promise<Pick<InvestorSession, "portfolio" | "investmentCount">> {
  const rows = unwrap(
    await getServiceClient().from("investments").select("startup_id, amount").eq("investor_id", investorId),
  );
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.startup_id, (totals.get(r.startup_id) ?? 0) + r.amount);
  return { portfolio: [...totals].map(([startup_id, amount]) => ({ startup_id, amount })), investmentCount: rows.length };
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
 */
export async function invest(token: string, startupId: string, amount: number): Promise<ActionResult<InvestResult>> {
  return run(async () => {
    const fp = fingerprintOf(deviceTokenSchema.parse(token));
    const sid = uuidSchema.parse(startupId);
    const amt = amountSchema.parse(amount);

    const rows = unwrap(
      await getServiceClient().rpc("execute_investment_for_device", {
        p_fingerprint: fp,
        p_startup_id: sid,
        p_amount: amt,
      }),
    );
    const row = rows[0];
    if (!row) throw new ActionError("UNKNOWN");
    return row;
  });
}
