"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { Crown, Fish, Gift, HeartHandshake, Zap } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { StartupLogo } from "@/components/StartupLogo";
import { formatIC, formatShort } from "@/lib/format";
import { playFanfare, playRevealIntro, playThump } from "@/lib/sound";
import { getBrowserClient } from "@/lib/supabase/client";
import { splitAvatar } from "@/lib/avatar";
import { rankStartups } from "@/lib/ranking";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import type { Awards, Startup } from "@/types/database";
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

const PODIUM = {
  1: { h: 400, grad: "from-yellow-300 via-amber-400 to-amber-600", ring: "ring-yellow-300", text: "text-yellow-300", label: "ŞAMPİYON" },
  2: { h: 300, grad: "from-zinc-100 via-zinc-300 to-zinc-500", ring: "ring-zinc-300", text: "text-zinc-200", label: "2." },
  3: { h: 230, grad: "from-orange-300 via-orange-500 to-amber-800", ring: "ring-orange-400", text: "text-orange-300", label: "3." },
} as const;
type PodiumRank = keyof typeof PODIUM;

function fire(rank: PodiumRank) {
  const colors =
    rank === 1 ? ["#facc15", "#fde047", "#fb923c", "#a855f7", "#4ade80"] : rank === 2 ? ["#e4e4e7", "#a1a1aa", "#a855f7"] : ["#fb923c", "#b45309", "#a855f7"];
  const burst = (x: number, n: number) =>
    void confetti({ particleCount: n, spread: 100, startVelocity: 60, origin: { x, y: 0.7 }, colors, scalar: 1.5, ticks: 280 });
  burst(0.66, rank === 1 ? 240 : rank === 2 ? 140 : 90);
  if (rank !== 1) return;
  setTimeout(() => burst(0.35, 160), 300);
  setTimeout(() => burst(0.95, 160), 500);
  const end = Date.now() + 3500;
  const loop = () => {
    void confetti({ particleCount: 7, angle: 60, spread: 60, origin: { x: 0, y: 0.75 }, colors, scalar: 1.3 });
    void confetti({ particleCount: 7, angle: 120, spread: 60, origin: { x: 1, y: 0.75 }, colors, scalar: 1.3 });
    if (Date.now() < end) requestAnimationFrame(loop);
  };
  loop();
}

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

  // Ödüller
  const [awards, setAwards] = useState<Awards | null>(null);
  const showAwards = step >= awardsStep;
  // Ödüller gösterilirken moderasyon olursa (ad değişikliği / engelleme) yeniden çek
  const dataVersion = useEventStore((s) => s.config?.data_version);
  useEffect(() => {
    if (!showAwards) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Şovun doruk anı: tek bir başarısız istek ödülleri hiç göstermemeli → artan beklemeyle tekrar dene
    const load = async (attempt: number) => {
      try {
        const { data, error } = await getBrowserClient().rpc("get_awards");
        if (!alive) return;
        if (!error && data?.[0]) return setAwards(data[0] as unknown as Awards);
        if (!error) return; // henüz ödül yok (boş etkinlik) — tekrar denemeye gerek yok
      } catch {
        if (!alive) return;
      }
      timer = setTimeout(() => void load(attempt + 1), Math.min(1000 * 2 ** attempt, 8000));
    };
    void load(0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [showAwards, dataVersion]);

  const champion = podiumRevealed >= podiumCount && podiumCount > 0 ? ranked[0] : null;
  const nameOf = useMemo(() => new Map(ranked.map((s) => [s.id, s.name])), [ranked]);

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
              <h1 className="mt-[12px] truncate font-display text-[112px] font-bold leading-none drop-shadow-[0_0_50px_rgba(250,204,21,0.4)] tall:whitespace-normal tall:text-[88px] tall:leading-[1.05] tall:text-balance">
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
          "grid min-h-0 flex-1 gap-[64px] tall:grid-cols-1 tall:grid-rows-[auto_auto] tall:content-center tall:gap-[56px]",
          rest.length > 0 ? "grid-cols-[minmax(0,46fr)_minmax(0,54fr)]" : "grid-cols-1",
        )}
      >
        {/* 4. ve sonrası — alttan üste açılır */}
        {rest.length > 0 && (
          <ol className="flex flex-col justify-end gap-[14px] pb-[10px] tall:order-2 tall:justify-start">
            {rest.map((s, i) => {
              const rank = i + 4;
              // Sonuncu ilk açılır: rest.length - i'inci adımda
              const revealed = step >= rest.length - i;
              return (
                <li key={s.id} className="flex h-[84px] items-center gap-[20px]">
                  <span className="w-[64px] text-right text-[34px] font-black text-zinc-500 tabular">#{rank}</span>
                  {/* AnimatePresence mode="wait" bilerek yok: yer tutucunun çıkışını beklemek,
                      tarayıcı kareleri kısarsa açılışı geciktiriyordu. Doğrudan değiştirilir. */}
                  {revealed ? (
                      <motion.div
                        key="r"
                        initial={{ opacity: 0, y: 40 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ type: "spring", stiffness: 160, damping: 18 }}
                        className="flex flex-1 items-center gap-[18px]"
                      >
                        <StartupLogo startup={s} className="size-[64px] text-[24px]" rounded="rounded-[16px]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-[30px] font-bold leading-tight">{s.name}</p>
                          <div className="mt-[8px] h-[14px] overflow-hidden rounded-full bg-white/[0.06]">
                            <motion.div
                              className="h-full rounded-full bg-gradient-to-r from-violet-600 to-violet-400"
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.max(2, (s.total_raised / max) * 100)}%` }}
                              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                            />
                          </div>
                        </div>
                        <span className="w-[170px] text-right font-display text-[32px] font-bold text-zinc-100 tabular">
                          <AnimatedNumber value={s.total_raised} short stiffness={45} />
                        </span>
                      </motion.div>
                    ) : (
                      <div key="h" className="h-[64px] flex-1 rounded-[16px] border border-dashed border-white/10 bg-white/[0.02]" />
                    )}
                </li>
              );
            })}
          </ol>
        )}

        {/* Kürsü — 2. | 1. | 3. */}
        <div className="flex items-end justify-center gap-[28px] pb-[10px] tall:order-1 tall:gap-[20px]">
          {([2, 1, 3] as const)
            .filter((r) => r <= podiumCount)
            .map((rank) => {
              const s = ranked[rank - 1]!;
              const p = PODIUM[rank];
              const revealed = podiumRevealed >= podiumCount - rank + 1;
              const justRevealed = revealed && revealedRank === rank;
              return (
                <div key={rank} className="flex w-[300px] min-w-0 flex-col items-center">
                  <div className="mb-[18px] flex h-[230px] flex-col items-center justify-end text-center tall:h-[320px]">
                    {/* Bilerek AnimatePresence yok: "?" sonsuz nabız animasyonundadır; mode="wait"
                        onun çıkışını beklerken yeni içerik hiç gelmiyordu. */}
                    {revealed ? (
                        <motion.div
                          key="who"
                          initial={{ opacity: 0, y: -80, scale: 0.6 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          // Yay (spring) geçişi yalnızca 2 kare destekler → tek hedef, sıçrama yaydan gelir
                          transition={{ type: "spring", stiffness: 200, damping: justRevealed ? 9 : 14 }}
                          className="flex flex-col items-center gap-[12px]"
                        >
                          {/* Taç logonun köşesinde: üstte ayrı satır olsaydı başlık alanına taşıyordu */}
                          <div className="relative">
                            <StartupLogo startup={s} className={cn("size-[110px] text-[40px] ring-[6px]", p.ring)} rounded="rounded-[28px]" />
                            {rank === 1 && (
                              <Crown className="absolute -top-[34px] -right-[30px] size-[60px] rotate-[18deg] text-yellow-300 drop-shadow-[0_0_20px_rgba(250,204,21,0.8)]" />
                            )}
                          </div>
                          <p className="max-w-full truncate font-display text-[34px] font-bold">{s.name}</p>
                          <p className={cn("font-display text-[40px] font-bold tabular", p.text)}>
                            <AnimatedNumber value={s.total_raised} short stiffness={40} />
                          </p>
                        </motion.div>
                      ) : (
                        <motion.span
                          key="q"
                          animate={{ scale: [1, 1.12, 1] }}
                          transition={{ repeat: Infinity, duration: 0.9, ease: "easeInOut" }}
                          className="text-[120px] font-black text-white/25"
                        >
                          ?
                        </motion.span>
                      )}
                  </div>
                  <motion.div
                    className={cn(
                      "relative flex w-full items-start justify-center overflow-hidden rounded-t-[28px] pt-[20px]",
                      revealed ? `bg-gradient-to-b ${p.grad}` : "bg-gradient-to-b from-zinc-700 to-zinc-900",
                    )}
                    initial={{ height: 0 }}
                    animate={{ height: revealed ? p.h : Math.min(p.h, 180) }}
                    transition={{ type: "spring", stiffness: 70, damping: 14 }}
                  >
                    {!revealed && <div className="animate-shimmer absolute inset-0" />}
                    <span className={cn("relative font-display text-[64px] font-bold", revealed ? "text-black/70" : "text-white/30")}>
                      {rank}
                    </span>
                  </motion.div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Yan istatistikler */}
      <AnimatePresence>
        {showAwards && awards && (
          <motion.div
            initial={{ opacity: 0, y: 60 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            className="mt-[24px] grid shrink-0 grid-cols-4 gap-[24px] tall:grid-cols-2 tall:gap-[16px]"
          >
            <Award
              icon={<Fish />}
              title="En Yüksek Tek Seferlik Yatırım"
              who={awards.whale?.nickname}
              detail={awards.whale ? `${formatIC(awards.whale.amount)} $IC · ${nameOf.get(awards.whale.startup_id) ?? "?"}` : ""}
            />
            <Award icon={<Zap />} title="En Aktif Yatırımcı" who={awards.fastest_finger?.nickname} detail={awards.fastest_finger ? `${awards.fastest_finger.count} yatırım işlemi` : ""} />
            <Award
              icon={<Gift />}
              title="En Yüksek Toplam Yatırım"
              who={awards.most_generous?.nickname}
              detail={awards.most_generous ? `Toplam ${formatShort(awards.most_generous.amount)} $IC` : ""}
            />
            <Award
              icon={<HeartHandshake />}
              title="En Geniş Destekçi Tabanı"
              who={awards.crowd_favorite ? nameOf.get(awards.crowd_favorite.startup_id) : undefined}
              detail={awards.crowd_favorite ? `${awards.crowd_favorite.backers} farklı yatırımcı` : ""}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Award({ icon, title, who, detail }: { icon: React.ReactNode; title: string; who?: string; detail: string }) {
  return (
    <div className="flex items-center gap-[20px] rounded-[24px] border border-amber-400/20 bg-[linear-gradient(135deg,rgba(245,158,11,0.12),rgba(17,17,24,0.85)_55%)] px-[24px] py-[20px] [&_svg]:size-[36px]">
      <div className="grid size-[64px] shrink-0 place-items-center rounded-[16px] bg-amber-500/15 text-amber-300">{icon}</div>
      <div className="min-w-0">
        <p className="text-[17px] font-bold uppercase tracking-wider text-zinc-500">{title}</p>
        <p className="truncate font-display text-[30px] font-bold leading-tight">{splitAvatar(who ?? "—").name}</p>
        <p className="truncate text-[19px] text-zinc-400">{detail}</p>
      </div>
    </div>
  );
}
