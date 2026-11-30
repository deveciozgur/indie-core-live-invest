"use client";

import { Activity, Coins, ExternalLink, LogOut, Monitor, Smartphone, Users, Wifi, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useEventSync } from "@/hooks/use-event-sync";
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

export function AdminConsole() {
  useEventSync({ mode: "display", startupsPollMs: 1500 });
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
    <main className="mx-auto max-w-6xl space-y-6 p-4 pb-16 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            <span className="text-gradient">Live Director</span>
            <span className="text-muted-foreground"> · Indie Core Demo Day</span>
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
        <nav className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href="/stage" target="_blank" rel="noopener">
              <Monitor /> Sahne ekranı <ExternalLink className="opacity-60" />
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href="/" target="_blank" rel="noopener">
              <Smartphone /> İzleyici ekranı <ExternalLink className="opacity-60" />
            </a>
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void logout()}>
            <LogOut /> Çıkış
          </Button>
        </nav>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          Veri hatası: {error}
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Canlı istatistikler">
        <Stat icon={<Users />} label="Yatırımcı" value={stats ? formatIC(stats.investorCount) : "—"} />
        <Stat icon={<Activity />} label="İşlem" value={stats ? formatIC(stats.investmentCount) : "—"} />
        <Stat icon={<Coins />} label="Toplam fon" value={`${formatShort(totalRaised)} $IC`} />
        <Stat
          icon={<ModeIcon />}
          label="Sahne"
          value={config ? stageModeMeta(config.stage_mode).label : "—"}
          accent
        />
      </section>

      {config ? (
        <>
          <StageDirector />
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

function Stat({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <Card className="py-4">
      <CardContent className="flex items-center gap-3 px-4">
        <div
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-lg [&_svg]:size-5",
            accent ? "bg-primary/15 text-primary" : "bg-white/5 text-muted-foreground",
          )}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="truncate text-lg font-bold tabular">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}
