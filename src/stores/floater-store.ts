"use client";

import { create } from "zustand";

/** Kart üzerinde uçan "−100K" etiketleri. Her etiket ~1 sn yaşar; liste sınırlıdır (bellek). */
export interface Floater {
  id: number;
  startupId: string;
  text: string;
}

const LIFETIME_MS = 1000;
const MAX_FLOATERS = 12;
let seq = 0;

interface FloaterState {
  floaters: Floater[];
  spawn: (startupId: string, text: string) => void;
}

export const useFloaterStore = create<FloaterState>()((set) => ({
  floaters: [],
  spawn: (startupId, text) => {
    const id = ++seq;
    set((s) => ({ floaters: [...s.floaters.slice(-(MAX_FLOATERS - 1)), { id, startupId, text }] }));
    setTimeout(() => set((s) => ({ floaters: s.floaters.filter((f) => f.id !== id) })), LIFETIME_MS);
  },
}));
