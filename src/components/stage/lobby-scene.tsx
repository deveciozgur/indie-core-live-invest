"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import type { EventStats } from "@/hooks/use-event-stats";
import { splitAvatar } from "@/lib/avatar";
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
        <h1 className="mt-[14px] font-display text-[80px] font-bold leading-none tracking-tight text-balance tall:leading-[1.1]">
          Akıllı telefonunuzla <span className="text-gradient">yatırıma katılın</span>
        </h1>
      </header>

      {/* Yatay: sol kanat | QR | sağ kanat. Dikey: QR, altında tüm katılanlar ortalanmış */}
      <div className="mt-[28px] grid w-full flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-[64px] tall:mt-[44px] tall:flex tall:flex-col tall:justify-center tall:gap-[56px]">
        <JoinWing names={left} align="right" className="tall:hidden" />

        {/* Dev QR */}
        <div className="flex flex-col items-center">
          {/* Neon çerçeveli QR kartı: degrade kenar + gölge ışıması (blur filtresi yok) */}
          <motion.div
            initial={{ scale: 0.9, rotate: -3 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 80, damping: 12 }}
            className="rounded-[48px] bg-[linear-gradient(135deg,#9333ea,#f97316_50%,#10b981)] p-[8px] shadow-[0_0_80px_-6px_rgba(147,51,234,0.75),0_0_140px_-20px_rgba(249,115,22,0.55)]"
          >
            <div className="rounded-[40px] bg-white p-[28px] tall:[&>svg]:size-[720px]">
              {joinUrl && <QRCodeSVG value={joinUrl} size={480} level="M" marginSize={0} />}
            </div>
          </motion.div>
          <p className="mt-[32px] rounded-[20px] border border-white/15 bg-black/50 px-[36px] py-[14px] font-display text-[40px] font-bold tracking-tight text-white">
            {joinUrl.replace(/^https?:\/\//, "")}
          </p>
        </div>

        <JoinWing names={right} align="left" className="tall:hidden" />
        <JoinWing names={joins.slice(0, 8)} align="center" className="hidden tall:flex" />
      </div>

      <footer className="mt-[36px] flex items-center gap-[40px] tall:flex-col tall:gap-[20px]">
        {/* Dev salon sayacı */}
        <div className="flex items-center gap-[24px] rounded-[28px] border border-emerald-400/30 bg-emerald-500/10 px-[36px] py-[14px] shadow-[0_0_60px_-16px_rgba(16,185,129,0.7)]">
          <span className="relative flex size-[22px]">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-[22px] rounded-full bg-emerald-400" />
          </span>
          <span className="font-display text-[30px] font-bold uppercase tracking-[0.12em] text-emerald-100">Salondaki yatırımcı</span>
          <AnimatedNumber value={stats?.investorCount ?? 0} className="font-display text-[72px] leading-none font-bold text-emerald-300 tabular" />
        </div>
        <span className="text-[32px] font-semibold text-zinc-300">
          Katılımcı başına <b className="font-display text-amber-300 tabular">{formatIC(budget)} $IC</b> sanal yatırım bütçesi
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
        "relative flex gap-[14px]",
        align === "center" ? "flex-row flex-wrap content-start justify-center" : "flex-col",
        align === "right" && "items-end",
        align === "left" && "items-start",
        className,
      )}
      aria-label="Yeni katılanlar"
    >
      {/* popLayout: çıkan adlar yer kaplamaz; toplu yenilemede liste uzayıp sayacı örtmesin */}
      <AnimatePresence initial={false} mode="popLayout">
        {names.map((j) => (
          <motion.li
            key={`${j.nickname}-${j.joined_at}`}
            layout
            initial={{ opacity: 0, x: align === "right" ? -60 : align === "left" ? 60 : 0, scale: 0.8 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            className="flex max-w-[440px] items-center gap-[12px] rounded-full border border-white/12 bg-[#14141c]/85 px-[24px] py-[12px] text-[28px] font-semibold shadow-[0_8px_24px_-10px_rgba(0,0,0,0.9)]"
          >
            <span aria-hidden>{splitAvatar(j.nickname).avatar ?? "👼"}</span>
            <span className="truncate">{splitAvatar(j.nickname).name}</span>
            <span className="text-[20px] font-normal text-emerald-400">katıldı</span>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
