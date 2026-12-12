"use client";

import { memo } from "react";
import { motion } from "framer-motion";
import { Lock, Users } from "lucide-react";
import { StartupLogo } from "@/components/StartupLogo";
import { formatIC, formatShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { selectStartupHolding, useInvestorStore } from "@/stores/investor-store";
import type { Startup } from "@/types/database";
import { Floaters } from "./floaters";

/* ───────────────────────── Sahnedeki girişim — vitrin kartı ───────────────────────── */

export const HeroPitchCard = memo(function HeroPitchCard({
  startup,
  selected,
  onSelect,
}: {
  startup: Startup;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const mine = useInvestorStore(selectStartupHolding(startup.id));

  return (
    <motion.button
      type="button"
      key={startup.id}
      onClick={() => onSelect(startup.id)}
      initial={{ opacity: 0, y: 14, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 160, damping: 18 }}
      aria-pressed={selected}
      className={cn(
        "relative w-full overflow-hidden rounded-[1.75rem] p-5 text-left transition-shadow lg:p-8",
        "bg-[linear-gradient(160deg,rgba(249,115,22,0.16),rgba(17,17,24,0.92)_45%,rgba(124,58,237,0.14))]",
        selected ? "neon-live" : "border border-white/10",
      )}
    >
      <div className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-[radial-gradient(circle,rgba(249,115,22,0.28),transparent_65%)]" />

      <span
        lang="en"
        className="relative mb-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-red-500 px-3 py-1 font-display text-[11px] font-bold tracking-[0.2em] text-white shadow-[0_0_20px_-4px_rgba(249,115,22,0.9)]"
      >
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-80" />
          <span className="relative inline-flex size-2 rounded-full bg-white" />
        </span>
        LIVE ON STAGE
      </span>

      <div className="relative flex items-center gap-4">
        <StartupLogo startup={startup} className="size-16 shrink-0 text-xl lg:size-24 lg:text-3xl" />
        <div className="min-w-0">
          <h2 className="truncate font-display text-[1.7rem] leading-tight font-bold tracking-tight lg:text-4xl">{startup.name}</h2>
          {startup.tagline && (
            <p className="mt-0.5 line-clamp-2 text-[15px] leading-snug font-medium text-violet-100/90 lg:mt-1 lg:text-lg">
              {startup.tagline}
            </p>
          )}
        </div>
      </div>

      {startup.founders && (
        <p className="relative mt-4 flex items-center gap-2 text-xs text-zinc-300 lg:text-sm">
          <Users className="size-3.5 shrink-0 text-zinc-500" />
          <span className="truncate">{startup.founders}</span>
        </p>
      )}
      {mine > 0 && (
        <p className="relative mt-3 inline-flex rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 tabular">
          Yatırımınız: {formatIC(mine)} $IC
        </p>
      )}
      <Floaters startupId={startup.id} className="right-5 top-5" />
    </motion.button>
  );
});

/* ───────────────────────── Liste satırı ───────────────────────── */

export const StartupRow = memo(function StartupRow({
  startup,
  enabled,
  selected,
  onSelect,
}: {
  startup: Startup;
  enabled: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const mine = useInvestorStore(selectStartupHolding(startup.id));

  return (
    <li>
      <button
        type="button"
        disabled={!enabled}
        onClick={() => onSelect(startup.id)}
        aria-pressed={selected}
        className={cn(
          "relative flex min-h-[64px] w-full items-center gap-3 rounded-2xl p-3 text-left transition active:scale-[0.98]",
          selected ? "neon-brand bg-violet-500/12" : "glass",
          enabled && !selected && "hover:border-white/20 hover:bg-white/[0.06]",
          !enabled && "opacity-45",
        )}
      >
        <StartupLogo startup={startup} className="size-11 text-sm" rounded="rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display font-semibold">{startup.name}</span>
          <span className="block truncate text-xs text-zinc-400">{startup.tagline}</span>
        </span>
        {mine > 0 && (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300 tabular">
            {formatShort(mine)}
          </span>
        )}
        {!enabled && <Lock className="size-4 text-muted-foreground" aria-label="Kilitli" />}
        <Floaters startupId={startup.id} className="right-12 top-2" />
      </button>
    </li>
  );
});
