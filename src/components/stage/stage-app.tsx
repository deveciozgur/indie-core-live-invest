"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize, Volume2, VolumeX, WifiOff } from "lucide-react";
import { useEventSync } from "@/hooks/use-event-sync";
import { useVersionCheck } from "@/hooks/use-version-check";
import { useEventStats } from "@/hooks/use-event-stats";
import { useStageFeed, type FeedItem } from "@/hooks/use-stage-feed";
import { SITE_URL } from "@/lib/site-url";
import { audioReady, loadMuted, onAudioStateChange, playInvest, playMajor, setMuted, unlockAudio } from "@/lib/sound";
import { useEventStore } from "@/stores/event-store";
import { LobbyScene } from "./lobby-scene";
import { LockedScene } from "./locked-scene";
import { PitchScene } from "./pitch-scene";
import { RevealScene } from "./reveal-scene";
import { StageCanvas, useStageHeight } from "./stage-canvas";
import { SuspenseScene } from "./suspense-scene";
import { TICKER_H, TickerBand } from "./ticker-band";

/** Sahne yalnızca lobi (QR) modunda yenilenir: sunum, bekleyiş ve açıklama asla kesilmez. */
const stageAllowsReload = () => useEventStore.getState().config?.stage_mode === "LOBBY_QR";

export function StageApp() {
  useEventSync({ mode: "display", startupsPollMs: 1000 });
  useVersionCheck({ screenAllows: stageAllowsReload });
  const config = useEventStore((s) => s.config);
  const stats = useEventStats(2000, 14, config?.data_version);
  const connection = useEventStore((s) => s.status);
  const error = useEventStore((s) => s.error);
  // Açıklama sahnesi sıralamayı mount anında sabitler; liste gelmeden açılırsa (sayfa
  // yenilenince) boş kalıyordu → sahneler girişimler yüklenene kadar beklenir.
  const startupsLoaded = useEventStore((s) => s.startupsLoaded);

  // QR her zaman kanonik adrese gider (sahne bilgisayarı localhost/önizleme adresinden açılsa bile)
  const joinUrl = SITE_URL;

  const soundEnabled = config?.sound_enabled ?? false;
  const onRelease = useCallback(
    (item: FeedItem) => {
      if (!soundEnabled) return;
      // Büyük yatırım (≥250K, ALL-IN çoğunlukla bu eşiği aşar) veya toplu özet → "Major Investment"
      if (item.kind === "summary" || item.investment.amount >= 250_000) playMajor();
      else playInvest();
    },
    [soundEnabled],
  );
  const feed = useStageFeed({ onRelease, revalidateKey: config?.data_version });

  // Ses: motor ilk dokunuşta açılır (autoplay kuralı). Sessiz tercihi bu ekrana özeldir;
  // admin'deki genel "Sahne ses efektleri" anahtarı kapalıysa hiçbir ses çalmaz.
  const [audioOn, setAudioOn] = useState(false);
  const [muted, setMutedState] = useState(false);
  useEffect(() => {
    const m = loadMuted();
    queueMicrotask(() => setMutedState(m));
    // Motor askıya alınırsa (arka plan, iOS kesintisi) gösterge "Sesi etkinleştir"e döner
    // ve bir sonraki dokunuş onu yeniden başlatır.
    return onAudioStateChange(() => setAudioOn(audioReady()));
  }, []);
  const enableAudio = () => {
    unlockAudio();
    setTimeout(() => setAudioOn(audioReady()), 120);
  };
  const toggleSound = () => {
    if (!audioOn) {
      enableAudio();
      setMuted(false);
      setMutedState(false);
      return;
    }
    setMuted(!muted);
    setMutedState(!muted);
  };
  const ticker = config?.ticker_message ?? null;
  const stageH = useStageHeight();
  const tickerScale = (stageH - TICKER_H) / stageH;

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
        {/* Ortam: yavaş süzülen ışık hüzmeleri (radial-gradient — blur filtresi yok, GPU dostu) + ızgara */}
        <div className="aura animate-aura -top-[420px] -left-[360px] size-[1400px] bg-[radial-gradient(circle,rgba(124,58,237,0.30),transparent_62%)]" />
        <div className="aura animate-aura-slow -right-[380px] -bottom-[460px] size-[1300px] bg-[radial-gradient(circle,rgba(249,115,22,0.20),transparent_62%)]" />
        <div className="aura animate-aura top-[30%] left-[45%] size-[900px] bg-[radial-gradient(circle,rgba(16,185,129,0.07),transparent_65%)]" />
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-50" />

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
              {/*
                Duyuru bandı açıkken sahne bandın üstüne orantılı küçültülür (yalnızca transform):
                kürsü gibi sabit yükseklikli düzenler kesilmeden sığar, hiçbir şey banda binmez.
              */}
              <div
                className="absolute inset-0 origin-top transition-transform duration-500"
                style={{ transform: ticker ? `scale(${tickerScale})` : undefined }}
              >
              {mode === "LOBBY_QR" && <LobbyScene joinUrl={joinUrl} stats={stats} budget={config.initial_budget} />}
              {mode === "PITCHING" && <PitchScene joinUrl={joinUrl} feed={feed} investorCount={stats?.investorCount ?? 0} />}
              {mode === "VOTING_LOCKED" && <LockedScene stats={stats} />}
              {mode === "LEADERBOARD_SUSPENSE" && <SuspenseScene />}
              {mode === "LEADERBOARD_REVEAL" && <RevealScene soundEnabled={soundEnabled} />}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <TickerBand message={ticker} />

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
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleSound();
          }}
          disabled={!soundEnabled}
          title={!soundEnabled ? "Sahne sesleri admin panelinden kapatılmış" : undefined}
          aria-pressed={audioOn && !muted}
          className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-sm text-white backdrop-blur hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {!soundEnabled ? (
            <>
              <VolumeX className="size-4" /> Ses kapalı (admin)
            </>
          ) : !audioOn ? (
            <>
              <Volume2 className="size-4" /> Sesi etkinleştir
            </>
          ) : muted ? (
            <>
              <VolumeX className="size-4 text-rose-300" /> Sessiz
            </>
          ) : (
            <>
              <Volume2 className="size-4 text-emerald-300" /> Ses açık
            </>
          )}
        </button>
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
