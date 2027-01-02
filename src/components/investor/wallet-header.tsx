"use client";

import { motion } from "framer-motion";
import { Loader2, WifiOff } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { splitAvatar } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import { selectBalance, selectHasPending, selectTotalInvested, useInvestorStore } from "@/stores/investor-store";

/**
 * Üstte sabit "oyun cüzdanı": kalan $IC bakiyesi kredi kartı görünümünde.
 * Doluluk barı kalan bütçeyi gösterir; yatırım yaptıkça daralır.
 */
export function WalletHeader() {
  const connection = useEventStore((s) => s.status);
  const nickname = useInvestorStore((s) => s.nickname) ?? "";
  const balance = Math.max(0, useInvestorStore(selectBalance));
  const invested = useInvestorStore(selectTotalInvested);
  const syncing = useInvestorStore(selectHasPending);

  const budget = balance + invested;
  const left = budget > 0 ? balance / budget : 1;
  const { avatar, name } = splitAvatar(nickname);

  return (
    <header className="sticky top-0 z-20 px-3 pt-[max(env(safe-area-inset-top),10px)] pb-2 lg:px-6 lg:pt-5">
      <div className="relative overflow-hidden rounded-[1.6rem] border border-white/12 bg-[linear-gradient(135deg,rgba(124,58,237,0.38),rgba(17,17,24,0.92)_48%,rgba(16,185,129,0.16))] p-4 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl lg:p-5">
        {/* Kart parıltısı — yalnızca opaklık/transform */}
        <div className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.35),transparent_65%)]" />

        <div className="relative flex items-center justify-between gap-3">
          <p lang="en" className="font-display text-[10px] font-bold uppercase tracking-[0.3em] text-violet-200/90">
            Indie Core · Yatırım Cüzdanı
          </p>
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300" aria-live="polite">
            {connection === "offline" ? (
              <>
                <WifiOff className="size-3.5 text-destructive" aria-hidden /> Bağlantı kesildi
              </>
            ) : (
              <>
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
                </span>
                Canlı
              </>
            )}
          </span>
        </div>

        <div className="relative mt-3 flex items-end justify-between gap-3">
          {/* Bakiye daralmaz ("$IC" ad etiketinin altına taşmasın); yer yetmezse ad kısalır */}
          <div className="shrink-0 whitespace-nowrap">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Bakiyeniz {syncing && <Loader2 className="ml-1 inline size-3 animate-spin" aria-label="Gönderiliyor" />}
            </p>
            <p className="font-display text-[clamp(1.6rem,8.2vw,2rem)] leading-none font-bold text-white tabular lg:text-[2.6rem]" aria-live="polite">
              <AnimatedNumber value={balance} stiffness={180} />
              <span className="ml-1.5 text-sm font-semibold text-emerald-300">$IC</span>
            </p>
          </div>
          <div className="flex min-w-0 items-center gap-2 rounded-full border border-white/10 bg-black/30 py-1 pr-3 pl-1">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-base" aria-hidden>
              {avatar ?? "👼"}
            </span>
            <span className="truncate text-sm font-semibold">{name}</span>
          </div>
        </div>

        {/* Kalan bütçe barı */}
        <div className="relative mt-3.5">
          <div
            className="h-2 overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-label="Kalan bütçe"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(left * 100)}
          >
            <motion.div
              className={cn(
                "h-full rounded-full",
                left > 0.25 ? "bg-gradient-to-r from-emerald-400 to-emerald-300" : "bg-gradient-to-r from-amber-500 to-amber-300",
              )}
              initial={false}
              animate={{ width: `${Math.max(0, Math.min(100, left * 100))}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
            />
          </div>
          <p className="mt-1.5 flex justify-between text-[11px] text-zinc-400 tabular">
            <span>Kullanılabilir bütçe: %{Math.round(left * 100)}</span>
            {invested > 0 && <span className="text-zinc-300">Yatırılan: %{Math.round((1 - left) * 100)}</span>}
          </p>
        </div>
      </div>
    </header>
  );
}
