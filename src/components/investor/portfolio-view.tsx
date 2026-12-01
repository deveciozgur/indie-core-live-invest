"use client";

import { motion } from "framer-motion";
import { useShallow } from "zustand/react/shallow";
import { StartupLogo } from "@/components/StartupLogo";
import { formatIC, formatShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import { selectBalance, selectTotalInvested, useInvestorStore } from "@/stores/investor-store";

/**
 * Portföy: toplam yatırım + girişim bazında dağılım.
 * @param embedded Masaüstü yan panelinde (yatırım panelinin altında) kenar boşluksuz gösterim
 */
export function PortfolioView({ embedded = false }: { embedded?: boolean }) {
  const startups = useEventStore((s) => s.startups);
  const total = useInvestorStore(selectTotalInvested);
  const balance = useInvestorStore(selectBalance);
  const holdings = useInvestorStore(
    useShallow((s) => {
      const map: Record<string, number> = { ...s.portfolio };
      for (const p of s.pending) map[p.startupId] = (map[p.startupId] ?? 0) + p.amount;
      return map;
    }),
  );

  const budget = total + balance;
  const share = budget > 0 ? total / budget : 0;
  const items = Object.entries(holdings)
    .map(([id, amount]) => ({ startup: startups.find((s) => s.id === id), amount }))
    .filter((x): x is { startup: NonNullable<typeof x.startup>; amount: number } => !!x.startup && x.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return (
    <div className={embedded ? "space-y-3" : "space-y-4 px-4 pt-4 pb-10 lg:px-6 lg:pt-6"}>
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[linear-gradient(140deg,rgba(124,58,237,0.24),rgba(17,17,24,0.9)_60%)] p-5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Toplam yatırımınız</p>
        <p className="mt-1 font-display text-3xl font-bold tabular">
          {formatIC(total)} <span className="text-base text-emerald-300">$IC</span>
        </p>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
          aria-label="Bütçenin yatırılan oranı"
        >
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 via-amber-400 to-emerald-400"
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, share * 100)}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-zinc-400 tabular">
          Bütçenizin %{Math.round(share * 100)} kadarını {items.length} girişime yatırdınız
        </p>
      </section>

      {items.length === 0 ? (
        <p className={embedded ? "px-2 py-4 text-center text-sm text-zinc-400" : "py-10 text-center text-zinc-400"}>
          Henüz yatırım yapmadınız. Sahnedeki girişimlere yatırım yaparak portföyünüzü oluşturun.
        </p>
      ) : (
        <ul className="space-y-2" aria-label="Yatırım dağılımı">
          {items.map(({ startup, amount }, i) => (
            <li key={startup.id} className={cn("glass flex items-center gap-3 rounded-2xl p-3", i === 0 && "!border-emerald-400/25")}>
              <StartupLogo startup={startup} className="size-11 text-sm" rounded="rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display font-semibold">{startup.name}</p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-emerald-400" style={{ width: `${total ? (amount / total) * 100 : 0}%` }} />
                </div>
              </div>
              <div className="text-right">
                <p className="font-display font-bold text-emerald-300 tabular">{formatShort(amount)}</p>
                <p className="text-[11px] text-zinc-500 tabular">%{total ? Math.round((amount / total) * 100) : 0}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
