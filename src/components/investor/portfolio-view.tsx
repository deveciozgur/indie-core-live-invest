"use client";

import { motion } from "framer-motion";
import { useShallow } from "zustand/react/shallow";
import { StartupLogo } from "@/components/StartupLogo";
import { formatIC, formatShort } from "@/lib/format";
import { useEventStore } from "@/stores/event-store";
import { selectBalance, selectTotalInvested, useInvestorStore } from "@/stores/investor-store";

/** @param embedded Masaüstü yan panelinde (yatırım panelinin altında) kenar boşluksuz gösterim */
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
      <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-primary/20 to-transparent p-5">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Toplam yatırımın</p>
        <p className="mt-1 text-3xl font-extrabold tabular">
          {formatIC(total)} <span className="text-base text-muted-foreground">$IC</span>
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
            className="h-full rounded-full bg-gradient-to-r from-violet-500 via-orange-400 to-emerald-400"
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, share * 100)}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Bütçenin %{Math.round(share * 100)}&apos;ini yatırdın</p>
      </section>

      {items.length === 0 ? (
        <p className={embedded ? "px-2 py-4 text-center text-sm text-muted-foreground" : "py-10 text-center text-muted-foreground"}>Henüz yatırım yapmadın. İlk melek yatırımın seni bekliyor! 🚀</p>
      ) : (
        <ul className="space-y-2">
          {items.map(({ startup, amount }) => (
            <li key={startup.id} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-card/60 p-3">
              <StartupLogo startup={startup} className="size-11 text-sm" rounded="rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{startup.name}</p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-emerald-400" style={{ width: `${total ? (amount / total) * 100 : 0}%` }} />
                </div>
              </div>
              <p className="font-bold text-emerald-300 tabular">{formatShort(amount)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
