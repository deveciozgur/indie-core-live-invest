"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StartupLogo } from "@/components/StartupLogo";
import { runAction } from "@/lib/run-action";
import { createStartup, updateStartup } from "@/server/actions/admin-startups";
import { useEventStore } from "@/stores/event-store";
import type { Startup } from "@/types/database";

interface FormState {
  name: string;
  tagline: string;
  description: string;
  founders: string;
  logo_url: string;
}

const EMPTY: FormState = { name: "", tagline: "", description: "", founders: "", logo_url: "" };

function fromStartup(s: Startup): FormState {
  return {
    name: s.name,
    tagline: s.tagline,
    description: s.description,
    founders: s.founders ?? "",
    logo_url: s.logo_url ?? "",
  };
}

/** `startup` verilirse düzenleme, verilmezse yeni kayıt. */
export function StartupFormDialog({
  open,
  onOpenChange,
  startup,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  startup: Startup | null;
}) {
  // Pencere her açılışta key ile yeniden kurulur → form durumu temiz başlar
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && <StartupForm key={startup?.id ?? "new"} startup={startup} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function StartupForm({ startup, onDone }: { startup: Startup | null; onDone: () => void }) {
  const [form, setForm] = useState<FormState>(startup ? fromStartup(startup) : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    startTransition(async () => {
      const saved = await runAction(
        () => (startup ? updateStartup(startup.id, form) : createStartup(form)),
        {
          success: startup ? "Girişim güncellendi" : "Girişim eklendi",
          onError: (r) => setErrors(r.fieldErrors ?? {}),
        },
      );
      if (saved) {
        // Realtime olayını beklemeden listeye yansıt
        useEventStore.getState().upsertStartup(saved);
        onDone();
      }
    });
  };

  const logoPreview = /^https?:\/\/\S+$/i.test(form.logo_url) ? form.logo_url : null;

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>{startup ? "Girişimi düzenle" : "Yeni girişim"}</DialogTitle>
        <DialogDescription>Sahne ekranında ve katılımcı ekranında görünecek bilgiler.</DialogDescription>
      </DialogHeader>

      <div className="my-5 space-y-4">
        <Field id="name" label="Girişim adı" required error={errors.name}>
          <Input id="name" value={form.name} onChange={set("name")} maxLength={80} autoFocus aria-invalid={!!errors.name} />
        </Field>
        <Field id="tagline" label="Kısa slogan" error={errors.tagline}>
          <Input id="tagline" value={form.tagline} onChange={set("tagline")} maxLength={140} aria-invalid={!!errors.tagline} />
        </Field>
        <Field id="description" label="Açıklama" hint="Sunum sırasında sahne ekranında görünür" error={errors.description}>
          <Textarea
            id="description"
            value={form.description}
            onChange={set("description")}
            maxLength={600}
            rows={3}
            aria-invalid={!!errors.description}
          />
        </Field>
        <Field id="founders" label="Kurucular" hint="Virgülle ayırın" error={errors.founders}>
          <Input id="founders" value={form.founders} onChange={set("founders")} maxLength={200} aria-invalid={!!errors.founders} />
        </Field>
        <Field id="logo_url" label="Logo adresi" hint="Boş bırakılırsa baş harfler kullanılır" error={errors.logo_url}>
          <div className="flex items-center gap-3">
            <Input
              id="logo_url"
              value={form.logo_url}
              onChange={set("logo_url")}
              placeholder="https://…"
              inputMode="url"
              aria-invalid={!!errors.logo_url}
            />
            <StartupLogo startup={{ name: form.name || "?", logo_url: logoPreview }} className="size-9 text-xs" rounded="rounded-lg" />
          </div>
        </Field>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Vazgeç
        </Button>
        <Button type="submit" disabled={pending || !form.name.trim()}>
          {pending && <Loader2 className="animate-spin" />} Kaydet
        </Button>
      </DialogFooter>
    </form>
  );
}

function Field({
  id,
  label,
  hint,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
