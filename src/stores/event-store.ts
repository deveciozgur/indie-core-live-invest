"use client";

import { create } from "zustand";
import type { EventConfig, Startup } from "@/types/database";

export type ConnectionStatus = "connecting" | "live" | "offline";

interface EventState {
  config: EventConfig | null;
  /** pitch_order'a göre sıralı */
  startups: Startup[];
  status: ConnectionStatus;
  error: string | null;

  setConfig: (config: EventConfig) => void;
  /** İyimser güncelleme — geri alma fonksiyonu döner. */
  patchConfigOptimistic: (patch: Partial<EventConfig>) => () => void;
  setStartups: (startups: Startup[]) => void;
  upsertStartup: (startup: Startup) => void;
  removeStartup: (id: string) => void;
  /** İyimser sıralama — geri alma fonksiyonu döner. */
  reorderOptimistic: (orderedIds: string[]) => () => void;
  setStatus: (status: ConnectionStatus) => void;
  setError: (error: string | null) => void;
}

/**
 * Zaman damgasını milisaniyeye çevirir. PostgREST ISO biçimi döner
 * ("2026-11-30T16:05:22.9+00:00"); Realtime ise Postgres metin biçimi gönderebilir
 * ("2026-11-30 16:05:22.9+00"). Metin karşılaştırması bu yüzden güvenilmez.
 */
function toMs(ts: string): number {
  const iso = ts.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  return Date.parse(iso);
}

const byOrder = (a: Startup, b: Startup) =>
  a.pitch_order - b.pitch_order || a.created_at.localeCompare(b.created_at);

export const useEventStore = create<EventState>()((set, get) => ({
  config: null,
  startups: [],
  status: "connecting",
  error: null,

  setConfig: (config) => {
    const current = get().config;
    // Sıra dışı gelen (eski) realtime olaylarını yoksay
    if (current) {
      const prev = toMs(current.updated_at);
      const next = toMs(config.updated_at);
      if (!Number.isNaN(prev) && !Number.isNaN(next) && next < prev) return;
    }
    set({ config });
  },

  patchConfigOptimistic: (patch) => {
    const previous = get().config;
    if (previous) set({ config: { ...previous, ...patch } });
    return () => {
      if (previous) set({ config: previous });
    };
  },

  setStartups: (startups) => set({ startups: [...startups].sort(byOrder) }),

  upsertStartup: (startup) =>
    set((s) => ({ startups: [...s.startups.filter((x) => x.id !== startup.id), startup].sort(byOrder) })),

  removeStartup: (id) => set((s) => ({ startups: s.startups.filter((x) => x.id !== id) })),

  reorderOptimistic: (orderedIds) => {
    const previous = get().startups;
    const index = new Map(orderedIds.map((id, i) => [id, i + 1]));
    set({
      startups: previous
        .map((s) => ({ ...s, pitch_order: index.get(s.id) ?? s.pitch_order }))
        .sort(byOrder),
    });
    return () => set({ startups: previous });
  },

  setStatus: (status) => set({ status }),
  setError: (error) => set({ error }),
}));
