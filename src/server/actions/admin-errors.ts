"use server";

import type { ActionResult } from "@/lib/action-result";
import { getServiceClient } from "@/lib/supabase/admin";
import { runAdmin, unwrap } from "./_runner";

/** Hata kaydını boşaltır (Admin → Sistem → Son hatalar → Temizle). Silinen satır sayısını döner. */
export async function clearErrorLog(): Promise<ActionResult<number>> {
  return runAdmin(async () => Number(unwrap(await getServiceClient().rpc("clear_error_events")) ?? 0));
}
