"use client";

import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { Crown } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { StartupLogo } from "@/components/StartupLogo";
import { cn } from "@/lib/utils";
import type { Startup } from "@/types/database";

/* Açıklama sahnesinin görsel parçaları: kürsü, 4.+ listesi ve konfeti. Zamanlama RevealScene'dedir. */

// Yükseklikler: ödül satırı açıkken kürsü alanı 662 px kalır. 1. sıranın logo + ad + tutarı
// 230 px'lik kutusundan ~15 px, tacı da ~28 px yukarı taşar; 400 px'lik kürsüde taç başlığa
// (uzun şampiyon adının son harfine) değiyordu → kürsüler %15 kısaltıldı, logo 110 → 100 px.
const PODIUM = {
  1: { h: 340, grad: "from-yellow-300 via-amber-400 to-amber-600", ring: "ring-yellow-300", text: "text-yellow-300", label: "ŞAMPİYON" },
  2: { h: 255, grad: "from-zinc-100 via-zinc-300 to-zinc-500", ring: "ring-zinc-300", text: "text-zinc-200", label: "2." },
  3: { h: 195, grad: "from-orange-300 via-orange-500 to-amber-800", ring: "ring-orange-400", text: "text-orange-300", label: "3." },
} as const;
export type PodiumRank = keyof typeof PODIUM;

/** Kürsü açılışı konfetisi (1. için uzun yağmur). */
export function fire(rank: PodiumRank) {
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

/**
 * 4. ve sonrası — alttan üste açılır (`step`: açılmış satır sayısı).
 *
 * Satır yüksekliği girişim sayısına göre küçülür (en çok 84 px): liste, ödül satırı açıkken
 * kalan alana (652 px) sığmak zorunda; 12 girişimde 9 satır sabit 84 px ile alttan taşıyor ve
 * ödüllerin altında kalıyordu. Satır bir boyut kapsayıcısıdır; içindeki logo, yazı ve çubuk
 * ölçüleri `cqh` (satır yüksekliğinin yüzdesi) ile verilir, yani satırla birlikte küçülür.
 * Dikey (tall) düzende de aynı: satırlar 84 px'ten başlar, ödüllere yer kalmazsa küçülür.
 */
export function RevealRestList({ rest, step, max }: { rest: Startup[]; step: number; max: number }) {
  return (
    <ol
      className={cn(
        "flex max-h-[652px] min-h-0 flex-col justify-end self-end pb-[10px] tall:order-2 tall:max-h-none tall:justify-start tall:self-auto",
        rest.length > 6 ? "gap-[8px]" : "gap-[14px]",
      )}
      style={{ height: "100%" }}
    >
      {rest.map((s, i) => {
        const rank = i + 4;
        // Sonuncu ilk açılır: rest.length - i'inci adımda
        const revealed = step >= rest.length - i;
        return (
          <li key={s.id} className="flex max-h-[84px] min-h-0 flex-1 items-center gap-[20px] [container-type:size] tall:flex-[0_1_84px]">
            <span className="w-[64px] text-right text-[length:40cqh] font-black text-zinc-500 tabular">#{rank}</span>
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
                  <StartupLogo startup={s} className="size-[76cqh] text-[length:28cqh]" rounded="rounded-[19cqh]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[length:36cqh] font-bold leading-tight">{s.name}</p>
                    <div className="mt-[9cqh] h-[16cqh] overflow-hidden rounded-full bg-white/[0.06]">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-violet-600 to-violet-400"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(2, (s.total_raised / max) * 100)}%` }}
                        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                  </div>
                  <span className="w-[170px] text-right font-display text-[length:38cqh] font-bold text-zinc-100 tabular">
                    <AnimatedNumber value={s.total_raised} short stiffness={45} />
                  </span>
                </motion.div>
              ) : (
                <div key="h" className="h-[76cqh] flex-1 rounded-[19cqh] border border-dashed border-white/10 bg-white/[0.02]" />
              )}
          </li>
        );
      })}
    </ol>
  );
}

/** Kürsü — 2. | 1. | 3. */
export function RevealPodium({
  ranked,
  podiumCount,
  podiumRevealed,
  revealedRank,
}: {
  ranked: Startup[];
  podiumCount: number;
  podiumRevealed: number;
  revealedRank: PodiumRank;
}) {
  return (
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
              <div className="mb-[18px] flex h-[230px] w-full flex-col items-center justify-end text-center tall:h-[260px]">
                {/* Bilerek AnimatePresence yok: "?" sonsuz nabız animasyonundadır; mode="wait"
                    onun çıkışını beklerken yeni içerik hiç gelmiyordu. */}
                {revealed ? (
                    <motion.div
                      key="who"
                      initial={{ opacity: 0, y: -80, scale: 0.6 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      // Yay (spring) geçişi yalnızca 2 kare destekler → tek hedef, sıçrama yaydan gelir
                      transition={{ type: "spring", stiffness: 200, damping: justRevealed ? 9 : 14 }}
                      className={cn("flex w-full flex-col items-center", s.name.length > 20 ? "gap-[8px]" : "gap-[12px]")}
                    >
                      {/* Taç logonun köşesinde: üstte ayrı satır olsaydı başlık alanına taşıyordu */}
                      <div className="relative">
                        <StartupLogo startup={s} className={cn("size-[100px] text-[36px] ring-[6px]", p.ring)} rounded="rounded-[28px]" />
                        {rank === 1 && (
                          <Crown className="absolute -top-[28px] -right-[30px] size-[60px] rotate-[18deg] text-yellow-300 drop-shadow-[0_0_20px_rgba(250,204,21,0.8)]" />
                        )}
                      </div>
                      {/* 20 karakterden uzun adlar iki satıra bölünür (tek satırda "…" ile kesiliyordu) */}
                      <p
                        className={cn(
                          "max-w-full font-display font-bold",
                          s.name.length > 20
                            ? "line-clamp-2 text-[24px] leading-[1.15] text-balance"
                            : cn("truncate", s.name.length > 15 ? "text-[26px]" : "text-[34px]"),
                        )}
                      >
                        {s.name}
                      </p>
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
  );
}
