"use server";

import type { ActionResult } from "@/lib/action-result";
import { getServiceClient } from "@/lib/supabase/admin";
import type { EventConfig, InvestmentScope, StageMode, TablesUpdate } from "@/types/database";
import {
  initialBudgetSchema,
  joinAlertSchema,
  investmentScopeSchema,
  RESET_CONFIRMATION,
  stageModeSchema,
  tickerSchema,
  uuidSchema,
} from "@/server/validation";
import { ActionError, runAdmin, unwrap } from "./_runner";

/*
 * Sahne kontrolü (Live Director). Her değişiklik tek satırlık event_config'e
 * yazılır; tüm ekranlar bu satırı Realtime ile dinlediğinden anında yansır.
 */

async function patchConfig(patch: TablesUpdate<"event_config">): Promise<EventConfig> {
  return unwrap(await getServiceClient().from("event_config").update(patch).eq("id", 1).select().single());
}

export async function setStageMode(mode: StageMode): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => patchConfig({ stage_mode: stageModeSchema.parse(mode) }));
}

/**
 * Girişimi sahneye alır ve sahneyi otomatik olarak PITCHING moduna geçirir.
 * `null` → sahneden indirir (mod değişmez).
 */
export async function setActiveStartup(startupId: string | null): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => {
    if (startupId === null) return patchConfig({ active_startup_id: null });

    const id = uuidSchema.parse(startupId);
    // FK ihlali yerine anlaşılır hata: girişim gerçekten var mı?
    const exists = unwrap(await getServiceClient().from("startups").select("id").eq("id", id).maybeSingle());
    if (!exists) throw new ActionError("STARTUP_NOT_FOUND");

    return patchConfig({ active_startup_id: id, stage_mode: "PITCHING" });
  });
}

export async function setInvestmentScope(scope: InvestmentScope): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => patchConfig({ investment_scope: investmentScopeSchema.parse(scope) }));
}

/** Yalnızca bundan sonra katılanları etkiler; mevcutlar için resetEventData kullanılır. */
export async function setInitialBudget(amount: number): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => patchConfig({ initial_budget: initialBudgetSchema.parse(amount) }));
}

/** Sahne altındaki duyuru bandı. Boş metin bandı kaldırır. data_version artmaz (telefonlar etkilenmez). */
export async function setTickerMessage(message: string): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => {
    const text = tickerSchema.parse(message);
    return patchConfig({ ticker_message: text || null });
  });
}

/**
 * Yeni katılımı elle açar/kapatır. Oylama kilitlenince DB tetikleyicisi otomatik kapatır,
 * reset_event_data yeniden açar. Zaten katılmış yatırımcılar etkilenmez.
 */
export async function setRegistrationOpen(open: boolean): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => {
    if (typeof open !== "boolean") throw new ActionError("VALIDATION_FAILED");
    return patchConfig({ registration_open: open });
  });
}

/** Admin telemetrisindeki "olağandışı katılım" alarm eşiği (yeni katılım / dakika). */
export async function setJoinAlertThreshold(perMinute: number): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => patchConfig({ join_alert_per_min: joinAlertSchema.parse(perMinute) }));
}

export async function setSoundEnabled(enabled: boolean): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => {
    if (typeof enabled !== "boolean") throw new ActionError("VALIDATION_FAILED");
    return patchConfig({ sound_enabled: enabled });
  });
}

/**
 * Etkinlik verilerini sıfırlar. Çift onay: istemcideki onay penceresine ek olarak
 * sunucu da kullanıcının "SIFIRLA" yazmasını şart koşar (yanlış tıklama / CSRF
 * sonrası tekrar oynatma gibi durumlara karşı).
 */
export async function resetEventData(options: {
  confirmation: string;
  deleteInvestors?: boolean;
}): Promise<ActionResult<EventConfig>> {
  return runAdmin(async () => {
    if (options?.confirmation !== RESET_CONFIRMATION) throw new ActionError("CONFIRMATION_MISMATCH");

    const sb = getServiceClient();
    unwrap(await sb.rpc("reset_event_data", { p_delete_investors: options.deleteInvestors === true }));
    return unwrap(await sb.from("event_config").select().eq("id", 1).single());
  });
}
