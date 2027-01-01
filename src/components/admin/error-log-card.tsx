"use client";

import { useEffect, useState, useTransition } from "react";
import { Bug, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { runAction } from "@/lib/run-action";
import { clearErrorLog } from "@/server/actions/admin-errors";

interface ErrorRow {
  id: string;
  source: "client" | "server";
  route: string;
  message: string;
  stack: string;
  build: string;
  count: number;
  first_seen: string;
  last_seen: string;
}

type State = { status: "loading" } | { status: "error" } | { status: "ready"; rows: ErrorRow[] };

const TIME = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Son hatalar (migration 010). Tarayıcı ve sunucu hataları kişisel veri, anahtar ve tutar
 * içermeyecek şekilde temizlenip kaydedilir; aynı hata tek satırda sayılır.
 * Kendiliğinden yoklamaz: açılışta ve "Yenile" ile okunur (yönetmen düğmelerini meşgul etmesin).
 */
export function ErrorLogCard() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [pending, startTransition] = useTransition();

  // Yeniden okuma: anahtar değişince effect yeniden çalışır (Yenile / Temizle sonrası)
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const res = await fetch("/api/admin/errors", { cache: "no-store", signal: controller.signal });
        if (!res.ok) return setState({ status: "error" });
        const body = (await res.json()) as { rows: ErrorRow[] };
        setState({ status: "ready", rows: body.rows });
      } catch {
        if (!controller.signal.aborted) setState({ status: "error" });
      }
    };
    void load();
    return () => controller.abort();
  }, [reloadKey]);

  const refresh = () => setReloadKey((k) => k + 1);
  const clear = () => {
    if (!window.confirm("Hata kaydındaki tüm satırlar silinecek. Devam edilsin mi?")) return;
    startTransition(async () => {
      const removed = await runAction(() => clearErrorLog(), { success: "Hata kaydı temizlendi" });
      if (removed !== null) refresh();
    });
  };

  const rows = state.status === "ready" ? state.rows : [];

  return (
    <Card className="md:col-span-2 xl:col-span-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bug className="size-5 text-rose-400" /> Son hatalar
          {state.status === "ready" && <span className="text-sm font-normal text-muted-foreground">({rows.length})</span>}
        </CardTitle>
        <CardDescription>
          Telefon, sahne, admin ve sunucuda oluşan beklenmeyen hatalar. Kişisel veri, anahtar ve tutar kaydedilmez; aynı hata tek
          satırda sayılır, en çok 200 farklı hata tutulur.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={refresh} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Yenile
          </Button>
          <Button variant="outline" size="sm" onClick={clear} disabled={pending || rows.length === 0}>
            <Trash2 /> Temizle
          </Button>
        </div>

        {state.status === "loading" && <p className="text-sm text-muted-foreground">Yükleniyor…</p>}
        {state.status === "error" && (
          <p className="text-sm text-amber-300">Hata kaydı okunamadı. Veritabanında 010 numaralı migration uygulanmamış olabilir.</p>
        )}
        {state.status === "ready" && rows.length === 0 && <p className="text-sm text-muted-foreground">Kayıtlı hata yok.</p>}

        {rows.length > 0 && (
          <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {rows.map((row) => (
              <li key={row.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className={row.source === "server" ? "font-semibold text-amber-300" : "font-semibold text-sky-300"}>
                    {row.source === "server" ? "Sunucu" : "Tarayıcı"}
                  </span>
                  <span className="font-mono">{row.route || "—"}</span>
                  <span className="tabular">{row.count} kez</span>
                  <span className="tabular">son: {TIME.format(new Date(row.last_seen))}</span>
                  {row.build && <span className="font-mono">sürüm {row.build}</span>}
                </div>
                <p className="mt-1 break-words font-medium">{row.message}</p>
                {row.stack && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-muted-foreground">Ayrıntı</summary>
                    <pre className="mt-1 whitespace-pre-wrap break-words text-xs text-zinc-400">{row.stack.replaceAll(" ⏎ ", "\n")}</pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
