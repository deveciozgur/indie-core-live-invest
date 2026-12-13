"use client";

import { useEffect, useState } from "react";
import { Radio } from "lucide-react";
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
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { ActiveStartupCard, MobileModeBar, ModeFlow, SettingSwitch } from "./stage-mode-controls";

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** İyimser güncelle → action → başarısızsa geri al. Realtime olayı nihai durumu getirir. */
async function optimistic(patch: Partial<EventConfig>, action: () => ReturnType<typeof setStageMode>) {
  const rollback = useEventStore.getState().patchConfigOptimistic(patch);
  const res = await runAction(action);
  if (res === undefined) rollback();
  else useEventStore.getState().setConfig(res);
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
        {!config.registration_open && (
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
        <ModeFlow current={config.stage_mode} onChange={changeMode} />

        <ActiveStartupCard startups={startups} active={active} next={next} onPutOnStage={(id) => void putOnStage(id)} />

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

      <MobileModeBar current={config.stage_mode} onChange={changeMode} />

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
