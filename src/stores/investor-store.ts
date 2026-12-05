"use client";

import { create } from "zustand";
import type { InvestorSession } from "@/server/actions/investor";

/**
 * Yatırımcı (mobil) durumu — iyimser (optimistic) defter modeli.
 *
 *   confirmedBalance  : sunucunun son onayladığı bakiye (tek doğru kaynak)
 *   pending           : yanıtı beklenen yatırımlar (her biri ayrı kayıt)
 *   ekrandaki bakiye  = confirmedBalance − Σ pending
 *
 * Başarı → kayıt silinir, confirmedBalance sunucu yanıtıyla güncellenir.
 * Hata   → yalnızca o kayıt silinir; bakiye kendiliğinden geri gelir (rollback).
 * Next.js action'ları istemci başına SIRAYLA gönderdiği için yanıtlar sırayla gelir;
 * bu sayede her yanıttaki remaining_budget o ana kadarki tüm onaylı işlemleri içerir.
 */

export type SessionStatus = "loading" | "anonymous" | "ready" | "error";

export interface PendingInvestment {
  id: string;
  startupId: string;
  amount: number;
}

interface InvestorState {
  status: SessionStatus;
  nickname: string | null;
  /** Yönetici tarafından engellendi → yatırım ekranı yerine bilgi ekranı */
  isBanned: boolean;
  confirmedBalance: number;
  confirmedInvested: number;
  /** startupId → onaylı toplam */
  portfolio: Record<string, number>;
  /** Onaylı yatırım işlemi adedi (etkinlik sonu yatırımcı kartı) */
  investmentCount: number;
  pending: PendingInvestment[];

  applySession: (session: InvestorSession | null) => void;
  setStatus: (status: SessionStatus) => void;
  addPending: (p: PendingInvestment) => void;
  confirmPending: (id: string, result: { remaining_budget: number; total_invested: number }) => void;
  rollbackPending: (id: string) => void;
}

export const useInvestorStore = create<InvestorState>()((set) => ({
  status: "loading",
  nickname: null,
  isBanned: false,
  confirmedBalance: 0,
  confirmedInvested: 0,
  portfolio: {},
  investmentCount: 0,
  pending: [],

  applySession: (session) =>
    set((s) => {
      if (!session) {
        return { status: "anonymous", nickname: null, isBanned: false, confirmedBalance: 0, confirmedInvested: 0, portfolio: {}, investmentCount: 0, pending: [] };
      }
      // Yanıtı beklenen işlem varken sunucu görüntüsü onu içeriyor da olabilir, içermiyor
      // da — bakiye/portföy uygulanırsa çift sayım riski var. Bu durumda yalnızca kimlik
      // güncellenir; bakiye zaten her onay yanıtıyla sunucudan geliyor.
      if (s.pending.length > 0) return { status: "ready", nickname: session.investor.nickname, isBanned: session.investor.is_banned };
      return {
        status: "ready",
        nickname: session.investor.nickname,
        isBanned: session.investor.is_banned,
        confirmedBalance: session.investor.remaining_budget,
        confirmedInvested: session.investor.total_invested,
        portfolio: Object.fromEntries(session.portfolio.map((p) => [p.startup_id, p.amount])),
        investmentCount: session.investmentCount,
        pending: s.pending,
      };
    }),

  setStatus: (status) => set({ status }),

  addPending: (p) => set((s) => ({ pending: [...s.pending, p] })),

  confirmPending: (id, result) =>
    set((s) => {
      const p = s.pending.find((x) => x.id === id);
      if (!p) return {};
      return {
        pending: s.pending.filter((x) => x.id !== id),
        confirmedBalance: result.remaining_budget,
        confirmedInvested: result.total_invested,
        portfolio: { ...s.portfolio, [p.startupId]: (s.portfolio[p.startupId] ?? 0) + p.amount },
        investmentCount: s.investmentCount + 1,
      };
    }),

  rollbackPending: (id) => set((s) => ({ pending: s.pending.filter((x) => x.id !== id) })),
}));

/* ───────────── Türetilmiş seçiciler (gereksiz yeniden çizimi önlemek için ilkel değer döner) ───────────── */

export const selectBalance = (s: InvestorState) =>
  s.confirmedBalance - s.pending.reduce((sum, p) => sum + p.amount, 0);

export const selectTotalInvested = (s: InvestorState) =>
  s.confirmedInvested + s.pending.reduce((sum, p) => sum + p.amount, 0);

export const selectStartupHolding = (startupId: string) => (s: InvestorState) =>
  (s.portfolio[startupId] ?? 0) + s.pending.reduce((sum, p) => (p.startupId === startupId ? sum + p.amount : sum), 0);

export const selectHasPending = (s: InvestorState) => s.pending.length > 0;
