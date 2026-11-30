import "server-only";

import { createClient, type PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import { RPC_ERROR_CODES, type Database, type RpcErrorCode } from "@/types/database";

export type ServiceSupabase = SupabaseClient<Database>;

let admin: ServiceSupabase | null = null;

/**
 * service_role (secret key) ile çalışan sunucu istemcisi.
 *
 * RLS'i bypass eder ve yazma RPC'lerini (execute_investment, reset_event_data…)
 * çağırabilen TEK istemcidir. `server-only` importu bu modülün istemci paketine
 * girmesini derleme zamanında engeller.
 */
export function getServiceClient(): ServiceSupabase {
  if (admin) return admin;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY tanımlı değil.");
  }

  admin = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // Sunucu istemcisi Realtime kullanmaz; Server Action'lar kısa ömürlüdür.
    global: { headers: { "x-client-info": "indie-core-live-invest/server" } },
  });
  return admin;
}

/**
 * RPC'lerin `raise exception 'CODE'` ile fırlattığı iş kuralı hatasını ayıklar.
 * Tanınmayan hatalar (ağ, yetki, SQL) "UNKNOWN" döner — ayrıntısı istemciye sızdırılmaz.
 */
export function toRpcErrorCode(error: Pick<PostgrestError, "message"> | null | undefined): RpcErrorCode | "UNKNOWN" {
  const message = error?.message ?? "";
  return RPC_ERROR_CODES.find((code) => message.includes(code)) ?? "UNKNOWN";
}
