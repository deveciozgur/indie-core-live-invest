"use client";

import { create } from "zustand";
import type { EventConfig, Startup } from "@/types/database";

export type ConnectionStatus = "connecting" | "live" | "offline";
/** Yalnızca "display" modunda (sahne/admin) anlamlıdır; telefonlar Realtime kullanmaz. */
export type RealtimeStatus = "off" | "connecting" | "connected" | "reconnecting";

/** İyimser bir değişiklikten sonra, sunucudan gelen (eski) veriyi bu süre yok say. */
const OPTIMISTIC_HOLD_MS = 1500;

interface EventState {
  config: EventConfig | null;
  /** pitch_order'a göre sıralı */
  startups: Startup[];
  /** Girişim listesi en az bir kez yüklendi mi (sahne açıklaması bunu bekler) */
  startupsLoaded: boolean;
  status: ConnectionStatus;
  realtime: RealtimeStatus;
  error: string | null;
  /** İyimser güncelleme bekleyen alanlar için "şu zamana kadar sunucu verisini yok say" */
  holdConfigUntil: number;
  holdStartupsUntil: number;

  setConfig: (config: EventConfig, opts?: { fromServer?: boolean; force?: boolean }) => void;
  /** İyimser güncelleme — geri alma fonksiyonu döner. */
  patchConfigOptimistic: (patch: Partial<EventConfig>) => () => void;
  setStartups: (startups: Startup[], opts?: { fromServer?: boolean }) => void;
  upsertStartup: (startup: Startup) => void;
  removeStartup: (id: string) => void;
  /** İyimser sıralama — geri alma fonksiyonu döner. */
  reorderOptimistic: (orderedIds: string[]) => () => void;
  setStatus: (status: ConnectionStatus) => void;
  setRealtime: (realtime: RealtimeStatus) => void;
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

/** Yoklamada her saniye aynı liste gelir; değişmediyse yeni dizi üretme → yeniden çizim yok. */
function sameStartups(a: Startup[], b: Startup[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.id !== y.id ||
      x.total_raised !== y.total_raised ||
      x.pitch_order !== y.pitch_order ||
      x.name !== y.name ||
      x.tagline !== y.tagline ||
      x.description !== y.description ||
      x.logo_url !== y.logo_url ||
      x.founders !== y.founders
    ) {
      return false;
    }
  }
  return true;
}

const sameConfig = (a: EventConfig, b: EventConfig) =>
  a.updated_at === b.updated_at &&
  a.stage_mode === b.stage_mode &&
  a.active_startup_id === b.active_startup_id &&
  a.investment_scope === b.investment_scope &&
  a.initial_budget === b.initial_budget &&
  a.sound_enabled === b.sound_enabled &&
  a.ticker_message === b.ticker_message &&
  a.registration_open === b.registration_open &&
  a.join_alert_per_min === b.join_alert_per_min &&
  a.data_version === b.data_version &&
  a.list_version === b.list_version;

/**
 * Telefonların izlediği sürüm: girişim listesi / sıfırlama (migration 007 `list_version`).
 * Moderasyon bunu artırmaz → 500 telefon her engellemede yeniden istek atmaz.
 * 007 öncesi veritabanında kolon yoktur → data_version'a düşülür.
 */
export function phoneDataVersion(cfg: EventConfig): number {
  return (cfg.list_version as number | undefined) ?? cfg.data_version;
}

export const useEventStore = create<EventState>()((set, get) => ({
  config: null,
  startups: [],
  startupsLoaded: false,
  status: "connecting",
  realtime: "off",
  error: null,
  holdConfigUntil: 0,
  holdStartupsUntil: 0,

  setConfig: (config, opts = {}) => {
    const { config: current, holdConfigUntil } = get();
    if (current && !opts.force) {
      if (opts.fromServer && Date.now() < holdConfigUntil) return;
      // Sıra dışı gelen (eski) olayları yoksay
      const prev = toMs(current.updated_at);
      const next = toMs(config.updated_at);
      if (!Number.isNaN(prev) && !Number.isNaN(next) && next < prev) return;
      if (sameConfig(current, config)) return;
    }
    set({ config, error: null });
  },

  patchConfigOptimistic: (patch) => {
    const previous = get().config;
    if (previous) set({ config: { ...previous, ...patch }, holdConfigUntil: Date.now() + OPTIMISTIC_HOLD_MS });
    return () => {
      if (previous) set({ config: previous, holdConfigUntil: 0 });
    };
  },

  setStartups: (startups, opts = {}) => {
    const state = get();
    if (opts.fromServer && Date.now() < state.holdStartupsUntil) return;
    const sorted = [...startups].sort(byOrder);
    if (state.startupsLoaded && sameStartups(state.startups, sorted)) return;
    set({ startups: sorted, startupsLoaded: true });
  },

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
      holdStartupsUntil: Date.now() + OPTIMISTIC_HOLD_MS,
    });
    return () => set({ startups: previous, holdStartupsUntil: 0 });
  },

  setStatus: (status) => {
    if (get().status !== status) set({ status });
  },
  setRealtime: (realtime) => {
    if (get().realtime !== realtime) set({ realtime });
  },
  setError: (error) => set({ error }),
}));
