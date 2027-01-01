"use client";

import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import type { RecentJoin } from "@/types/database";

export interface EventStats {
  investorCount: number;
  investmentCount: number;
  totalInvested: number;
  recentJoins: RecentJoin[];
}

/**
 * Yatırımcı sayısı ve son katılanlar. investors tablosu gizli ve Realtime'a
 * yayınlanmadığı için periyodik RPC ile çekilir. Sekme gizliyken durur.
 *
 * @param refreshKey Değişince beklemeden yeniden çekilir (ör. data_version: engellenen
 *                   yatırımcının adı lobiden hemen düşsün).
 */
export function useEventStats(intervalMs = 3000, recentLimit = 12, refreshKey?: number): EventStats | null {
  const [stats, setStats] = useState<EventStats | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const { data } = await getBrowserClient().rpc("get_event_stats", { p_recent_limit: recentLimit });
          const row = data?.[0];
          if (alive && row) {
            setStats({
              investorCount: row.investor_count,
              investmentCount: row.investment_count,
              totalInvested: row.total_invested,
              recentJoins: (row.recent_joins as unknown as RecentJoin[]) ?? [],
            });
          }
        } catch {
          /* geçici ağ hatası — sonraki turda tekrar denenir */
        }
      }
      if (alive) timer = setTimeout(() => void tick(), intervalMs);
    };

    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [intervalMs, recentLimit, refreshKey]);

  return stats;
}
