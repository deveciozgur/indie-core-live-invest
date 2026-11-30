"use client";

import { useEffect, useState } from "react";
import { ArrowDownToLine, ChevronRight, Radio, SkipForward } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { StartupLogo } from "@/components/StartupLogo";
import { formatIC } from "@/lib/format";
import { runAction } from "@/lib/run-action";
import { STAGE_MODE_META, isInvestable } from "@/lib/stage-modes";
import { cn } from "@/lib/utils";
import {
  setActiveStartup,
  setInvestmentScope,
  setSoundEnabled,
  setStageMode,
} from "@/server/actions/admin-stage";
import { useEventStore } from "@/stores/event-store";
import type { EventConfig, StageMode } from "@/types/database";

/** İyimser güncelle → action → başarısızsa geri al. Realtime olayı nihai durumu getirir. */
async function optimistic(patch: Partial<EventConfig>, action: () => ReturnType<typeof setStageMode>) {
  const rollback = useEventStore.getState().patchConfigOptimistic(patch);
  const res = await runAction(action);
  if (res === undefined) rollback();
  else useEventStore.getState().setConfig(res);
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

export function StageDirector() {
  const config = useEventStore((s) => s.config);
  const startups = useEventStore((s) => s.startups);
  const [confirmReveal, setConfirmReveal] = useState(false);

  const changeMode = (mode: StageMode) => {
    if (!config || config.stage_mode === mode) return;
    if (mode === "LEADERBOARD_REVEAL") {
      setConfirmReveal(true);
      return;
    }
    void optimistic({ stage_mode: mode }, () => setStageMode(mode));
  };

  // Klavye kısayolları: 1–5 sahne modları (form alanlarında devre dışı)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const meta = STAGE_MODE_META.find((m) => m.hotkey === e.key);
      if (meta) changeMode(meta.mode);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!config) return null;

  const active = startups.find((s) => s.id === config.active_startup_id) ?? null;
  const activeIndex = active ? startups.indexOf(active) : -1;
  const next = startups[activeIndex + 1] ?? null;
  const investable = isInvestable(config.stage_mode);
  const currentStep = STAGE_MODE_META.findIndex((m) => m.mode === config.stage_mode);

  const putOnStage = (id: string | null) =>
    optimistic(
      id ? { active_startup_id: id, stage_mode: "PITCHING" } : { active_startup_id: null },
      () => setActiveStartup(id),
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Radio className="size-5 text-orange-400" /> Sahne Kontrolü
        </CardTitle>
        <CardAction>
        <Badge
          variant="outline"
          className={cn(
            "gap-1.5",
            investable ? "border-emerald-500/40 text-emerald-300" : "border-rose-500/40 text-rose-300",
          )}
        >
          <span className={cn("size-1.5 rounded-full", investable ? "animate-pulse bg-emerald-400" : "bg-rose-400")} />
          {investable ? "Yatırımlar açık" : "Yatırımlar kapalı"}
        </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Mod akışı */}
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Sahne modları">
          {STAGE_MODE_META.map((m, i) => {
            const isActive = m.mode === config.stage_mode;
            const done = i < currentStep;
            return (
              <li key={m.mode}>
                <button
                  type="button"
                  onClick={() => changeMode(m.mode)}
                  aria-pressed={isActive}
                  aria-keyshortcuts={m.hotkey}
                  className={cn(
                    "group relative flex h-full w-full flex-col gap-2 rounded-xl border p-3 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? m.mode === "LEADERBOARD_REVEAL"
                        ? "border-amber-400 bg-amber-400/15 text-amber-100"
                        : "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-white/[0.02] text-muted-foreground hover:border-white/25 hover:text-foreground",
                  )}
                >
                  <span className="flex items-center justify-between">
                    <m.icon className={cn("size-5", isActive && "text-primary", isActive && m.mode === "LEADERBOARD_REVEAL" && "text-amber-300")} />
                    <kbd className="rounded border border-border px-1.5 text-[10px] text-muted-foreground">{m.hotkey}</kbd>
                  </span>
                  <span className="text-sm font-semibold leading-tight">{m.label}</span>
                  <span className="text-xs leading-snug opacity-70">{m.description}</span>
                  {done && <span className="absolute right-2 bottom-2 size-1.5 rounded-full bg-primary/60" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ol>

        {/* Sahnedeki girişim */}
        <div className="rounded-xl border border-border bg-black/20 p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sahnedeki girişim</p>
          {active ? (
            <div className="flex flex-wrap items-center gap-4">
              <StartupLogo startup={active} className="size-14 text-lg" rounded="rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">{active.name}</p>
                <p className="text-sm text-muted-foreground tabular">{formatIC(active.total_raised)} $IC toplandı</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => putOnStage(null)}>
                  <ArrowDownToLine /> Sahneden indir
                </Button>
                {next && (
                  <Button size="sm" onClick={() => putOnStage(next.id)}>
                    <SkipForward /> Sıradaki: {next.name}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">Sahnede girişim yok.</p>
              {startups[0] && (
                <Button size="sm" onClick={() => putOnStage(startups[0]!.id)}>
                  <ChevronRight /> İlk sunumu başlat: {startups[0].name}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Ayarlar */}
        <div className="grid gap-3 sm:grid-cols-2">
          <SettingSwitch
            id="scope"
            label="Sadece sahnedeki girişime yatırım"
            hint={config.investment_scope === "ACTIVE_ONLY" ? "Diğer girişimler kilitli" : "Tüm girişimlere yatırım açık"}
            checked={config.investment_scope === "ACTIVE_ONLY"}
            onChange={(on) => {
              const scope = on ? "ACTIVE_ONLY" : "ALL_STARTUPS";
              void optimistic({ investment_scope: scope }, () => setInvestmentScope(scope));
            }}
          />
          <SettingSwitch
            id="sound"
            label="Sahne ses efektleri"
            hint="Yatırım geldikçe ka-ching, açıklamada fanfar"
            checked={config.sound_enabled}
            onChange={(on) => void optimistic({ sound_enabled: on }, () => setSoundEnabled(on))}
          />
        </div>
      </CardContent>

      <AlertDialog open={confirmReveal} onOpenChange={setConfirmReveal}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Büyük açıklama başlasın mı?</AlertDialogTitle>
            <AlertDialogDescription>
              Dev ekranda sıralama sonuncudan birinciye açıklanacak. Yatırımlar kapalı kalır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void optimistic({ stage_mode: "LEADERBOARD_REVEAL" }, () => setStageMode("LEADERBOARD_REVEAL"))}
            >
              Açıkla 🏆
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function SettingSwitch({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
      <div className="space-y-0.5">
        <Label htmlFor={id} className="text-sm">
          {label}
        </Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
