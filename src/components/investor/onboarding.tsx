"use client";

import { useState, useTransition } from "react";
import { motion } from "framer-motion";
import { Loader2, Rocket, VenetianMask } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage, type ActionResult } from "@/lib/action-result";
import { formatIC } from "@/lib/format";

const ANON_NAMES = ["Anonim Melek", "Gizemli Balina", "Sessiz Yatırımcı", "Gölge Melek", "Kayıp Unicorn", "Gece Kuşu"];

/**
 * Sıfır sürtünmeli katılım: tek alan (takma ad) veya tek dokunuş (Anonim Melek).
 * Alt kısma yaslanmış "bottom sheet" — başparmakla erişilebilir.
 */
export function Onboarding({
  budget,
  onJoin,
  persistent,
}: {
  budget: number | null;
  onJoin: (nickname: string) => Promise<ActionResult<unknown>>;
  /** false → gizli sekme vb.; sayfa yenilenince kimlik kaybolabilir */
  persistent: boolean;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (nickname: string) => {
    if (!nickname.trim() || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await onJoin(nickname);
      // Sunucu doğrulama mesajı (ör. "Bu takma ad dev ekranda gösterilemez") varsa onu göster
      if (!res.ok) setError(Object.values(res.fieldErrors ?? {})[0] ?? errorMessage(res.error));
    });
  };

  return (
    <main className="bg-grid relative flex min-h-dvh flex-col overflow-hidden lg:flex-row lg:items-center lg:justify-center lg:gap-20 lg:px-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[28rem] -translate-x-1/2 rounded-full bg-primary/30 blur-3xl" />

      {/* Üst (masaüstünde sol): marka ve vaat */}
      <section className="relative flex flex-1 flex-col items-center justify-center px-6 pt-[max(env(safe-area-inset-top),2rem)] text-center lg:max-w-xl lg:flex-none lg:items-start lg:px-0 lg:pt-0 lg:text-left">
        <motion.div
          initial={{ scale: 0.6, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 160, damping: 12 }}
          className="mb-6 grid size-20 place-items-center rounded-3xl bg-gradient-to-br from-violet-500 to-orange-400 text-4xl shadow-xl shadow-violet-600/40"
          aria-hidden
        >
          🪙
        </motion.div>
        <p lang="en" className="text-xs font-bold uppercase tracking-[0.3em] text-violet-300">
          Indie Core · Demo Day
        </p>
        <h1 className="mt-3 text-[2rem] font-extrabold leading-tight text-balance lg:text-6xl">
          Melek yatırımcı olmaya <span className="text-gradient">hazır mısın?</span>
        </h1>
        <p className="mt-3 max-w-xs text-muted-foreground text-pretty lg:mt-5 lg:max-w-md lg:text-lg">
          Cebinde <b className="text-emerald-400 tabular">{formatIC(budget ?? 1_000_000)} $IC</b> var. Sahnedeki girişimlere
          yatır, halkın şampiyonunu sen seç.
        </p>
      </section>

      {/* Alt sayfa (bottom sheet) */}
      <motion.section
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 140, damping: 20, delay: 0.1 }}
        className="relative rounded-t-[2rem] border-t border-white/10 bg-card/95 px-5 pt-6 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl lg:w-[420px] lg:shrink-0 lg:rounded-[2rem] lg:border lg:p-8 lg:shadow-2xl lg:shadow-black/60"
        aria-labelledby="join-title"
      >
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-white/15 lg:hidden" aria-hidden />
        <h2 id="join-title" className="sr-only">
          Etkinliğe katıl
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(name);
          }}
          className="space-y-3"
        >
          <label htmlFor="nickname" className="text-sm font-medium text-muted-foreground">
            Sahnede görünecek adın
          </label>
          <Input
            id="nickname"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={32}
            autoComplete="nickname"
            enterKeyHint="go"
            placeholder="örn. Ahmet Y."
            aria-invalid={!!error}
            aria-describedby={error ? "join-error" : undefined}
            className="h-14 rounded-2xl px-5 text-lg"
          />
          <Button type="submit" disabled={!name.trim() || pending} className="h-14 w-full rounded-2xl text-lg font-bold">
            {pending ? <Loader2 className="size-5 animate-spin" /> : <Rocket className="size-5" />} Salona gir
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => submit(ANON_NAMES[Math.floor(Math.random() * ANON_NAMES.length)]!)}
            className="h-12 w-full rounded-2xl"
          >
            <VenetianMask className="size-5" /> Hızlı giriş: Anonim Melek
          </Button>
          {error && (
            <p id="join-error" role="alert" className="text-center text-sm text-destructive">
              {error}
            </p>
          )}
          <p className="pt-1 text-center text-xs text-muted-foreground">
            Kayıt yok, şifre yok. Tamamen eğlence amaçlı sanal para. 🎮
          </p>
          {!persistent && (
            <p role="note" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-center text-xs text-amber-200">
              Gizli sekmedesin gibi görünüyor: sayfayı yenilersen veya kapatırsan bakiyen kaybolabilir.
            </p>
          )}
        </form>
      </motion.section>
    </main>
  );
}
