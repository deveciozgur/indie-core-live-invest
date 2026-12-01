"use client";

import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import type { EventStats } from "@/hooks/use-event-stats";
import { Eyebrow } from "./shared";

/** VOTING_LOCKED — "Oylama kilitlendi, hesaplanıyor" + gecenin genel istatistikleri. */
export function LockedScene({ stats }: { stats: EventStats | null }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-[120px] text-center tall:px-[64px]">
      <div className="relative mb-[56px]">
        {/* Dönen tarama halkası */}
        <motion.div
          className="absolute -inset-[36px] rounded-full border-[6px] border-transparent border-t-violet-400 border-r-orange-400"
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1.6, ease: "linear" }}
        />
        <motion.div
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 180, damping: 12 }}
          className="grid size-[200px] place-items-center rounded-full bg-gradient-to-br from-rose-500 to-violet-600 shadow-[0_0_120px_-10px_rgba(244,63,94,0.7)]"
        >
          <Lock className="size-[96px]" strokeWidth={2.5} />
        </motion.div>
      </div>

      <Eyebrow>Yatırımlar kapandı</Eyebrow>
      <h1 className="mt-[20px] font-display text-[116px] font-bold leading-none tracking-tight text-balance tall:text-[100px] tall:leading-[1.05]">
        Community Choice oylaması kilitlendi
      </h1>
      <p className="mt-[28px] text-[44px] text-zinc-300 text-balance">
        Sonuçlar hesaplanıyor
        <motion.span animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1.4 }}>
          …
        </motion.span>
      </p>

      {stats && (
        <motion.dl
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mt-[80px] grid grid-cols-3 gap-[40px] tall:grid-cols-1 tall:gap-[24px]"
        >
          <Stat label="Melek yatırımcı" value={stats.investorCount} />
          <Stat label="Yatırım işlemi" value={stats.investmentCount} />
          <Stat label="Toplam yatırım ($IC)" value={stats.totalInvested} short />
        </motion.dl>
      )}
    </div>
  );
}

function Stat({ label, value, short }: { label: string; value: number; short?: boolean }) {
  return (
    <div className="min-w-[340px] rounded-[32px] border border-white/10 bg-[#14141c]/85 px-[40px] py-[32px] tall:min-w-[560px]">
      <dt className="text-[22px] font-bold uppercase tracking-[0.2em] text-zinc-500">{label}</dt>
      <dd className="mt-[10px] font-display text-[76px] font-bold leading-none text-emerald-300 tabular">
        <AnimatedNumber value={value} short={short} stiffness={40} />
      </dd>
    </div>
  );
}
