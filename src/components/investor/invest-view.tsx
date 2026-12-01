"use client";

import { memo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronUp, Flame, Lock, Radio, Users, Wallet } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { StartupLogo } from "@/components/StartupLogo";
import { canInvestIn } from "@/hooks/use-invest";
import { QUICK_AMOUNTS } from "@/lib/constants";
import { formatIC, formatShort } from "@/lib/format";
import { isInvestable } from "@/lib/stage-modes";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import { selectBalance, selectStartupHolding, selectTotalInvested, useInvestorStore } from "@/stores/investor-store";
import type { Startup } from "@/types/database";
import { Floaters } from "./floaters";

type InvestFn = (startupId: string, amount: number | "ALL_IN", buttonKey: string) => boolean;

/**
 * Yatırım görünümü: sahnedeki girişimin vitrin kartı + liste + yatırım paneli.
 * Mobilde panel ekranın altına (başparmak bölgesi) sabitlenir; lg+ ekranda sağ sütunda
 * yapışkan durur ve altında `sidebar` (portföy) gösterilir.
 */
export function InvestView({
  onInvest,
  onOpenPortfolio,
  sidebar,
}: {
  onInvest: InvestFn;
  onOpenPortfolio: () => void;
  sidebar?: React.ReactNode;
}) {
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
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-8 lg:px-6 lg:pt-4">
      <div className="space-y-6 px-3 pt-2 pb-80 lg:px-0 lg:pt-0 lg:pb-12">
        {active ? (
          <HeroPitchCard startup={active} selected={target?.id === active.id} onSelect={setSelectedId} />
        ) : (
          <div className="glass rounded-3xl border-dashed p-7 text-center text-muted-foreground">
            <Radio className="mx-auto mb-2 size-7 text-violet-400/70" />
            <p className="font-display font-semibold text-zinc-200">Bir sonraki sunum hazırlanıyor…</p>
            <p className="mt-1 text-sm">Sunum başladığında yatırım yapabilirsiniz.</p>
          </div>
        )}

        {others.length > 0 && (
          <section aria-labelledby="others-title" className="space-y-2.5">
            <h2
              id="others-title"
              className="flex items-center gap-2 px-1 font-display text-xs font-bold uppercase tracking-[0.18em] text-zinc-400"
            >
              {config.investment_scope === "ALL_STARTUPS" ? (
                "Tüm girişimler"
              ) : (
                <>
                  <Lock className="size-3.5" /> Diğer girişimler · şu anda yatırıma kapalı
                </>
              )}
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

      <aside className="lg:sticky lg:top-[200px] lg:space-y-4 lg:pb-8" aria-label="Yatırım paneli">
        <ActionDock
          target={target}
          open={open}
          scopeAll={config.investment_scope === "ALL_STARTUPS"}
          onInvest={onInvest}
          onOpenPortfolio={onOpenPortfolio}
        />
        {sidebar && <div className="hidden lg:block">{sidebar}</div>}
      </aside>
    </div>
  );
}

/* ───────────────────────── Sahnedeki girişim — vitrin kartı ───────────────────────── */

const HeroPitchCard = memo(function HeroPitchCard({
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

/* ───────────────────────── Başparmak bölgesi yatırım paneli ───────────────────────── */

function ActionDock({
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
