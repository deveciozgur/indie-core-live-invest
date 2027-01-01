"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { playFanfare, playRevealIntro, playThump } from "@/lib/sound";
import { getBrowserClient } from "@/lib/supabase/client";
import { rankStartups } from "@/lib/ranking";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import type { Startup } from "@/types/database";
import { RevealAwards } from "./reveal-awards";
import { fire, RevealPodium, RevealRestList, type PodiumRank } from "./reveal-podium";
import { Eyebrow } from "./shared";

/*
 * LEADERBOARD_REVEAL — dramatik açıklama, sonuncudan birinciye.
 *
 * Zaman çizelgesi (ms):
 *   ROW_START       → 4. ve sonrası: listede ALTTAN ÜSTE birer birer açılır (ROW_GAP aralıkla)
 *   + DRUMROLL      → davul, kürsü "?" ile bekler
 *   3. → 2. → 1.    → her biri kürsüye yükselir, konfeti + fanfar
 *   + AWARDS_DELAY  → yan istatistikler
 * Sahne mod değişince yeniden mount edilir; zamanlayıcılar unmount'ta temizlenir.
 */
// Süreler telefondaki yatırımcı kartıyla ortak (kart şampiyonu sahneden önce vermesin)
import { AWARDS_DELAY, DRUMROLL, PODIUM_GAPS, ROW_GAP, ROW_START } from "@/lib/reveal-timeline";

export function RevealScene({ soundEnabled }: { soundEnabled: boolean }) {
  const startups = useEventStore((s) => s.startups);

  // Açıklama başladığı andaki sıralama sabitlenir (yatırımlar zaten kapalı). Store'daki liste
  // en fazla ~1 sn eski olabilir (admin PITCHING'den doğrudan açıklamaya geçerse son saniye
  // yatırımları eksik kalırdı) → ilk adım açılmadan (ROW_START) önce toplamlar taze çekilir.
  const [ranked, setRanked] = useState<Startup[]>(() => rankStartups(startups));
  const rest = ranked.slice(3); // 4. ve sonrası (sıra: 4,5,6…)
  const max = Math.max(1, ranked[0]?.total_raised ?? 1);

  // step: kaç adım açıldı. 0..rest.length → liste; sonra kürsü 3,2,1; sonra ödüller
  const [step, setStep] = useState(0);
  const stepRef = useRef(0);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  useEffect(() => {
    let alive = true;
    void getBrowserClient()
      .from("startups")
      .select("*")
      .then(({ data, error }) => {
        // Yalnızca hiçbir satır açılmadıysa değiştir (açılmış sırayı ekranda değiştirme)
        if (alive && !error && data?.length && stepRef.current === 0) setRanked(rankStartups(data));
      });
    return () => {
      alive = false;
    };
  }, []);
  const podiumStart = rest.length;
  const podiumCount = Math.min(3, ranked.length);
  const awardsStep = podiumStart + podiumCount + 1;

  useEffect(() => {
    if (soundEnabled) playRevealIntro();
    const timers: ReturnType<typeof setTimeout>[] = [];
    let t = ROW_START;
    for (let i = 1; i <= rest.length; i++) {
      timers.push(setTimeout(() => setStep(i), t));
      t += ROW_GAP;
    }
    t += DRUMROLL - ROW_GAP;
    timers.push(setTimeout(() => soundEnabled && playThump(), Math.max(0, t - 900)));
    for (let k = 0; k < podiumCount; k++) {
      t += PODIUM_GAPS[Math.min(k, 2)]!;
      const s = podiumStart + k + 1;
      timers.push(setTimeout(() => setStep(s), t));
    }
    timers.push(setTimeout(() => setStep(awardsStep), t + AWARDS_DELAY));
    return () => timers.forEach(clearTimeout);
    // Yalnızca mount'ta kurulur — sıralama sabittir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kürsü açılışlarında konfeti + fanfar
  const podiumRevealed = Math.max(0, Math.min(podiumCount, step - podiumStart)); // 0..3
  const revealedRank = (podiumCount - podiumRevealed + 1) as PodiumRank; // son açılan sıra
  useEffect(() => {
    if (podiumRevealed === 0) return;
    const rank = (podiumCount - podiumRevealed + 1) as PodiumRank;
    fire(rank);
    if (soundEnabled) playFanfare(rank);
  }, [podiumRevealed, podiumCount, soundEnabled]);

  const showAwards = step >= awardsStep;

  const champion = podiumRevealed >= podiumCount && podiumCount > 0 ? ranked[0] : null;

  if (ranked.length === 0) {
    return <div className="absolute inset-0 grid place-items-center text-[48px] text-zinc-400">Henüz girişim yok.</div>;
  }

  return (
    <div className="absolute inset-0 flex flex-col px-[80px] pt-[56px] pb-[40px] tall:px-[48px] tall:pt-[96px] tall:pb-[64px]">
      {/* Başlık */}
      <header className="h-[170px] shrink-0 text-center tall:h-auto tall:min-h-[170px] tall:pb-[24px]">
        <AnimatePresence mode="wait">
          {champion ? (
            <motion.div key="champ" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 120, damping: 10 }}>
              <Eyebrow className="text-yellow-300"><span lang="en">Community Choice</span> Şampiyonu</Eyebrow>
              <h1
                className={cn(
                  champion.name.length > 24 ? "text-[72px]" : "text-[112px]",
                  // Dikey dolgu: truncate (overflow hidden) Ç/Ş çengelini ve İ noktasını kırpmasın
                  "-mt-[4px] -mb-[16px] truncate py-[16px] font-display font-bold leading-none drop-shadow-[0_0_50px_rgba(250,204,21,0.4)] tall:whitespace-normal tall:text-[88px] tall:leading-[1.05] tall:text-balance",
                )}
              >
                🏆 <span className="text-gradient">{champion.name}</span>
              </h1>
            </motion.div>
          ) : (
            <motion.div key="title" exit={{ opacity: 0 }}>
              <Eyebrow>
                <span lang="en">Community Choice</span> Sıralaması
              </Eyebrow>
              <h1 className="mt-[12px] font-display text-[96px] font-bold leading-none tracking-tight">Ve Community Choice sonuçları…</h1>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Yatay: liste | kürsü (oranlar 16:10…21:9 arası esner). Dikey: kürsü üstte, liste altta */}
      <div
        className={cn(
          // Tek satır minmax(0,1fr): liste ızgarayı büyütemez, kendi satırlarını küçültür (RevealRestList)
          // Dikey: liste satırı minmax(0,auto) → yer varken içerik ortalanır, yer yokken liste küçülür
          "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-[64px] tall:grid-cols-1 tall:grid-rows-[auto_minmax(0,auto)] tall:content-center tall:gap-[36px]",
          rest.length > 0 ? "grid-cols-[minmax(0,46fr)_minmax(0,54fr)]" : "grid-cols-1",
        )}
      >
        {rest.length > 0 && <RevealRestList rest={rest} step={step} max={max} />}
        <RevealPodium ranked={ranked} podiumCount={podiumCount} podiumRevealed={podiumRevealed} revealedRank={revealedRank} />
      </div>

      <RevealAwards show={showAwards} ranked={ranked} />
    </div>
  );
}
