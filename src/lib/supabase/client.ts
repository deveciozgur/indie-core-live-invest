"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type BrowserSupabase = SupabaseClient<Database>;

let client: BrowserSupabase | null = null;

/**
 * Tarayıcı tarafı tekil (singleton) Supabase istemcisi.
 *
 * Publishable/anon anahtarla çalışır → RLS gereği yalnızca OKUYABİLİR
 * (startups, event_config, investments) ve herkese açık RPC'leri çağırabilir.
 * Tüm yazmalar Server Action → service_role üzerinden yapılır.
 *
 * Tekil olması önemlidir: her bileşenin kendi istemcisini açması ayrı WebSocket
 * bağlantıları demektir (Realtime kotası + mobilde pil/bellek).
 */
export function getBrowserClient(): BrowserSupabase {
  if (client) return client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY tanımlı değil (.env.local).");
  }

  client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: {
      params: { eventsPerSecond: 20 },
      // Mobil ağlarda kopmaları hızlı fark et, artan aralıklarla yeniden bağlan.
      heartbeatIntervalMs: 15_000,
      reconnectAfterMs: (tries: number) => Math.min(1_000 * 2 ** tries, 10_000),
    },
  });
  return client;
}
