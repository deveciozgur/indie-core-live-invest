"use client";

import { useEffect } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import { uuid } from "@/lib/uuid";
import { phoneDataVersion, useEventStore } from "@/stores/event-store";
import type { EventConfig } from "@/types/database";

/**
 * event_config + startups'ı store'a senkronlar.
 *
 * KOTA STRATEJİSİ (Supabase Free: Realtime 200 bağlantı / 100 mesaj/sn):
 *
 *  "mobile"  → Realtime YOK. Tek satırlık event_config birincil anahtarla
 *              ~2,5 sn'de bir okunur (rastgele kaydırmalı, 500 telefon aynı anda vurmasın).
 *              Girişim listesi yalnızca list_version (liste/sıfırlama) değişince çekilir.
 *  "display" → (sahne, admin — 2–3 istemci) Realtime yalnızca event_config için:
 *              mod değişikliği anında gelir. Realtime koparsa yoklama devam eder.
 *              Fon toplamları için startups `startupsPollMs` aralıkla toplu okunur:
 *              yatırım başına Realtime mesajı yok, en fazla saniyede bir yeniden çizim.
 *
 * Her iki modda: sekme görünür olunca, sayfa geri/ileri önbellekten dönünce (iOS Safari'de
 * visibilitychange gelmeyebilir), pencere odak alınca ve ağ geri gelince anında tazelenir;
 * art arda gelen bu olaylar tek istekte birleştirilir. Son başarılı
 * yanıt `OFFLINE_AFTER_MS`'den eskiyse durum "offline" olur. Unmount'ta tüm zamanlayıcı ve
 * kanallar temizlenir.
 */

const OFFLINE_AFTER_MS = 9000;
/** visibilitychange + focus + pageshow çoğu zaman aynı anda gelir → tek tazeleme */
const RESUME_DEBOUNCE_MS = 800;

let refreshNow: (() => void) | null = null;
/** Bir işlem "mod değişmiş olabilir" ipucu verdiğinde (ör. VOTING_CLOSED) anında tazele. */
export function requestEventRefresh() {
  refreshNow?.();
}

export function useEventSync(
  opts: { mode: "mobile" } | { mode: "display"; startupsPollMs?: number },
) {
  const mode = opts.mode;
  const startupsPollMs = opts.mode === "display" ? (opts.startupsPollMs ?? 1000) : 0;

  useEffect(() => {
    const store = useEventStore.getState;
    let client;
    try {
      client = getBrowserClient();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Supabase yapılandırılmamış";
      queueMicrotask(() => {
        store().setError(message);
        store().setStatus("offline");
      });
      return;
    }
    const sb = client;
    let disposed = false;
    let lastOk = 0;
    let lastVersion: number | null = null;
    // Mobil: son startups yüklemesi başarısız olduysa (zayıf Wi-Fi) bir sonraki config
    // yoklamasında yeniden dene — aksi halde telefon "hazırlanıyor" ekranında takılı kalırdı
    let startupsStale = true;
    // Bekleyen zamanlayıcılar — tetiklenen kümeden çıkar (saatlerce açık sahnede birikmesin)
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };

    const markOk = () => {
      lastOk = Date.now();
      store().setStatus("live");
      // Geçici kopma geçti: veri değişmediyse setConfig hatayı silmez, uyarı ekranda kalırdı
      if (store().error) store().setError(null);
    };

    // Yarışan istekler (yoklama + tazeleme): eski yanıt yenisinin üstüne yazmasın
    // (aksi halde sahnedeki fon sayacı bir an geriye sayabiliyordu)
    let startupsSeq = 0;
    let startupsApplied = 0;
    const loadStartups = async () => {
      const seq = ++startupsSeq;
      const { data, error } = await sb.from("startups").select("*").order("pitch_order");
      if (disposed || seq < startupsApplied) return;
      startupsApplied = seq;
      if (error) {
        startupsStale = true;
        return store().setError(error.message);
      }
      startupsStale = false;
      store().setStartups(data, { fromServer: true });
      markOk();
    };

    const applyConfig = (cfg: EventConfig) => {
      const v = phoneDataVersion(cfg);
      const versionChanged = lastVersion !== null && v !== lastVersion;
      lastVersion = v;
      store().setConfig(cfg, { fromServer: true });
      // Mobil startups'ı yoklamaz → sürüm değişince (liste düzenlendi / sıfırlandı) çek
      if ((versionChanged || startupsStale) && mode === "mobile") void loadStartups();
    };

    const loadConfig = async () => {
      const { data, error } = await sb.from("event_config").select("*").eq("id", 1).single();
      if (disposed) return;
      if (error) return store().setError(error.message);
      applyConfig(data);
      markOk();
    };

    const refreshAll = () => {
      void loadConfig();
      void loadStartups();
    };
    refreshNow = refreshAll;

    // Periyodik döngü (sekme gizliyken atlanır — mobilde pil ve kota tasarrufu)
    const loop = (fn: () => Promise<void>, everyMs: number, jitterMs: number) => {
      const tick = async () => {
        if (disposed) return;
        if (document.visibilityState === "visible") await fn().catch(() => {});
        if (!disposed) schedule(() => void tick(), everyMs + Math.random() * jitterMs);
      };
      schedule(() => void tick(), everyMs + Math.random() * jitterMs);
    };

    refreshAll();

    let channel: ReturnType<typeof sb.channel> | null = null;
    if (mode === "mobile") {
      loop(loadConfig, 2500, 1000);
    } else {
      channel = sb
        .channel(`event-config-${uuid()}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "event_config" }, (payload) => {
          applyConfig(payload.new as EventConfig);
          markOk();
        })
        .subscribe((status) => {
          if (disposed) return;
          if (status === "SUBSCRIBED") {
            store().setRealtime("connected");
            refreshAll(); // (yeniden) bağlanınca kaçanları al
          } else {
            // CHANNEL_ERROR / TIMED_OUT / CLOSED: istemci kendisi yeniden dener; yoklama sürer
            store().setRealtime("reconnecting");
          }
        });
      store().setRealtime("connecting");
      loop(loadConfig, 4000, 500); // Realtime koparsa yedek
      loop(loadStartups, startupsPollMs, 150);
    }

    // Bağlantı sağlığı
    const health = setInterval(() => {
      if (lastOk && Date.now() - lastOk > OFFLINE_AFTER_MS) store().setStatus("offline");
    }, 2000);

    let lastResume = 0;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastResume < RESUME_DEBOUNCE_MS) return;
      lastResume = now;
      refreshAll();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("pageshow", onVisible);

    return () => {
      disposed = true;
      if (refreshNow === refreshAll) refreshNow = null;
      timers.forEach(clearTimeout);
      clearInterval(health);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("pageshow", onVisible);
      if (channel) {
        void sb.removeChannel(channel);
        store().setRealtime("off");
      }
    };
  }, [mode, startupsPollMs]);
}
