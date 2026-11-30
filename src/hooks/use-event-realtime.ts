"use client";

import { useEffect } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import { useEventStore } from "@/stores/event-store";
import type { EventConfig, Startup } from "@/types/database";

/**
 * event_config + startups tablolarını Zustand store'a canlı bağlar.
 *
 *  liveStartups = true  (admin, sahne): startups tablosunun her değişikliği dinlenir
 *                       (total_raised dahil → canlı fon barları).
 *  liveStartups = false (mobil): yalnızca tek satırlık event_config dinlenir;
 *                       girişim listesi data_version değişince yeniden çekilir.
 *                       Böylece her yatırımın startups UPDATE'i 500 telefona yayılmaz.
 *
 * Kopma / sekme gizlenme sonrası veriler baştan çekilir (kaçırılan olaylar için).
 * Bileşen ayrılınca kanal kaldırılır (sızıntı yok).
 */
export function useEventRealtime({ liveStartups }: { liveStartups: boolean }) {
  useEffect(() => {
    const store = useEventStore.getState();
    let client;
    try {
      client = getBrowserClient();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Supabase yapılandırılmamış";
      queueMicrotask(() => {
        store.setError(message);
        store.setStatus("offline");
      });
      return;
    }
    const sb = client;
    let disposed = false;
    let lastVersion: number | null = null;

    const loadStartups = async () => {
      const { data, error } = await sb.from("startups").select("*").order("pitch_order");
      if (disposed) return;
      if (error) store.setError(error.message);
      else store.setStartups(data);
    };

    const loadConfig = async () => {
      const { data, error } = await sb.from("event_config").select("*").eq("id", 1).single();
      if (disposed) return;
      if (error) {
        store.setError(error.message);
        return;
      }
      lastVersion = data.data_version;
      // Tam yenileme: sıra kontrolünü atlamak için doğrudan yaz
      useEventStore.setState({ config: data, error: null });
    };

    const refreshAll = () => Promise.all([loadConfig(), loadStartups()]);

    const channel = sb
      .channel(`event-${liveStartups ? "full" : "lite"}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "event_config" }, (payload) => {
        const next = payload.new as EventConfig;
        if (lastVersion !== null && next.data_version !== lastVersion) void loadStartups();
        lastVersion = next.data_version;
        useEventStore.getState().setConfig(next);
      });

    if (liveStartups) {
      channel.on("postgres_changes", { event: "*", schema: "public", table: "startups" }, (payload) => {
        const s = useEventStore.getState();
        if (payload.eventType === "DELETE") s.removeStartup((payload.old as Pick<Startup, "id">).id);
        else s.upsertStartup(payload.new as Startup);
      });
    }

    channel.subscribe((status) => {
      if (disposed) return;
      if (status === "SUBSCRIBED") {
        store.setStatus("live");
        void refreshAll(); // abonelik kurulduktan SONRA çek → arada kaçan olay kalmaz
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        store.setStatus("offline");
      }
    });

    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshAll();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      void sb.removeChannel(channel);
    };
  }, [liveStartups]);
}
