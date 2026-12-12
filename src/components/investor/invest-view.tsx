"use client";

import { useState } from "react";
import { Lock, Radio } from "lucide-react";
import { canInvestIn } from "@/hooks/use-invest";
import { isInvestable } from "@/lib/stage-modes";
import { useEventStore } from "@/stores/event-store";
import { ActionDock } from "./action-dock";
import { HeroPitchCard, StartupRow } from "./startup-cards";

export type InvestFn = (startupId: string, amount: number | "ALL_IN", buttonKey: string) => boolean;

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
