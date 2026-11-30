"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize, Volume2, WifiOff } from "lucide-react";
import { useEventSync } from "@/hooks/use-event-sync";
import { useEventStats } from "@/hooks/use-event-stats";
import { useStageFeed, type FeedItem } from "@/hooks/use-stage-feed";
import { audioReady, playCoin, unlockAudio } from "@/lib/sound";
import { useEventStore } from "@/stores/event-store";
import { LobbyScene } from "./lobby-scene";
import { LockedScene } from "./locked-scene";
import { PitchScene } from "./pitch-scene";
import { RevealScene } from "./reveal-scene";
import { StageCanvas } from "./stage-canvas";
import { SuspenseScene } from "./suspense-scene";

const noop = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => "";

export function StageApp() {
  useEventSync({ mode: "display", startupsPollMs: 1000 });
  const config = useEventStore((s) => s.config);
  const stats = useEventStats(2000, 14, config?.data_version);
  const connection = useEventStore((s) => s.status);
  const error = useEventStore((s) => s.error);
  // Açıklama sahnesi sıralamayı mount anında sabitler; liste gelmeden açılırsa (sayfa
  // yenilenince) boş kalıyordu → sahneler girişimler yüklenene kadar beklenir.
  const startupsLoaded = useEventStore((s) => s.startupsLoaded);

  const origin = useSyncExternalStore(noop, getOrigin, getServerOrigin);
  const joinUrl = (process.env.NEXT_PUBLIC_SITE_URL || origin).replace(/\/$/, "");

  const soundEnabled = config?.sound_enabled ?? false;
  const onRelease = useCallback(
    (item: FeedItem) => {
      if (!soundEnabled) return;
      playCoin(item.kind === "summary" || item.investment.amount >= 250_000);
    },
    [soundEnabled],
  );
  const feed = useStageFeed({ onRelease, revalidateKey: config?.data_version });

  const [audioOn, setAudioOn] = useState(false);
  const enableAudio = () => {
    unlockAudio();
    setTimeout(() => setAudioOn(audioReady()), 120);
  };

  // Operatör kontrolleri: fare 3 sn hareketsizse gizle
  const [controls, setControls] = useState(true);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const show = () => {
      setControls(true);
      clearTimeout(t);
      t = setTimeout(() => setControls(false), 3000);
    };
    t = setTimeout(() => setControls(false), 3000);
    window.addEventListener("pointermove", show);
    return () => {
      window.removeEventListener("pointermove", show);
      clearTimeout(t);
    };
  }, []);

  const mode = config?.stage_mode ?? null;

  return (
    <div className={controls ? "" : "cursor-none"} onPointerDown={audioOn ? undefined : enableAudio}>
      <StageCanvas>
        {/* Ortam ışıkları */}
        <div className="pointer-events-none absolute -left-[200px] -top-[260px] size-[1000px] rounded-full bg-violet-700/20 blur-[160px]" />
        <div className="pointer-events-none absolute -bottom-[320px] -right-[200px] size-[900px] rounded-full bg-orange-600/15 blur-[160px]" />
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />

        <AnimatePresence mode="wait">
          {config && mode && startupsLoaded && (
            <motion.div
              key={mode}
              className="absolute inset-0"
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.015 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              {mode === "LOBBY_QR" && <LobbyScene joinUrl={joinUrl} stats={stats} budget={config.initial_budget} />}
              {mode === "PITCHING" && <PitchScene joinUrl={joinUrl} feed={feed} investorCount={stats?.investorCount ?? 0} />}
              {mode === "VOTING_LOCKED" && <LockedScene stats={stats} />}
              {mode === "LEADERBOARD_SUSPENSE" && <SuspenseScene />}
              {mode === "LEADERBOARD_REVEAL" && <RevealScene soundEnabled={soundEnabled} />}
            </motion.div>
          )}
        </AnimatePresence>

        {error && !config && (
          <div className="absolute inset-0 grid place-items-center text-[32px] text-rose-300">Bağlantı hatası: {error}</div>
        )}
      </StageCanvas>

      {/* Operatör kontrolleri — tuvalin dışında (ölçeklenmez) */}
      <div
        className={`fixed right-4 top-4 z-50 flex gap-2 transition-opacity duration-500 ${controls ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        {connection === "offline" && (
          <span className="flex items-center gap-2 rounded-full bg-rose-600/90 px-3 py-2 text-sm text-white">
            <WifiOff className="size-4" /> Bağlantı yok
          </span>
        )}
        {soundEnabled && !audioOn && (
          <button
            onClick={enableAudio}
            className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-sm text-white backdrop-blur hover:bg-white/20"
          >
            <Volume2 className="size-4" /> Sesi etkinleştir
          </button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            enableAudio();
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen?.();
          }}
          className="rounded-full bg-white/10 p-2.5 text-white backdrop-blur hover:bg-white/20"
          aria-label="Tam ekran"
        >
          <Maximize className="size-4" />
        </button>
      </div>
    </div>
  );
}
