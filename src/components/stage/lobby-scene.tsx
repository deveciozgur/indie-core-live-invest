"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import type { EventStats } from "@/hooks/use-event-stats";
import { formatIC } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Eyebrow } from "./shared";

/**
 * LOBBY_QR — ortada dev QR, altında URL; sol/sağ kanatlarda salona yeni katılanların
 * canlı isim akışı, üstte toplam yatırımcı sayacı.
 */
export function LobbyScene({ joinUrl, stats, budget }: { joinUrl: string; stats: EventStats | null; budget: number }) {
  const joins = stats?.recentJoins ?? [];
  const left = joins.filter((_, i) => i % 2 === 0).slice(0, 7);
  const right = joins.filter((_, i) => i % 2 === 1).slice(0, 7);

  return (
    <div className="absolute inset-0 flex flex-col items-center px-[96px] pt-[64px] pb-[56px] tall:px-[56px] tall:pt-[96px] tall:pb-[80px]">
      <header className="text-center">
        <Eyebrow>
          <span lang="en">Indie Core</span> · Demo Day
        </Eyebrow>
        <h1 className="mt-[14px] text-[76px] font-extrabold leading-none tracking-tight text-balance tall:leading-[1.1]">
          Telefonunu çıkar, <span className="text-gradient">melek yatırımcı ol!</span>
        </h1>
      </header>

      {/* Yatay: sol kanat | QR | sağ kanat. Dikey: QR, altında tüm katılanlar ortalanmış */}
      <div className="mt-[44px] grid w-full flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-[64px] tall:flex tall:flex-col tall:justify-center tall:gap-[56px]">
        <JoinWing names={left} align="right" className="tall:hidden" />

        {/* Dev QR */}
        <div className="flex flex-col items-center">
          <motion.div
            initial={{ scale: 0.9, rotate: -3 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 80, damping: 12 }}
            className="relative rounded-[40px] bg-white p-[28px] tall:[&>svg]:size-[720px]"
          >
            <div className="absolute -inset-[14px] -z-10 animate-pulse rounded-[52px] bg-gradient-to-br from-violet-500 via-orange-400 to-emerald-400 opacity-70 blur-2xl" />
            {joinUrl && <QRCodeSVG value={joinUrl} size={520} level="M" marginSize={0} />}
          </motion.div>
          <p className="mt-[32px] rounded-[20px] border border-white/15 bg-white/5 px-[32px] py-[12px] font-mono text-[34px] text-zinc-100">
            {joinUrl.replace(/^https?:\/\//, "")}
          </p>
        </div>

        <JoinWing names={right} align="left" className="tall:hidden" />
        <JoinWing names={joins.slice(0, 8)} align="center" className="hidden tall:flex" />
      </div>

      <footer className="mt-[36px] flex items-center gap-[48px] text-[34px] font-bold tall:flex-col tall:gap-[16px]">
        <span className="flex items-center gap-[18px]">
          <span className="relative flex size-[22px]">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-[22px] rounded-full bg-emerald-400" />
          </span>
          Şu an
          <AnimatedNumber value={stats?.investorCount ?? 0} className="text-[52px] text-emerald-400 tabular" />
          melek yatırımcı salonda!
        </span>
        <span className="text-zinc-400">
          Herkese <b className="text-emerald-400 tabular">{formatIC(budget)} $IC</b>
        </span>
      </footer>
    </div>
  );
}

function JoinWing({
  names,
  align,
  className,
}: {
  names: { nickname: string; joined_at: string }[];
  align: "left" | "right" | "center";
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "flex gap-[14px]",
        align === "center" ? "flex-row flex-wrap content-start justify-center" : "flex-col",
        align === "right" && "items-end",
        align === "left" && "items-start",
        className,
      )}
      aria-label="Yeni katılanlar"
    >
      <AnimatePresence initial={false}>
        {names.map((j) => (
          <motion.li
            key={`${j.nickname}-${j.joined_at}`}
            layout
            initial={{ opacity: 0, x: align === "right" ? -60 : align === "left" ? 60 : 0, scale: 0.8 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            className="flex max-w-[420px] items-center gap-[12px] rounded-full border border-white/10 bg-white/[0.05] px-[24px] py-[12px] text-[28px] font-semibold"
          >
            <span aria-hidden>👼</span>
            <span className="truncate">{j.nickname}</span>
            <span className="text-[20px] font-normal text-emerald-400">katıldı</span>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
