"use client";

import { useState, useTransition } from "react";
import { Coins, Loader2, RotateCcw, TriangleAlert } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RESET_CONFIRMATION } from "@/lib/constants";
import { formatIC } from "@/lib/format";
import { runAction } from "@/lib/run-action";
import { resetEventData, setInitialBudget } from "@/server/actions/admin-stage";
import { useEventStore } from "@/stores/event-store";

export function SystemPanel() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <BudgetCard />
      <ResetCard />
    </div>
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
