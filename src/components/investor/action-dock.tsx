"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronUp, Flame, Wallet } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { StartupLogo } from "@/components/StartupLogo";
import { QUICK_AMOUNTS } from "@/lib/constants";
import { formatIC, formatShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { selectBalance, selectTotalInvested, useInvestorStore } from "@/stores/investor-store";
import type { Startup } from "@/types/database";
import { Floaters } from "./floaters";
import type { InvestFn } from "./invest-view";

/* ───────────────────────── Başparmak bölgesi yatırım paneli ───────────────────────── */

export function ActionDock({
  target,
  open,
  scopeAll,
  onInvest,
  onOpenPortfolio,
}: {
  target: Startup | null;
  open: boolean;
  scopeAll: boolean;
  onInvest: InvestFn;
  onOpenPortfolio: () => void;
}) {
  const balance = useInvestorStore(selectBalance);
  const [custom, setCustom] = useState("");
  const customValue = Number(custom || 0);

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-2.5 pb-[max(env(safe-area-inset-bottom),10px)] lg:static lg:max-w-none lg:p-0">
      <div className="relative rounded-[1.75rem] border border-white/12 bg-[#101017]/95 p-3 shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.95)] backdrop-blur-xl lg:p-5 lg:shadow-xl">
        <PortfolioBar onOpen={onOpenPortfolio} />

        {balance <= 0 && (
          <p role="status" className="mb-3 rounded-2xl bg-emerald-500/10 px-3 py-2.5 text-center text-sm font-semibold text-emerald-300">
            Bütçenizin tamamını yatırdınız. Sonuçlar sahnede açıklanacak.
          </p>
        )}

        {target ? (
          <>
            <div className="relative mb-2.5 flex items-center gap-2 px-1 text-sm text-zinc-400">
              <StartupLogo startup={target} className="size-6 text-[10px]" rounded="rounded-md" />
              <span className="truncate">
                Seçili girişim: <b className="font-display text-foreground">{target.name}</b>
              </span>
              {/* Butonların üstünden yükselen "+100.000 $IC 💸" partikülleri */}
              <Floaters startupId={target.id} className="right-2 -top-1" />
            </div>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((amount) => (
                <AmountButton
                  key={amount}
                  disabled={amount > balance}
                  onPress={() => onInvest(target.id, amount, `q${amount}`)}
                  label={`${formatShort(amount)} $IC yatırım yap`}
                >
                  +{formatShort(amount)}
                </AmountButton>
              ))}
              <AmountButton allIn disabled={balance <= 0} onPress={() => onInvest(target.id, "ALL_IN", "allin")} label="Tüm bütçeyi yatır (All-In)">
                ALL-IN <Flame className="size-4" />
              </AmountButton>
            </div>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (customValue > 0 && onInvest(target.id, customValue, "custom")) {
                  setCustom("");
                  (document.activeElement as HTMLElement | null)?.blur();
                }
              }}
            >
              <label htmlFor="custom-amount" className="sr-only">
                Yatırım tutarı
              </label>
              <input
                id="custom-amount"
                inputMode="numeric"
                enterKeyHint="send"
                autoComplete="off"
                value={custom ? formatIC(customValue) : ""}
                onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 12))}
                placeholder="Tutar girin"
                className="h-12 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-4 font-display text-base tabular outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.94 }}
                disabled={!customValue || customValue > balance}
                className="h-12 cursor-pointer rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 px-5 font-display font-bold text-white transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Onayla
              </motion.button>
            </form>
          </>
        ) : (
          <p className="flex items-center gap-3 p-2 text-sm text-zinc-400">
            <Wallet className="size-5 shrink-0 opacity-60" />
            {!open
              ? "Yatırımlar şu anda kapalı."
              : scopeAll
                ? "Yatırım yapmak için listeden bir girişim seçin."
                : "Sahneye bir girişim çıktığında yatırım yapabilirsiniz."}
          </p>
        )}
      </div>
    </div>
  );
}

/** "Yatırımlarım (X girişim)" özet barı — dokununca portföy çekmecesi açılır (masaüstünde gizli). */
function PortfolioBar({ onOpen }: { onOpen: () => void }) {
  const total = useInvestorStore(selectTotalInvested);
  const count = useInvestorStore(
    useShallow((s) => {
      const ids = new Set(Object.entries(s.portfolio).filter(([, v]) => v > 0).map(([k]) => k));
      for (const p of s.pending) ids.add(p.startupId);
      return ids.size;
    }),
  );

  return (
    <button
      type="button"
      onClick={onOpen}
      className="mb-2.5 flex w-full items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-left text-sm transition active:bg-white/10 lg:hidden"
      aria-label="Portföyümü görüntüle"
    >
      <span className="font-semibold text-zinc-200">
        Yatırımlarım <span className="text-zinc-400">({count} girişim)</span>
      </span>
      <span className="flex items-center gap-1.5 font-display font-bold text-emerald-300 tabular">
        {formatShort(total)} $IC <ChevronUp className="size-4 text-zinc-400" />
      </span>
    </button>
  );
}

function AmountButton({
  children,
  onPress,
  disabled,
  allIn,
  label,
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  allIn?: boolean;
  label: string;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      transition={{ type: "spring", stiffness: 500, damping: 22 }}
      disabled={disabled}
      onClick={onPress}
      aria-label={label}
      className={cn(
        "flex min-h-[56px] cursor-pointer touch-manipulation items-center justify-center gap-1 rounded-2xl font-display text-[15px] font-bold tabular transition select-none disabled:cursor-not-allowed disabled:opacity-30",
        allIn
          ? "bg-allin text-white shadow-[0_6px_24px_-6px_rgba(245,158,11,0.7)] enabled:hover:brightness-110"
          : "border border-violet-400/30 bg-gradient-to-b from-violet-500/25 to-violet-600/10 text-violet-50 enabled:hover:from-violet-500/35",
      )}
    >
      {children}
    </motion.button>
  );
}
