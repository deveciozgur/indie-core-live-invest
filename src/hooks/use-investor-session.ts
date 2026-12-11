"use client";

import { useCallback, useEffect, useRef } from "react";
import { reloadIfStaleDeploy } from "@/lib/deploy-skew";
import { getDeviceToken } from "@/lib/device-token";
import { getInvestorSession, joinEvent, type InvestorSession } from "@/server/actions/investor";
import { phoneDataVersion, useEventStore } from "@/stores/event-store";
import { useInvestorStore } from "@/stores/investor-store";
import type { ActionResult } from "@/lib/action-result";

/**
 * Yatırımcı oturumunu yükler ve şu durumlarda tazeler:
 *  - event_config.list_version değişince (admin sıfırlaması bakiyeleri değiştirir)
 *  - sekme tekrar görünür olunca, sayfa önbellekten dönünce (pageshow), odak alınca,
 *    ağ geri gelince — telefon kilidi açıldığında beklemeden güncel bakiye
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
    } catch (e) {
      // Yeni deploy sonrası eski kod → yenile (kilit açılışı / odakta yakalanır, yatırımdan önce)
      if (reloadIfStaleDeploy(e)) return;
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

  // list_version değişince (sıfırlama / liste değişikliği) jitter ile tazele.
  // Moderasyon (engelleme / ad değiştirme) bunu artırmaz: engellenen telefon bunu bir sonraki
  // yatırım denemesinde (INVESTOR_BANNED → refresh) veya uygulamaya dönüşte öğrenir.
  const version = useEventStore((s) => (s.config ? phoneDataVersion(s.config) : undefined));
  const seenVersion = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (version === undefined) return;
    const first = seenVersion.current === undefined;
    seenVersion.current = version;
    if (first) return;
    const t = setTimeout(() => void refresh(), Math.random() * 2500);
    return () => clearTimeout(t);
  }, [version, refresh]);

  // Görünürlük / önbellekten dönüş / odak / ağ geri geldiğinde (art arda olaylar tek istek)
  useEffect(() => {
    let last = 0;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - last < 800) return;
      last = now;
      void refresh();
    };
    const events = ["online", "focus", "pageshow"] as const;
    document.addEventListener("visibilitychange", onVisible);
    events.forEach((e) => window.addEventListener(e, onVisible));
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      events.forEach((e) => window.removeEventListener(e, onVisible));
    };
  }, [refresh]);

  const join = useCallback(async (nickname: string) => {
    const token = tokenRef.current;
    if (!token) return { ok: false as const, error: "UNKNOWN" as const };
    try {
      const res = await joinEvent(token, nickname);
      if (res.ok) useInvestorStore.getState().applySession(res.data);
      return res;
    } catch (e) {
      reloadIfStaleDeploy(e);
      return { ok: false as const, error: "UNKNOWN" as const };
    }
  }, []);

  const retry = useCallback(() => {
    useInvestorStore.getState().setStatus("loading");
    void refresh();
  }, [refresh]);

  return { join, retry, refresh, getToken: () => tokenRef.current, isPersistent: () => persistentRef.current };
}
