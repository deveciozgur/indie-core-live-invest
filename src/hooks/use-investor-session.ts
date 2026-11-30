"use client";

import { useCallback, useEffect, useRef } from "react";
import { getDeviceToken } from "@/lib/device-token";
import { getInvestorSession, joinEvent, type InvestorSession } from "@/server/actions/investor";
import { useEventStore } from "@/stores/event-store";
import { useInvestorStore } from "@/stores/investor-store";
import type { ActionResult } from "@/lib/action-result";

/**
 * Yatırımcı oturumunu yükler ve şu durumlarda tazeler:
 *  - event_config.data_version değişince (admin sıfırlaması bakiyeleri değiştirir)
 *  - sekme tekrar görünür olunca / ağ geri gelince
 *
 * Sürü etkisini önlemek için (500 telefon aynı anda) sürüm kaynaklı yenilemeler
 * 0–2,5 sn rastgele gecikmeyle yayılır.
 */
export function useInvestorSession() {
  const tokenRef = useRef<string | null>(null);
  const persistentRef = useRef(true);

  const refresh = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return;
    let res: ActionResult<InvestorSession | null>;
    try {
      res = await getInvestorSession(token);
    } catch {
      res = { ok: false, error: "UNKNOWN" };
    }
    const store = useInvestorStore.getState();
    if (res.ok) store.applySession(res.data);
    else if (store.status === "loading") store.setStatus("error"); // ilk yüklemede hata → tekrar dene ekranı
  }, []);

  // İlk yükleme
  useEffect(() => {
    const { token, persistent } = getDeviceToken();
    tokenRef.current = token;
    persistentRef.current = persistent;
    void refresh();
  }, [refresh]);

  // data_version değişince (sıfırlama / liste değişikliği) jitter ile tazele
  const version = useEventStore((s) => s.config?.data_version);
  const seenVersion = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (version === undefined) return;
    const first = seenVersion.current === undefined;
    seenVersion.current = version;
    if (first) return;
    const t = setTimeout(() => void refresh(), Math.random() * 2500);
    return () => clearTimeout(t);
  }, [version, refresh]);

  // Görünürlük / ağ geri geldiğinde
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [refresh]);

  const join = useCallback(async (nickname: string) => {
    const token = tokenRef.current;
    if (!token) return { ok: false as const, error: "UNKNOWN" as const };
    try {
      const res = await joinEvent(token, nickname);
      if (res.ok) useInvestorStore.getState().applySession(res.data);
      return res;
    } catch {
      return { ok: false as const, error: "UNKNOWN" as const };
    }
  }, []);

  const retry = useCallback(() => {
    useInvestorStore.getState().setStatus("loading");
    void refresh();
  }, [refresh]);

  return { join, retry, refresh, getToken: () => tokenRef.current, isPersistent: () => persistentRef.current };
}
