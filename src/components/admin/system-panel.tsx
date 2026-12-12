"use client";

import { useState, useTransition } from "react";
import { Coins, Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatIC } from "@/lib/format";
import { runAction } from "@/lib/run-action";
import { setInitialBudget, setJoinAlertThreshold, setRegistrationOpen } from "@/server/actions/admin-stage";
import { useEventStore } from "@/stores/event-store";
import { ReportCard, SessionsCard, ResetCard } from "./system-ops-cards";

export function SystemPanel() {
  return (
    <div className="grid gap-4 sm:gap-6 md:grid-cols-2 xl:grid-cols-3">
      <RegistrationCard />
      <BudgetCard />
      <ReportCard />
      <SessionsCard />
      <ResetCard />
    </div>
  );
}

/**
 * Yeni katılım anahtarı + "olağandışı katılım" alarm eşiği. İkisi de event_config'te
 * saklanır (tüm admin cihazları aynı değeri görür; migration 006).
 * SystemPanel yalnızca config yüklendikten sonra çizilir; `?.` yalnızca store tipinin
 * null olabilmesi içindir.
 */
function RegistrationCard() {
  const open = useEventStore((s) => s.config?.registration_open === true);
  const threshold = useEventStore((s) => s.config?.join_alert_per_min ?? 0);
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();
  const parsed = Number(value.replace(/\D/g, ""));

  const toggle = async (on: boolean) => {
    const rollback = useEventStore.getState().patchConfigOptimistic({ registration_open: on });
    const res = await runAction(() => setRegistrationOpen(on), {
      success: on ? "Yeni katılım açıldı" : "Yeni katılım kapatıldı",
    });
    if (res === undefined) rollback();
    else useEventStore.getState().setConfig(res);
  };

  const saveThreshold = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed) return;
    startTransition(async () => {
      const res = await runAction(() => setJoinAlertThreshold(parsed), { success: "Alarm eşiği güncellendi" });
      if (res) {
        useEventStore.getState().setConfig(res);
        setValue("");
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="size-5 text-violet-400" /> Katılım
        </CardTitle>
        <CardDescription>Oylama kilitlendiğinde katılım otomatik kapanır. Zaten katılmış yatırımcılar etkilenmez.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
          <div>
            <Label htmlFor="registration-open">Yeni katılım</Label>
            <p className={open ? "text-xs text-emerald-300" : "text-xs text-rose-300"}>{open ? "Açık" : "Kapalı"}</p>
          </div>
          <Switch id="registration-open" checked={open} onCheckedChange={(on) => void toggle(on)} />
        </div>

        <form onSubmit={saveThreshold} className="space-y-1.5">
          <Label htmlFor="join-alert">Katılım alarm eşiği (/dk)</Label>
          <div className="flex gap-2">
            <Input
              id="join-alert"
              inputMode="numeric"
              placeholder={String(threshold)}
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 5))}
              className="tabular"
            />
            <Button type="submit" disabled={!parsed || pending}>
              {pending && <Loader2 className="animate-spin" />} Kaydet
            </Button>
          </div>
          <p className="text-xs text-muted-foreground tabular">
            Şu an: dakikada {threshold} yeni katılım ve üzeri telemetride uyarı verir.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

function BudgetCard() {
  const budget = useEventStore((s) => s.config?.initial_budget ?? null);
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();
  const parsed = Number(value.replace(/\D/g, ""));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed) return;
    startTransition(async () => {
      const res = await runAction(() => setInitialBudget(parsed), { success: "Başlangıç bütçesi güncellendi" });
      if (res) {
        useEventStore.getState().setConfig(res);
        setValue("");
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Coins className="size-5 text-emerald-400" /> Başlangıç bütçesi
        </CardTitle>
        <CardDescription>
          Şu an <b className="text-foreground tabular">{budget === null ? "—" : formatIC(budget)} $IC</b>. Değişiklik yeni katılanlara
          uygulanır; mevcut yatırımcılara sıfırlama ile yansır.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="flex gap-2">
          <Label htmlFor="budget" className="sr-only">
            Yeni başlangıç bütçesi
          </Label>
          <Input
            id="budget"
            inputMode="numeric"
            placeholder="1.000.000"
            value={value ? formatIC(parsed) : ""}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 13))}
            className="tabular"
          />
          <Button type="submit" disabled={!parsed || pending}>
            {pending && <Loader2 className="animate-spin" />} Kaydet
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
