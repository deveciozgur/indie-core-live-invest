"use client";

import { useCallback, useEffect, useRef } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { Rocket, TrendingUp, Users } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { StartupLogo } from "@/components/StartupLogo";
import type { FeedItem } from "@/hooks/use-stage-feed";
import { formatIC } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import { MomentumMeter, momentumGlow, useMomentum } from "./momentum";
import { Eyebrow, LiveFeed, MiniQr } from "./shared";

/**
 * Girişim adı sahnede "…" ile kesilmesin: uzun adlar küçülür, çok uzunlar iki satıra iner.
 * Dikey dolgu, overflow hidden'ın Ç/Ş çengelini ve İ noktasını kırpmasını önler.
 */
function nameClass(name: string): string {
  if (name.length <= 13) return "-my-[16px] truncate py-[16px] text-[108px] leading-none tall:text-[84px]";
  if (name.length <= 20) return "-my-[12px] truncate py-[12px] text-[72px] leading-none tall:text-[68px]";
  return "-my-[8px] line-clamp-2 py-[8px] text-[56px] leading-[1.1]";
}

/**
 * PITCHING — solda sahnedeki girişimin profili + canlı fon sayacı,
 * sağda kısmalı canlı yatırım akışı, köşede sabit mini QR.
 */
export function PitchScene({ joinUrl, feed, investorCount }: { joinUrl: string; feed: FeedItem[]; investorCount: number }) {
  const startups = useEventStore((s) => s.startups);
  const activeId = useEventStore((s) => s.config?.active_startup_id ?? null);
  const active = startups.find((s) => s.id === activeId) ?? null;
  const nameOf = useCallback((id: string) => startups.find((s) => s.id === id)?.name, [startups]);

  const total = startups.reduce((sum, s) => sum + s.total_raised, 0);
  const share = active && total > 0 ? active.total_raised / total : 0;
  const momentum = useMomentum(active?.id ?? null, active?.total_raised ?? 0);

  return (
    <div className="absolute inset-0 grid grid-cols-[minmax(0,58fr)_minmax(560px,36fr)] gap-[56px] px-[80px] py-[64px] tall:grid-cols-1 tall:grid-rows-[auto_minmax(0,1fr)] tall:gap-[48px] tall:px-[56px] tall:pt-[96px]">
      {/* SOL (dikeyde ÜST) — girişim profili */}
      <section className="flex min-h-0 min-w-0 flex-col justify-center">
        {active ? (
          <motion.div
            key={active.id}
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: "spring", stiffness: 70, damping: 16 }}
            className="min-w-0 space-y-[36px]"
          >
            <span className="inline-flex items-center gap-[14px] rounded-full bg-gradient-to-r from-orange-500 to-red-500 px-[26px] py-[12px] font-display text-[24px] font-bold tracking-[0.2em] text-white shadow-[0_0_40px_-6px_rgba(249,115,22,0.9)]">
              <span className="relative flex size-[14px]">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-80" />
                <span className="relative inline-flex size-[14px] rounded-full bg-white" />
              </span>
              ŞU AN SAHNEDE
            </span>

            <div className="flex items-center gap-[40px] tall:gap-[32px]">
              <StartupLogo startup={active} className="size-[176px] shrink-0 text-[64px] tall:size-[140px] tall:text-[52px]" rounded="rounded-[40px]" />
              <div className="min-w-0">
                <h1 className={cn("font-display font-bold tracking-tight", nameClass(active.name))}>{active.name}</h1>
                {active.tagline && <p className="mt-[18px] line-clamp-2 text-[36px] font-medium text-violet-200">{active.tagline}</p>}
              </div>
            </div>

            {/* 600 karaktere kadar açıklama fon sayacını ekran dışına itmesin */}
            {active.description && <p className="line-clamp-3 max-w-[1000px] text-[30px] leading-snug text-zinc-400">{active.description}</p>}
            {active.founders && (
              <p className="flex min-w-0 items-center gap-[14px] text-[28px] text-zinc-300">
                <Users className="size-[32px] shrink-0 text-zinc-500" /> <span className="truncate">{active.founders}</span>
              </p>
            )}

            {/* Canlı fon sayacı */}
            <div
              className="rounded-[36px] border border-emerald-400/20 bg-[linear-gradient(150deg,rgba(16,185,129,0.14),rgba(17,17,24,0.85)_55%)] p-[40px] transition-shadow duration-700"
              style={{ boxShadow: momentumGlow(momentum.level) }}
            >
              <div className="flex items-start justify-between gap-[24px] tall:flex-col">
                <p className="flex items-center gap-[12px] text-[22px] font-bold uppercase tracking-[0.25em] text-zinc-400">
                  <TrendingUp className="size-[28px] text-emerald-400" /> Toplanan fon
                </p>
                <MomentumMeter momentum={momentum} />
              </div>
              <FundCounter value={active.total_raised} />
              <div className="mt-[28px] h-[18px] overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="relative h-full rounded-full bg-gradient-to-r from-violet-500 via-orange-400 to-emerald-400"
                  animate={{ width: `${Math.max(2, share * 100)}%` }}
                  transition={{ type: "spring", stiffness: 50, damping: 16 }}
                >
                  <div className="animate-shimmer absolute inset-0" />
                </motion.div>
              </div>
              <p className="mt-[14px] text-[24px] text-zinc-400">Toplam yatırımın %{Math.round(share * 100)} kadarı</p>
            </div>
          </motion.div>
        ) : (
          <div className="space-y-[24px] text-center">
            <Rocket className="mx-auto size-[120px] text-violet-400" />
            <h1 className="font-display text-[84px] font-bold text-balance">Bir sonraki sunum hazırlanıyor…</h1>
            <p className="text-[36px] text-zinc-400">Sunum başladığında yatırımlarınızı yapabilirsiniz.</p>
          </div>
        )}
      </section>

      {/* SAĞ — canlı akış */}
      <section className="relative flex min-h-0 flex-col rounded-[36px] border border-white/10 bg-[#0d0d13]/85 p-[32px]">
        <div className="mb-[24px] flex items-center justify-between">
          <h2 className="flex items-center gap-[14px] font-display text-[30px] font-bold tracking-wide">
            <span className="relative flex size-[16px]">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
              <span className="relative inline-flex size-[16px] rounded-full bg-rose-500" />
            </span>
            CANLI YATIRIM AKIŞI
          </h2>
          <span className="text-[24px] text-zinc-400">
            <b className="text-white tabular">{formatIC(investorCount)}</b> yatırımcı
          </span>
        </div>

        <div className="relative mb-[190px] min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent)]">
          <LiveFeed items={feed} highlightStartupId={active?.id} nameOf={nameOf} />
          {feed.length === 0 && <p className="pt-[160px] text-center text-[30px] text-zinc-400">İlk yatırım bekleniyor…</p>}
        </div>

        <MiniQr joinUrl={joinUrl} className="absolute right-[32px] bottom-[32px]" />
      </section>

      <Eyebrow className="absolute left-[80px] top-[28px] text-[18px] opacity-60 tall:top-[40px] tall:left-[56px]">
        <span lang="en">Indie Core</span> · Demo Day
      </Eyebrow>
    </div>
  );
}

/** Dev fon sayacı: sayarak artar (yay animasyonu) ve her artışta hafifçe zıplar. */
function FundCounter({ value }: { value: number }) {
  const controls = useAnimationControls();
  const prev = useRef(value);
  useEffect(() => {
    if (value > prev.current) void controls.start({ scale: [1, 1.07, 1], transition: { duration: 0.45, ease: "easeOut" } });
    prev.current = value;
  }, [value, controls]);

  return (
    <motion.p
      animate={controls}
      style={{ transformOrigin: "left center" }}
      className="mt-[12px] font-display text-[136px] leading-none font-bold text-emerald-300 tabular tall:text-[108px]"
    >
      <AnimatedNumber value={value} stiffness={55} />
      <span className="ml-[20px] text-[48px] text-emerald-600">$IC</span>
    </motion.p>
  );
}
