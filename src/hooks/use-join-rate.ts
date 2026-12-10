"use client";

import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";

export interface JoinRate {
  /** Son 60 sn'de oluşturulan yatırımcı sayısı (engellenenler dahil) */
  joinsLastMinute: number;
  /** event_config.join_alert_per_min — admin panelinden değiştirilir */
  threshold: number;
  alert: boolean;
}

const POLL_MS = 5000;
const RESUME_DEBOUNCE_MS = 800;

/**
 * Yeni katılım hızı — YALNIZCA admin telemetrisi kullanır (telefonlar asla: 500 cihazın
 * yoklaması gereksiz yük olurdu). `get_join_rate()` anon RPC'si yalnızca sayı döner.
 * Sekme gizliyken yoklama durur; görünür olunca / odakta / ağ dönünce hemen tazelenir.
 * İlk başarılı yanıta kadar `null` döner; hata olursa son değer korunur, sonraki turda yeniden denenir.
 */
export function useJoinRate(): JoinRate | null {
  const [rate, setRate] = useState<JoinRate | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sb: ReturnType<typeof getBrowserClient>;
    try {
      sb = getBrowserClient();
    } catch {
      return;
    }

    const load = async () => {
      try {
        const { data, error } = await sb.rpc("get_join_rate");
        const row = data?.[0];
        if (!alive || error || !row) return;
        const joins = Number(row.joins_last_minute);
        const threshold = Number(row.alert_threshold);
        setRate((prev) =>
          prev && prev.joinsLastMinute === joins && prev.threshold === threshold
            ? prev
            : { joinsLastMinute: joins, threshold, alert: joins >= threshold },
        );
      } catch {
        /* geçici ağ hatası — sonraki turda */
      }
    };

    const tick = async () => {
      if (document.visibilityState === "visible") await load();
      if (alive) timer = setTimeout(() => void tick(), POLL_MS);
    };
    void tick();

    let lastResume = 0;
    const onResume = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastResume < RESUME_DEBOUNCE_MS) return;
      lastResume = now;
      void load();
    };
    const events = ["online", "focus", "pageshow"] as const;
    document.addEventListener("visibilitychange", onResume);
    events.forEach((e) => window.addEventListener(e, onResume));

    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onResume);
      events.forEach((e) => window.removeEventListener(e, onResume));
    };
  }, []);

  return rate;
}
