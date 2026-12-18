"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Ban, Loader2, Pencil, Search, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatIC, formatShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { InvestorList } from "@/server/investor-list";
import type { InvestorAdminRow } from "@/types/database";
import { RenameDialog, BanDialog } from "./investor-dialogs";

const REFRESH_MS = 5000;
const PAGE_SIZE = 50;
const REQUEST_TIMEOUT_MS = 15_000;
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
  const [pageSize, setPageSize] = useState(1); // kaç sayfa yüklü
  const [loading, setLoading] = useState(true);
  const [renaming, setRenaming] = useState<InvestorAdminRow | null>(null);
  const [banning, setBanning] = useState<InvestorAdminRow | null>(null);
  const dialogOpen = !!renaming || !!banning;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  // Tek istek yolda: yenisi başlayınca eskisi iptal edilir (yavaş ağda istek birikmez)
  const inFlight = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    inFlight.current?.abort();
    const ctrl = new AbortController();
    inFlight.current = ctrl;
    const timeout = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS); // asılı kalan istek yoklamayı durdurmasın
    try {
      const params = new URLSearchParams({ query: debounced, filter, limit: String(pageSize * PAGE_SIZE) });
      const res = await fetch(`/api/admin/investors?${params}`, { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) return;
      const list = (await res.json()) as InvestorList;
      if (ctrl.signal.aborted) return;
      setRows(list.rows);
      setTotal(list.total);
      setHasMore(list.hasMore);
    } catch {
      /* iptal edildi ya da ağ koptu — sonraki turda yeniden denenir */
    } finally {
      clearTimeout(timeout);
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [debounced, filter, pageSize]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Sonraki tur, önceki yanıt geldikten SONRA sayılır
    const tick = async () => {
      if (document.visibilityState === "visible") await load();
      if (alive && !dialogOpen) timer = setTimeout(() => void tick(), REFRESH_MS);
    };
    queueMicrotask(() => void tick());
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [load, dialogOpen]);

  useEffect(() => () => inFlight.current?.abort(), []);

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
              <InvestorRow key={r.id} r={r} ago={timeAgo(r.created_at)} onRename={setRenaming} onBan={setBanning} />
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

interface InvestorRowProps {
  r: InvestorAdminRow;
  ago: string;
  onRename: (r: InvestorAdminRow) => void;
  onBan: (r: InvestorAdminRow) => void;
}

/** Yoklama her turda yeni nesneler getirir; yalnızca görünen değeri değişen satır yeniden çizilir. */
const InvestorRow = memo(
  function InvestorRow({ r, ago, onRename, onBan }: InvestorRowProps) {
    return (
      <li className={cn("flex items-center gap-2 px-3 py-2.5 sm:gap-3", r.is_banned && "bg-destructive/5")}>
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
            {ago} · yatırdı {formatShort(r.total_invested)} · kalan {formatShort(r.remaining_budget)} $IC
          </p>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="icon" variant="ghost" className="size-8" aria-label={`${r.nickname} adını değiştir`} onClick={() => onRename(r)}>
              <Pencil />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Adı değiştir</TooltipContent>
        </Tooltip>
        <Button
          size="sm"
          variant={r.is_banned ? "outline" : "ghost"}
          className={cn(!r.is_banned && "text-destructive hover:bg-destructive/15 hover:text-destructive")}
          onClick={() => onBan(r)}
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
    );
  },
  (a, b) =>
    a.ago === b.ago &&
    a.r.id === b.r.id &&
    a.r.nickname === b.r.nickname &&
    a.r.is_banned === b.r.is_banned &&
    a.r.total_invested === b.r.total_invested &&
    a.r.remaining_budget === b.r.remaining_budget,
);
