"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Ban, Loader2, Pencil, Search, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatIC, formatShort } from "@/lib/format";
import { reloadIfStaleDeploy } from "@/lib/deploy-skew";
import { cn } from "@/lib/utils";
import { listInvestors } from "@/server/actions/admin-investors";
import type { InvestorAdminRow } from "@/types/database";
import { RenameDialog, BanDialog } from "./investor-dialogs";

const REFRESH_MS = 5000;
const SEARCH_DEBOUNCE_MS = 300;

function timeAgo(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s} sn önce`;
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  return `${Math.floor(s / 3600)} sa önce`;
}

/**
 * Yatırımcı moderasyonu: dev ekranda görünen isimleri değiştirme ve engelleme.
 * Liste 5 sn'de bir tazelenir (pencere açıkken durur).
 */
export function InvestorModeration() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState<"all" | "banned">("all");
  const [rows, setRows] = useState<InvestorAdminRow[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [pageSize, setPageSize] = useState(1); // kaç sayfa yüklü (50'şer)
  const [loading, setLoading] = useState(true);
  const [renaming, setRenaming] = useState<InvestorAdminRow | null>(null);
  const [banning, setBanning] = useState<InvestorAdminRow | null>(null);
  const dialogOpen = !!renaming || !!banning;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  // Yarışan isteklerde yalnızca en sonuncunun sonucu uygulanır
  const reqId = useRef(0);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    let pages: Awaited<ReturnType<typeof listInvestors>>[];
    try {
      pages = await Promise.all(
        Array.from({ length: pageSize }, (_, p) => listInvestors({ query: debounced, filter, offset: p * 50 })),
      );
    } catch (e) {
      // Ağ kopması / yeni deploy: sayfa yenilenir ya da bir sonraki yoklamada tekrar denenir
      if (!reloadIfStaleDeploy(e) && id === reqId.current) setLoading(false);
      return;
    }
    if (id !== reqId.current) return;
    setLoading(false);
    const first = pages[0];
    if (!first?.ok) return;
    setRows(pages.flatMap((p) => (p.ok ? p.data.rows : [])));
    setTotal(first.data.total);
    const last = pages.at(-1);
    setHasMore(!!last && last.ok && last.data.hasMore);
  }, [debounced, filter, pageSize]);

  useEffect(() => {
    queueMicrotask(() => void load());
    if (dialogOpen) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [load, dialogOpen]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="size-5 text-emerald-400" /> Yatırımcılar
          <Badge variant="secondary">{formatIC(total)}</Badge>
        </CardTitle>
        <CardDescription className="hidden sm:block">Sahnede görünen adları düzenleyin, uygunsuz katılımcıları engelleyin.</CardDescription>
        <CardAction className="flex gap-1 rounded-lg bg-white/5 p-1">
          {(["all", "banned"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f);
                setPageSize(1);
              }}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-semibold transition",
                filter === f ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f === "all" ? "Tümü" : "Engelliler"}
            </button>
          ))}
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPageSize(1);
            }}
            placeholder="Takma ada göre ara…"
            aria-label="Yatırımcı ara"
            className="pl-9"
            maxLength={32}
          />
        </div>

        {loading ? (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Yükleniyor…
          </p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {debounced || filter === "banned" ? "Eşleşen yatırımcı yok." : "Henüz katılan yok."}
          </p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto rounded-xl border border-border sm:max-h-[480px]" aria-label="Yatırımcı listesi">
            {rows.map((r) => (
              <li key={r.id} className={cn("flex items-center gap-2 px-3 py-2.5 sm:gap-3", r.is_banned && "bg-destructive/5")}>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-semibold">
                    <span className={cn("truncate", r.is_banned && "text-muted-foreground line-through")}>{r.nickname}</span>
                    {r.is_banned && (
                      <Badge variant="destructive" className="shrink-0">
                        Engelli
                      </Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground tabular">
                    {timeAgo(r.created_at)} · yatırdı {formatShort(r.total_invested)} · kalan {formatShort(r.remaining_budget)} $IC
                  </p>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="icon" variant="ghost" className="size-8" aria-label={`${r.nickname} adını değiştir`} onClick={() => setRenaming(r)}>
                      <Pencil />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Adı değiştir</TooltipContent>
                </Tooltip>
                <Button
                  size="sm"
                  variant={r.is_banned ? "outline" : "ghost"}
                  className={cn(!r.is_banned && "text-destructive hover:bg-destructive/15 hover:text-destructive")}
                  onClick={() => setBanning(r)}
                >
                  {r.is_banned ? (
                    <>
                      <ShieldCheck /> <span className="hidden sm:inline">Engeli kaldır</span>
                      <span className="sm:hidden">Kaldır</span>
                    </>
                  ) : (
                    <>
                      <Ban /> Engelle
                    </>
                  )}
                </Button>
              </li>
            ))}
          </ul>
        )}

        {hasMore && (
          <Button variant="outline" size="sm" className="w-full" onClick={() => setPageSize((n) => n + 1)}>
            Daha fazla yükle
          </Button>
        )}
      </CardContent>

      <RenameDialog
        investor={renaming}
        onClose={() => setRenaming(null)}
        onDone={() => {
          setRenaming(null);
          void load();
        }}
      />
      <BanDialog
        investor={banning}
        onClose={() => setBanning(null)}
        onDone={() => {
          setBanning(null);
          void load();
        }}
      />
    </Card>
  );
}

