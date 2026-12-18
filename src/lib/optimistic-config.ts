"use client";

import type { ActionResult } from "@/lib/action-result";
import { runAction } from "@/lib/run-action";
import { useEventStore } from "@/stores/event-store";
import type { EventConfig } from "@/types/database";

let lastOp = 0;

/**
 * event_config'i iyimser günceller → action → başarısızsa geri alır.
 * Art arda basılan düğmelerde yalnızca SON işlemin sonucu uygulanır: önceki yanıt ekranı
 * kısa süreliğine eski moda döndürmesin (son yanıt zaten satırın tamamını içerir).
 */
export async function optimisticConfig(
  patch: Partial<EventConfig>,
  action: () => Promise<ActionResult<EventConfig>>,
  opts: { success?: string } = {},
): Promise<void> {
  const op = ++lastOp;
  const rollback = useEventStore.getState().patchConfigOptimistic(patch);
  const res = await runAction(action, opts);
  if (op !== lastOp) return;
  if (res === undefined) rollback();
  else useEventStore.getState().setConfig(res);
}
