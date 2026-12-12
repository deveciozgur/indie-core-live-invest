"use client";

import { useCallback, useRef } from "react";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { errorMessage, type ActionErrorCode } from "@/lib/action-result";
import { INVEST_THROTTLE_MS } from "@/lib/constants";
import { formatIC } from "@/lib/format";
import { uuid } from "@/lib/uuid";
import { HAPTIC, vibrate } from "@/lib/haptics";
import { isInvestable } from "@/lib/stage-modes";
import { invest as investAction } from "@/server/actions/investor";
import { requestEventRefresh } from "@/hooks/use-event-sync";
import { reloadIfStaleDeploy } from "@/lib/deploy-skew";
import { useEventStore } from "@/stores/event-store";
import { useFloaterStore } from "@/stores/floater-store";
import { selectBalance, useInvestorStore } from "@/stores/investor-store";
import type { EventConfig } from "@/types/database";

export function canInvestIn(config: EventConfig | null, startupId: string): boolean {
  if (!config || !isInvestable(config.stage_mode)) return false;
  return config.investment_scope === "ALL_STARTUPS" || config.active_startup_id === startupId;
}

const RATE_LIMIT_RETRY_MS = 150;
/** Bağlantı hatasından sonra AYNI kimlikle tek tekrar (sunucu tekrar ücret kesmez — migration 009). */
const NETWORK_RETRY_MS = 1200;
const CONFETTI_COOLDOWN_MS = 900;

let lastConfetti = 0;
function celebrate(big: boolean) {
  const now = Date.now();
  if (now - lastConfetti < CONFETTI_COOLDOWN_MS) return;
  lastConfetti = now;
  void confetti({
    particleCount: big ? 90 : 40,
    spread: big ? 90 : 60,
    startVelocity: big ? 45 : 32,
    origin: { y: 0.85 },
    colors: ["#a855f7", "#fb923c", "#4ade80", "#facc15"],
    disableForReducedMotion: true,
    ticks: 140,
  });
}

/**
 * Yatırım denetleyicisi.
 *  1. 300 ms kısma (aynı butona yanlışlıkla çift dokunma)
 *  2. İstemci ön kontrolü (bakiye, mod, kapsam) — yalnızca UX içindir; asıl kontrol veritabanında
 *  3. İyimser kayıt + titreşim + uçan "+100K"
 *  4. Server Action; RATE_LIMITED veya bağlantı hatasında bir kez otomatik tekrar —
 *     aynı istek kimliğiyle, sunucu aynı yatırımı ikinci kez işlemez (idempotency)
 *  5. Başarı → onay + konfeti · Hata → geri alma + toast + hata titreşimi
 */
export function useInvest({ getToken, refresh }: { getToken: () => string | null; refresh: () => Promise<void> }) {
  const lastTap = useRef(new Map<string, number>());

  return useCallback(
    (startupId: string, requested: number | "ALL_IN", buttonKey: string): boolean => {
      const now = performance.now();
      if (now - (lastTap.current.get(buttonKey) ?? -Infinity) < INVEST_THROTTLE_MS) return false;
      lastTap.current.set(buttonKey, now);

      const token = getToken();
      const config = useEventStore.getState().config;
      const investor = useInvestorStore.getState();
      const balance = selectBalance(investor);
      const amount = requested === "ALL_IN" ? balance : requested;

      if (!token || investor.status !== "ready") return false;
      if (!canInvestIn(config, startupId)) {
        toast.error(errorMessage(config && isInvestable(config.stage_mode) ? "STARTUP_NOT_ACTIVE" : "VOTING_CLOSED"));
        vibrate(HAPTIC.error);
        return false;
      }
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > balance) {
        toast.error(balance <= 0 ? "Bakiyeniz tükendi." : errorMessage("INSUFFICIENT_FUNDS"));
        vibrate(HAPTIC.error);
        return false;
      }

      const id = uuid();
      investor.addPending({ id, startupId, amount });
      useFloaterStore.getState().spawn(startupId, `+${formatIC(amount)} $IC 💸`);
      vibrate(HAPTIC.tap);

      void (async () => {
        let error: ActionErrorCode | null = null;
        let rateRetried = false;
        let networkRetried = false;
        for (;;) {
          try {
            const res = await investAction(token, startupId, amount, id);
            if (res.ok) {
              useInvestorStore.getState().confirmPending(id, res.data);
              celebrate(requested === "ALL_IN" || amount >= 250_000);
              vibrate(HAPTIC.success);
              return;
            }
            error = res.error;
          } catch (e) {
            // Yeni deploy sonrası eski kod → sayfa yenilenir (yatırım sunucuya hiç ulaşmadı)
            if (reloadIfStaleDeploy(e)) {
              useInvestorStore.getState().rollbackPending(id);
              return;
            }
            error = "UNKNOWN"; // ağ kesintisi
          }
          if (error === "RATE_LIMITED" && !rateRetried) {
            rateRetried = true;
            await new Promise((r) => setTimeout(r, RATE_LIMIT_RETRY_MS));
          } else if (error === "UNKNOWN" && !networkRetried) {
            networkRetried = true;
            await new Promise((r) => setTimeout(r, NETWORK_RETRY_MS));
          } else break;
        }

        useInvestorStore.getState().rollbackPending(id);
        vibrate(HAPTIC.error);
        // UNKNOWN (ör. yanıt yolda kayboldu): yatırım sunucuda gerçekleşmiş OLABİLİR → "iade" denmez,
        // gerçek bakiye hemen sunucudan çekilir (yatırım yapıldıysa bakiye ve portföy bunu gösterir)
        toast.error(
          error === "UNKNOWN"
            ? "Bağlantı sorunu yaşandı. Yatırımınızın durumu kontrol ediliyor; lütfen bakiyenizi kontrol ettikten sonra tekrar deneyin."
            : errorMessage(error!),
        );
        // Sunucu durumu bizimkiyle ayrışmış olabilir → gerçek bakiyeyi çek
        if (error === "UNKNOWN" || error === "INVESTOR_NOT_FOUND" || error === "INSUFFICIENT_FUNDS" || error === "INVESTOR_BANNED")
          void refresh();
        // Telefonlar durumu yoklamayla alır (≤3 sn gecikme); sunucu "kapalı" dediyse hemen tazele
        if (error === "VOTING_CLOSED" || error === "STARTUP_NOT_ACTIVE" || error === "STARTUP_NOT_FOUND") requestEventRefresh();
      })();

      return true;
    },
    [getToken, refresh],
  );
}
