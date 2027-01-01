"use client";

import { Activity, Coins, ExternalLink, LogOut, Monitor, Smartphone, Users, Wifi, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useEventSync } from "@/hooks/use-event-sync";
import { toast } from "sonner";
import { useVersionCheck } from "@/hooks/use-version-check";
import { useEventStats } from "@/hooks/use-event-stats";
import { formatIC, formatShort } from "@/lib/format";
import { stageModeMeta } from "@/lib/stage-modes";
import { cn } from "@/lib/utils";
import { logoutAdmin } from "@/server/actions/admin-auth";
import { useEventStore } from "@/stores/event-store";
import { StageDirector } from "./stage-director";
import { InvestorModeration } from "./investor-moderation";
import { StartupList } from "./startup-list";
import { SystemPanel } from "./system-panel";
import { TelemetryStrip } from "./telemetry-strip";
import { TickerControl } from "./ticker-control";

const neverReload = () => false;
/** Admin kendiliğinden yenilenmez (yönetmen bir işlemin ortasında olabilir); kalıcı bir uyarı gösterir. */
const notifyNewVersion = () =>
  toast("Yeni sürüm yayında", {
    id: "new-version",
    description: "Bu sekme eski sürümü kullanıyor. Uygun bir anda sayfayı yenileyin.",
    duration: Infinity,
    action: { label: "Yenile", onClick: () => window.location.reload() },
  });

export function AdminConsole() {
  useEventSync({ mode: "display", startupsPollMs: 1500 });
  useVersionCheck({ screenAllows: neverReload, autoReload: false, onStale: notifyNewVersion });
  const stats = useEventStats(2500);
  const config = useEventStore((s) => s.config);
  const status = useEventStore((s) => s.status);
  const error = useEventStore((s) => s.error);
  const totalRaised = useEventStore((s) => s.startups.reduce((sum, x) => sum + x.total_raised, 0));

  const ModeIcon = config ? stageModeMeta(config.stage_mode).icon : Monitor;

  const logout = async () => {
    await logoutAdmin();
    window.location.reload();
  };

  return (
    // Telefonda alttaki sabit mod çubuğu (StageDirector) içeriği örtmesin diye ekstra alt boşluk
    <main className="mx-auto max-w-6xl space-y-4 p-3 pb-32 sm:space-y-6 sm:p-4 sm:pb-16 md:p-8">
      <header className="flex items-start justify-between gap-3 sm:flex-wrap sm:items-center sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
            <span className="text-gradient">Live Director</span>
            <span className="hidden text-muted-foreground sm:inline"> · Indie Core Demo Day</span>
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
            {status === "live" ? (
              <>
                <Wifi className="size-4 text-emerald-400" /> Canlı bağlantı
              </>
            ) : status === "connecting" ? (
              <>
                <Wifi className="size-4 animate-pulse" /> Bağlanıyor…
              </>
            ) : (
              <>
                <WifiOff className="size-4 text-destructive" /> Bağlantı koptu — yeniden deneniyor
              </>
            )}
          </p>
        </div>
        <nav className="flex shrink-0 gap-1.5 sm:flex-wrap sm:gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href="/stage" target="_blank" rel="noopener" aria-label="Sahne ekranını yeni sekmede aç">
              <Monitor /> <span className="hidden sm:inline">Sahne ekranı</span> <ExternalLink className="hidden opacity-60 sm:block" />
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href="/" target="_blank" rel="noopener" aria-label="İzleyici ekranını yeni sekmede aç">
              <Smartphone /> <span className="hidden sm:inline">İzleyici ekranı</span>{" "}
              <ExternalLink className="hidden opacity-60 sm:block" />
            </a>
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void logout()} aria-label="Çıkış yap">
            <LogOut /> <span className="hidden sm:inline">Çıkış</span>
          </Button>
        </nav>
      </header>

      <TelemetryStrip />

      {error && (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          Veri hatası: {error}
        </div>
      )}

      {/* Telefonda: 3 küçük sayaç yan yana, sahne modu tam genişlikte; lg+: 4 sütun */}
      <section className="grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4" aria-label="Canlı istatistikler">
        <Stat icon={<Users />} label="Yatırımcı" value={stats ? formatIC(stats.investorCount) : "—"} />
        <Stat icon={<Activity />} label="İşlem" value={stats ? formatIC(stats.investmentCount) : "—"} />
        <Stat icon={<Coins />} label="Toplam fon" value={`${formatShort(totalRaised)} $IC`} />
        <Stat
          icon={<ModeIcon />}
          label="Sahne"
          value={config ? stageModeMeta(config.stage_mode).status : "—"}
          accent
          className="col-span-3 sm:col-span-1"
        />
      </section>

      {config ? (
        <>
          <StageDirector />
          <TickerControl />
          <StartupList />
          <InvestorModeration />
          <SystemPanel />
        </>
      ) : (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">Etkinlik durumu yükleniyor…</CardContent>
        </Card>
      )}

      {stats && stats.recentJoins.length > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          Son katılanlar:{" "}
          {stats.recentJoins.slice(0, 8).map((j, i) => (
            <Badge key={`${j.nickname}-${j.joined_at}`} variant="outline" className={cn("mx-0.5", i === 0 && "border-primary/50")}>
              {j.nickname}
            </Badge>
          ))}
        </p>
      )}
    </main>
  );
}

function Stat({
  icon,
  label,
  value,
  accent,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn("py-3 sm:py-4", accent && "border-violet-500/40 bg-violet-500/[0.08]", className)}>
      <CardContent className="flex items-center gap-3 px-3 sm:px-4">
        <div
          className={cn(
            "size-10 shrink-0 place-items-center rounded-lg [&_svg]:size-5",
            // Dar sayaçlarda ikon yer kaplamasın; sahne modu kartında hep görünür
            accent ? "grid bg-primary/15 text-primary" : "hidden bg-white/5 text-muted-foreground sm:grid",
          )}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground sm:text-xs">{label}</p>
          <p className="truncate font-display text-base font-bold tabular sm:text-xl">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}
