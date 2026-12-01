"use client";

import { motion } from "framer-motion";
import { StartupLogo } from "@/components/StartupLogo";
import { useEventStore } from "@/stores/event-store";
import { Eyebrow } from "./shared";

/**
 * LEADERBOARD_SUSPENSE — girişimler SUNUM SIRASIYLA listelenir (sıralama ipucu
 * vermemek için), miktarlar "??? $IC". Bar uzunlukları da sahtedir ve eşittir.
 * Not: gerçek rakamlar DOM'a hiç yazılmaz (bulanıklaştırılmış metin bile değil).
 */
export function SuspenseScene() {
  const startups = useEventStore((s) => s.startups);
  const rowH = Math.min(120, Math.floor(720 / Math.max(1, startups.length)) - 16);

  return (
    <div className="absolute inset-0 flex flex-col px-[120px] py-[72px] tall:px-[56px] tall:py-[120px]">
      <header className="mb-[48px] text-center">
        <Eyebrow>Büyük final</Eyebrow>
        <h1 className="mt-[16px] text-[96px] font-extrabold leading-none tracking-tight text-balance tall:leading-[1.1]">
          Halkın şampiyonu <span className="text-gradient">kim?</span>
        </h1>
      </header>

      <ol className="flex flex-1 flex-col justify-center gap-[16px]">
        {startups.map((s, i) => (
          <motion.li
            key={s.id}
            initial={{ opacity: 0, x: -60 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.12, type: "spring", stiffness: 120, damping: 18 }}
            className="flex items-center gap-[28px] tall:gap-[20px]"
            style={{ height: rowH }}
          >
            <span className="w-[70px] shrink-0 text-center text-[44px] font-black text-zinc-600 tall:w-[40px]">?</span>
            <StartupLogo startup={s} className="size-[88px] shrink-0 text-[32px] tall:size-[72px] tall:text-[26px]" rounded="rounded-[22px]" />
            <span className="w-[440px] shrink-0 truncate text-[44px] font-bold tall:w-[330px] tall:text-[38px]">{s.name}</span>
            <div className="relative h-[56px] flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-zinc-700 to-zinc-500"
                initial={{ width: "0%" }}
                animate={{ width: ["35%", "62%", "48%"] }}
                transition={{ repeat: Infinity, repeatType: "mirror", duration: 2.4 + (i % 3) * 0.4, ease: "easeInOut" }}
              >
                <div className="animate-shimmer absolute inset-0" />
              </motion.div>
            </div>
            <motion.span
              className="w-[300px] shrink-0 text-right text-[48px] font-extrabold text-zinc-400 tabular tall:w-[190px] tall:text-[38px]"
              animate={{ opacity: [0.4, 1, 0.4] }}
              transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.15 }}
            >
              ??? $IC
            </motion.span>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}
