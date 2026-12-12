"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatIC } from "@/lib/format";
import { runAction } from "@/lib/run-action";
import { renameInvestor, setInvestorBanned } from "@/server/actions/admin-investors";
import type { InvestorAdminRow } from "@/types/database";

export function RenameDialog({
  investor,
  onClose,
  onDone,
}: {
  investor: InvestorAdminRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  return (
    <Dialog open={!!investor} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {investor && <RenameForm key={investor.id} investor={investor} onClose={onClose} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({ investor, onClose, onDone }: { investor: InvestorAdminRow; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(investor.nickname);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const ok = await runAction(() => renameInvestor(investor.id, name), {
        success: "Ad güncellendi; sahne ekranı da güncellendi",
        onError: (r) => setError(Object.values(r.fieldErrors ?? {})[0] ?? null),
      });
      if (ok !== undefined) onDone();
    });
  };

  return (
    <form onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Takma adı değiştir</DialogTitle>
        <DialogDescription>
          Yeni ad sahne ekranındaki akışta ve ödüllerde de görünür. Aynı içerik kuralları uygulanır.
        </DialogDescription>
      </DialogHeader>
      <div className="my-5 space-y-1.5">
        <Label htmlFor="new-nickname">Yeni takma ad</Label>
        <Input
          id="new-nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={32}
          autoFocus
          aria-invalid={!!error}
          aria-describedby={error ? "rename-error" : undefined}
        />
        {error && (
          <p id="rename-error" role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Vazgeç
        </Button>
        <Button type="submit" disabled={pending || !name.trim() || name.trim() === investor.nickname}>
          {pending && <Loader2 className="animate-spin" />} Kaydet
        </Button>
      </DialogFooter>
    </form>
  );
}

export function BanDialog({
  investor,
  onClose,
  onDone,
}: {
  investor: InvestorAdminRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  // Hileli oyu kolay geri almak için varsayılan: işaretli (admin kaldırabilir)
  const [voidInvestments, setVoidInvestments] = useState(true);
  const [pending, startTransition] = useTransition();
  const unban = !!investor?.is_banned;
  // Yatırımı olmayan yatırımcıda iptal edilecek bir şey yok
  const willVoid = !unban && voidInvestments && !!investor && investor.total_invested > 0;

  const close = (o: boolean) => {
    if (o || pending) return;
    setVoidInvestments(true);
    onClose();
  };

  const confirm = () =>
    startTransition(async () => {
      if (!investor) return;
      const res = await runAction(() => setInvestorBanned(investor.id, !unban, willVoid));
      if (res === undefined) return;
      toast.success(
        unban
          ? `${investor.nickname} engeli kaldırıldı`
          : res.voidedCount > 0
            ? `${investor.nickname} engellendi · ${res.voidedCount} yatırım (${formatIC(res.voidedAmount)} $IC) geri alındı`
            : `${investor.nickname} engellendi`,
      );
      setVoidInvestments(true);
      onDone();
    });

  return (
    <AlertDialog open={!!investor} onOpenChange={close}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {unban ? `"${investor?.nickname}" engeli kaldırılsın mı?` : `"${investor?.nickname}" engellensin mi?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {unban
              ? "Yeniden yatırım yapabilir ve adı ekranda görünür. Daha önce geri alınan yatırımlar geri gelmez."
              : "Yeni yatırım yapamaz. Adı sahne ekranında, lobide ve ödüllerde \"Gizli Melek\" olarak görünür."}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {!unban && investor && investor.total_invested > 0 && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div>
              <Label htmlFor="void-investments">Yatırımlarını da iptal et</Label>
              <p className="text-xs text-muted-foreground">
                {formatIC(investor.total_invested)} $IC girişim toplamlarından düşülür (ör. çoklu hesapla hile).
              </p>
            </div>
            <Switch id="void-investments" checked={voidInvestments} onCheckedChange={setVoidInvestments} />
          </div>
        )}

        {willVoid && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs font-semibold text-destructive">
            Bu yatırımcının tüm yatırımları kalıcı olarak iptal edilecek. Bu işlem geri alınamaz; engeli kaldırmak
            yatırımları geri getirmez.
          </p>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Vazgeç</AlertDialogCancel>
          <Button variant={unban ? "default" : "destructive"} disabled={pending} onClick={confirm}>
            {pending && <Loader2 className="animate-spin" />}
            {unban ? "Engeli kaldır" : willVoid ? "Engelle ve iptal et" : "Engelle"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
