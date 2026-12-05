"use client";

import { useState, useTransition } from "react";
import { Loader2, Megaphone, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { runAction } from "@/lib/run-action";
import { setTickerMessage } from "@/server/actions/admin-stage";
import { useEventStore } from "@/stores/event-store";

const MAX = 200;
const PRESETS = [
  "Son 2 sunum! Kalan bütçelerinizi değerlendirmeyi unutmayın.",
  "QR kodu okutarak yatırıma katılın: invest.gamedev.ist",
  "Kısa bir ara veriyoruz, sunumlar birazdan devam edecek.",
  "Yatırımlar birazdan kapanıyor. Son kararlarınızı verin!",
];

/** Sahne ekranının altındaki duyuru bandını yönetir (Realtime ile anında yansır). */
export function TickerControl() {
  const live = useEventStore((s) => s.config?.ticker_message ?? null);
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();

  const send = (message: string) =>
    startTransition(async () => {
      const res = await runAction(() => setTickerMessage(message), {
        success: message.trim() ? "Duyuru sahnede yayında" : "Duyuru kaldırıldı",
      });
      if (res) {
        useEventStore.getState().setConfig(res);
        if (message.trim()) setText("");
      }
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="size-5 text-amber-400" /> Sahne duyurusu
        </CardTitle>
        <CardDescription className="hidden sm:block">
          Dev ekranın altında kayan duyuru bandı. Telefonları etkilemez.
        </CardDescription>
        {live && (
          <CardAction>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => send("")}>
              <X /> Kaldır
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <div
          className={
            live
              ? "rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-100"
              : "rounded-xl border border-dashed border-white/10 px-3 py-2.5 text-sm text-muted-foreground"
          }
          aria-live="polite"
        >
          {live ? (
            <>
              <span className="mr-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">Yayında</span>
              {live}
            </>
          ) : (
            "Şu anda sahnede duyuru yok."
          )}
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) send(text);
          }}
        >
          <Input
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX))}
            placeholder="Duyuru metni (en fazla 200 karakter)"
            aria-label="Duyuru metni"
            maxLength={MAX}
          />
          <Button type="submit" disabled={!text.trim() || pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Send />} <span className="hidden sm:inline">Yayınla</span>
          </Button>
        </form>
        <p className="text-right text-[11px] text-muted-foreground tabular">
          {text.length}/{MAX}
        </p>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setText(p)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-left text-xs text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.08]"
            >
              {p}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
