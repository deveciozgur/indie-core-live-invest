"use client";

import { useState, useTransition } from "react";
import { Coins, FileSpreadsheet, Loader2, LogOut, RotateCcw, TriangleAlert, UserPlus } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RESET_CONFIRMATION } from "@/lib/constants";
import { formatIC } from "@/lib/format";
import { runAction } from "@/lib/run-action";
import { revokeOtherAdminSessions } from "@/server/actions/admin-auth";
import { exportEventReport } from "@/server/actions/admin-report";
import { resetEventData, setInitialBudget, setJoinAlertThreshold, setRegistrationOpen } from "@/server/actions/admin-stage";
import { useEventStore } from "@/stores/event-store";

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

/** Tek tıkla Excel uyumlu (UTF-8 BOM, ";" ayırıcı) etkinlik raporu. */
function ReportCard() {
  const [pending, startTransition] = useTransition();

  const download = () =>
    startTransition(async () => {
      const res = await runAction(() => exportEventReport());
      if (!res) return;
      // BOM: Excel UTF-8'i (Türkçe karakterleri) ancak bununla doğru tanır
      const blob = new Blob(["﻿", res.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`Rapor indirildi · ${formatIC(res.investmentCount)} yatırım işlemi`);
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileSpreadsheet className="size-5 text-sky-400" /> Etkinlik raporu
        </CardTitle>
        <CardDescription>
          Community Choice sıralaması, girişim fonları ve tüm yatırım hareketleri tek bir Excel uyumlu CSV dosyasında.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={download} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} CSV olarak indir
        </Button>
      </CardContent>
    </Card>
  );
}

/** Diğer tüm admin oturumlarını kapatır (bu cihaz açık kalır). */
function SessionsCard() {
  const [pending, startTransition] = useTransition();
  const revoke = () => {
    if (!window.confirm("Bu cihaz dışındaki tüm admin oturumları kapatılacak. Devam edilsin mi?")) return;
    startTransition(async () => {
      await runAction(() => revokeOtherAdminSessions(), { success: "Diğer tüm admin oturumları kapatıldı" });
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LogOut className="size-5 text-amber-400" /> Admin oturumları
        </CardTitle>
        <CardDescription>
          Admin anahtarıyla giriş yapılmış bir cihaz kaybolduysa diğer tüm oturumları kapatın. Anahtar sızdıysa ayrıca
          Vercel&apos;de ADMIN_SECRET_KEY&apos;i değiştirip yeniden deploy edin.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={revoke} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <LogOut />} Diğer oturumları kapat
        </Button>
      </CardContent>
    </Card>
  );
}

function ResetCard() {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleteInvestors, setDeleteInvestors] = useState(false);
  const [pending, startTransition] = useTransition();

  const close = (o: boolean) => {
    if (pending) return;
    setOpen(o);
    if (!o) {
      setConfirmText("");
      setDeleteInvestors(false);
    }
  };

  const reset = () =>
    startTransition(async () => {
      const res = await runAction(() => resetEventData({ confirmation: confirmText, deleteInvestors }), {
        success: deleteInvestors ? "Tüm veriler ve yatırımcılar silindi" : "Yatırımlar silindi, bütçeler yenilendi",
      });
      if (res) {
        useEventStore.getState().setConfig(res);
        close(false);
      }
    });

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-destructive">
          <RotateCcw className="size-5" /> Etkinlik verilerini sıfırla
        </CardTitle>
        <CardDescription>
          Prova sonrası: tüm yatırımlar silinir, girişim fonları sıfırlanır, sahne QR moduna döner. Girişimler korunur.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          <TriangleAlert /> Sıfırla…
        </Button>
      </CardContent>

      <AlertDialog open={open} onOpenChange={close}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tüm etkinlik verileri sıfırlansın mı?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu işlem geri alınamaz. Onaylamak için aşağıya <b className="text-foreground">{RESET_CONFIRMATION}</b> yazın.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div>
                <Label htmlFor="delete-investors">Yatırımcıları da sil</Label>
                <p className="text-xs text-muted-foreground">
                  Kapalı: takma adlar kalır, bütçeler yenilenir. Açık: herkes yeniden katılır (etkinlik öncesi).
                </p>
              </div>
              <Switch id="delete-investors" checked={deleteInvestors} onCheckedChange={setDeleteInvestors} />
            </div>
            <Input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={RESET_CONFIRMATION}
              aria-label="Onay metni"
              autoComplete="off"
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Vazgeç</AlertDialogCancel>
            {/* AlertDialogAction pencereyi hemen kapatır; sonucu beklemek için normal buton */}
            <Button variant="destructive" disabled={confirmText !== RESET_CONFIRMATION || pending} onClick={reset}>
              {pending && <Loader2 className="animate-spin" />} Kalıcı olarak sıfırla
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
