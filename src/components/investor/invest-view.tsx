"use client";

import { memo, useState } from "react";
import { motion } from "framer-motion";
import { Flame, Lock, Radio, Wallet } from "lucide-react";
import { StartupLogo } from "@/components/StartupLogo";
import { canInvestIn } from "@/hooks/use-invest";
import { QUICK_AMOUNTS } from "@/lib/constants";
import { formatIC, formatShort } from "@/lib/format";
import { isInvestable } from "@/lib/stage-modes";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import { selectBalance, selectStartupHolding, useInvestorStore } from "@/stores/investor-store";
import type { Startup } from "@/types/database";
import { Floaters } from "./floaters";

type InvestFn = (startupId: string, amount: number | "ALL_IN", buttonKey: string) => boolean;

/**
 * Yatırım sekmesi: sahne kartı + liste + yatırım paneli.
 * Mobilde panel ekranın altına sabitlenir; lg+ ekranda sağ sütunda yapışkan durur ve
 * altında `sidebar` (portföy özeti) gösterilir.
 */
export function InvestView({ onInvest, sidebar }: { onInvest: InvestFn; sidebar?: React.ReactNode }) {
  const config = useEventStore((s) => s.config);
  const startups = useEventStore((s) => s.startups);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!config) return null;

  const active = startups.find((s) => s.id === config.active_startup_id) ?? null;
  const others = startups.filter((s) => s.id !== active?.id);
  const open = isInvestable(config.stage_mode);

  // Hedef: kullanıcının seçtiği (yatırılabilirse) → yoksa sahnedeki
  const selected = startups.find((s) => s.id === selectedId);
  const target =
    selected && canInvestIn(config, selected.id) ? selected : active && canInvestIn(config, active.id) ? active : null;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-8 lg:px-6 lg:pt-6">
      <div className="space-y-5 px-4 pt-4 pb-72 lg:px-0 lg:pt-0 lg:pb-12">
        {active ? (
          <ActiveCard startup={active} selected={target?.id === active.id} onSelect={setSelectedId} />
        ) : (
          <div className="rounded-3xl border border-dashed border-white/10 p-6 text-center text-muted-foreground">
            <Radio className="mx-auto mb-2 size-6 opacity-50" />
            Sıradaki sunum birazdan başlıyor…
          </div>
        )}

        {others.length > 0 && (
          <section aria-labelledby="others-title" className="space-y-2">
            <h2 id="others-title" className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {config.investment_scope === "ALL_STARTUPS" ? "Tüm girişimler" : "Diğer girişimler · şu an kilitli"}
            </h2>
            <ul className="grid grid-cols-1 gap-2 xl:grid-cols-2">
              {others.map((s) => (
                <StartupRow
                  key={s.id}
                  startup={s}
                  enabled={canInvestIn(config, s.id)}
                  selected={target?.id === s.id}
                  onSelect={setSelectedId}
                />
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="lg:sticky lg:top-28 lg:space-y-4 lg:pb-8" aria-label="Yatırım paneli">
        <InvestPad target={target} open={open} scopeAll={config.investment_scope === "ALL_STARTUPS"} onInvest={onInvest} />
        {sidebar && <div className="hidden lg:block">{sidebar}</div>}
      </aside>
    </div>
  );
}

/* ───────────────────────── Sahnedeki girişim kartı ───────────────────────── */

const ActiveCard = memo(function ActiveCard({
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
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 160, damping: 18 }}
      aria-pressed={selected}
      className={cn(
        "relative w-full overflow-hidden rounded-3xl border p-5 text-left transition-colors lg:p-8",
        selected ? "border-orange-400/60 bg-gradient-to-br from-orange-500/15 via-primary/10 to-transparent" : "border-white/10 bg-card/70",
      )}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-orange-500/20 blur-3xl" />
      <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-3 py-1 text-[11px] font-extrabold tracking-wider text-black">
        <span className="size-1.5 animate-pulse rounded-full bg-black" /> ŞU AN SAHNEDE
      </span>
      <div className="flex items-center gap-4">
        <StartupLogo startup={startup} className="size-16 text-xl lg:size-24 lg:text-3xl" />
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-extrabold lg:text-4xl">{startup.name}</h2>
          {startup.tagline && <p className="text-sm text-zinc-300 text-pretty lg:mt-1 lg:text-lg">{startup.tagline}</p>}
        </div>
      </div>
      {startup.founders && <p className="mt-3 text-xs text-muted-foreground lg:text-sm">Kurucular: {startup.founders}</p>}
      {mine > 0 && (
        <p className="mt-3 inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 tabular">
          Senin yatırımın: {formatIC(mine)} $IC
        </p>
      )}
      <Floaters startupId={startup.id} className="right-5 top-5" />
    </motion.button>
  );
});

/* ───────────────────────── Liste satırı ───────────────────────── */

const StartupRow = memo(function StartupRow({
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
          "relative flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.98]",
          selected ? "border-primary/70 bg-primary/10" : "border-white/5 bg-card/60",
          enabled && !selected && "cursor-pointer hover:border-white/15 hover:bg-card/80",
          !enabled && "opacity-45",
        )}
      >
        <StartupLogo startup={startup} className="size-11 text-sm" rounded="rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{startup.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{startup.tagline}</span>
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

/* ───────────────────────── Alt yatırım paneli ───────────────────────── */

function InvestPad({
  target,
  open,
  scopeAll,
  onInvest,
}: {
  target: Startup | null;
  open: boolean;
  scopeAll: boolean;
  onInvest: InvestFn;
}) {
  const balance = useInvestorStore(selectBalance);
  const [custom, setCustom] = useState("");
  const customValue = Number(custom || 0);

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-3 pb-[max(env(safe-area-inset-bottom),12px)] lg:static lg:max-w-none lg:p-0">
      <div className="rounded-3xl border border-white/10 bg-card/95 p-3 shadow-2xl shadow-black backdrop-blur-xl lg:p-5 lg:shadow-xl">
        <p className="mb-3 hidden px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground lg:block">Yatırım yap</p>
        {balance <= 0 && (
          <p role="status" className="mb-3 rounded-2xl bg-emerald-500/10 px-3 py-2.5 text-center text-sm font-semibold text-emerald-300">
            Tüm bütçeni yatırdın! 🎉 Sonuçlar için gözler sahnede.
          </p>
        )}
        {target ? (
          <>
            <div className="mb-3 flex items-center gap-2 px-1 text-sm text-muted-foreground">
              <StartupLogo startup={target} className="size-6 text-[10px]" rounded="rounded-md" />
              <span className="truncate">
                Hedef: <b className="text-foreground">{target.name}</b>
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((amount) => (
                <AmountButton
                  key={amount}
                  disabled={amount > balance}
                  onPress={() => onInvest(target.id, amount, `q${amount}`)}
                  label={`${formatShort(amount)} $IC yatır`}
                >
                  +{formatShort(amount)}
                </AmountButton>
              ))}
              <AmountButton allIn disabled={balance <= 0} onPress={() => onInvest(target.id, "ALL_IN", "allin")} label="Tüm bakiyeni yatır">
                <Flame className="size-4" /> ALL IN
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
                Özel miktar
              </label>
              <input
                id="custom-amount"
                inputMode="numeric"
                enterKeyHint="send"
                autoComplete="off"
                value={custom ? formatIC(customValue) : ""}
                onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 12))}
                placeholder="Özel miktar"
                className="h-12 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-4 text-base tabular outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={!customValue || customValue > balance}
                className="h-12 cursor-pointer rounded-xl bg-primary px-5 font-bold text-primary-foreground transition enabled:hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Yatır
              </button>
            </form>
          </>
        ) : (
          <p className="flex items-center gap-3 p-2 text-sm text-muted-foreground">
            <Wallet className="size-5 shrink-0 opacity-60" />
            {!open
              ? "Yatırımlar şu an kapalı."
              : scopeAll
                ? "Yatırım yapmak için listeden bir girişim seç."
                : "Sahneye bir girişim çıktığında yatırım yapabilirsin."}
          </p>
        )}
      </div>
    </div>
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
      whileTap={{ scale: 0.88 }}
      disabled={disabled}
      onClick={onPress}
      aria-label={label}
      className={cn(
        "flex h-14 cursor-pointer touch-manipulation items-center justify-center gap-1 rounded-2xl text-sm font-extrabold tabular transition select-none disabled:cursor-not-allowed disabled:opacity-30",
        allIn
          ? "bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/30 enabled:hover:brightness-110"
          : "border border-primary/30 bg-primary/15 text-violet-100 enabled:hover:bg-primary/25",
      )}
    >
      {children}
    </motion.button>
  );
}
