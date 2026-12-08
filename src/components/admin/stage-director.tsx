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

/** Renk kodu: her mod stres altında bir bakışta ayırt edilsin. */
const MODE_TONE: Record<StageMode, { active: string; icon: string; bar: string }> = {
  LOBBY_QR: { active: "border-violet-400 bg-violet-500/20 text-violet-50 neon-brand", icon: "text-violet-300", bar: "bg-violet-400" },
  PITCHING: { active: "border-orange-400 bg-orange-500/20 text-orange-50 neon-live", icon: "text-orange-300", bar: "bg-orange-400" },
  VOTING_LOCKED: { active: "border-rose-400 bg-rose-500/20 text-rose-50 shadow-[0_0_28px_-6px_rgba(244,63,94,0.6)]", icon: "text-rose-300", bar: "bg-rose-400" },
  LEADERBOARD_SUSPENSE: { active: "border-sky-400 bg-sky-500/20 text-sky-50 shadow-[0_0_28px_-6px_rgba(56,189,248,0.6)]", icon: "text-sky-300", bar: "bg-sky-400" },
  LEADERBOARD_REVEAL: { active: "border-amber-400 bg-amber-500/20 text-amber-50 neon-gold", icon: "text-amber-300", bar: "bg-amber-400" },
};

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
        <CardAction className="flex flex-wrap justify-end gap-1.5">
        {config.registration_open === false && (
          <Badge variant="outline" className="border-amber-500/40 text-amber-300">
            Katılım kapalı
          </Badge>
        )}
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
        <ol
          className="grid grid-cols-2 gap-2 sm:grid-cols-5 max-sm:[&>li:last-child]:col-span-2"
          aria-label="Sahne modları"
        >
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
                    "group relative flex h-full w-full flex-col gap-1.5 overflow-hidden rounded-xl border p-2.5 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-2 sm:p-3",
                    isActive
                      ? MODE_TONE[m.mode].active
                      : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:bg-white/[0.06] hover:text-foreground",
                  )}
                >
                  {/* Sol renk şeridi: aktif olmayan modda da rengi ipucu olarak gösterir */}
                  <span className={cn("absolute inset-y-0 left-0 w-1", MODE_TONE[m.mode].bar, !isActive && "opacity-40")} aria-hidden />
                  <span className="flex items-center justify-between">
                    <m.icon className={cn("size-5", MODE_TONE[m.mode].icon)} />
                    {/* Kısayol yalnızca klavyeli ekranlarda anlamlı */}
                    <kbd className="hidden rounded border border-border px-1.5 text-[10px] text-muted-foreground sm:inline">{m.hotkey}</kbd>
                  </span>
                  <span className="font-display text-sm font-bold leading-tight sm:text-[15px]">{m.label}</span>
                  <span className="hidden text-xs leading-snug opacity-70 sm:block">{m.description}</span>
                  {done && <span className="absolute right-2 bottom-2 size-1.5 rounded-full bg-primary/60" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ol>

        {/* Sahnedeki girişim */}
        <div className={cn("rounded-xl border p-4", active ? "neon-live border-transparent bg-orange-500/[0.06]" : "border-border bg-black/20")}>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sahnedeki girişim</p>
          {active ? (
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <StartupLogo startup={active} className="size-12 text-base sm:size-14 sm:text-lg" rounded="rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-bold">{active.name}</p>
                <p className="text-sm text-muted-foreground tabular">{formatIC(active.total_raised)} $IC toplandı</p>
              </div>
              {/* Telefonda butonlar alt satırda tam genişlikte */}
              <div className="flex w-full gap-2 sm:w-auto">
                <Button variant="outline" size="sm" className="flex-1 sm:flex-none" onClick={() => putOnStage(null)}>
                  <ArrowDownToLine /> Sahneden indir
                </Button>
                {next && (
                  <Button size="sm" className="min-w-0 flex-1 sm:flex-none" onClick={() => putOnStage(next.id)}>
                    <SkipForward /> <span className="truncate">Sıradaki: {next.name}</span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">Sahnede girişim yok.</p>
              {startups[0] && (
                <Button size="sm" className="max-w-full" onClick={() => putOnStage(startups[0]!.id)}>
                  <ChevronRight /> <span className="truncate">İlk sunumu başlat: {startups[0].name}</span>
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
            hint="Yeni yatırımlarda ve sonuç açıklamasında ses efekti"
            checked={config.sound_enabled}
            onChange={(on) => void optimistic({ sound_enabled: on }, () => setSoundEnabled(on))}
          />
        </div>
      </CardContent>

      {/*
        Telefonda alta sabit mod çubuğu: moderasyon/listeler arasında kaydırırken de sahne
        modu tek dokunuşla değişir. sm+ ekranlarda yukarıdaki kartlar yeterli.
      */}
      <nav
        aria-label="Sahne modu (hızlı geçiş)"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 px-1.5 pt-1.5 pb-[max(env(safe-area-inset-bottom),6px)] backdrop-blur-xl sm:hidden"
      >
        <ol className="grid grid-cols-5 gap-1">
          {STAGE_MODE_META.map((m) => {
            const isActive = m.mode === config.stage_mode;
            return (
              <li key={m.mode}>
                <button
                  type="button"
                  onClick={() => changeMode(m.mode)}
                  aria-pressed={isActive}
                  aria-label={m.label}
                  className={cn(
                    "flex h-14 w-full flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[10px] font-semibold leading-tight transition",
                    isActive ? MODE_TONE[m.mode].active : "text-muted-foreground active:bg-white/10",
                  )}
                >
                  <m.icon className={cn("size-5", isActive ? MODE_TONE[m.mode].icon : "opacity-80")} />
                  <span className="line-clamp-1 text-center">{m.short}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <AlertDialog open={confirmReveal} onOpenChange={setConfirmReveal}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sonuçlar açıklansın mı?</AlertDialogTitle>
            <AlertDialogDescription>
              Sahne ekranında sıralama sonuncudan birinciye doğru açıklanacak. Yatırımlar kapalı kalır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void optimistic({ stage_mode: "LEADERBOARD_REVEAL" }, () => setStageMode("LEADERBOARD_REVEAL"))}
            >
              Sonuçları Açıkla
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
