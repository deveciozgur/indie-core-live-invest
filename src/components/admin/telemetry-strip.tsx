"use client";

import { useEffect, useState } from "react";
import { Activity, Radio, TriangleAlert, UserPlus, Users, Zap } from "lucide-react";
import { useJoinRate } from "@/hooks/use-join-rate";
import { getBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useEventStore, type RealtimeStatus } from "@/stores/event-store";

const POLL_MS = 5000;
const TPM_WINDOW_MS = 60_000;
const ACTIVE_WINDOW_MS = 5 * 60_000;
const ACTIVE_SAMPLE_LIMIT = 5000;

interface Telemetry {
  tpm: number;
  activeInvestors: number;
  activeCapped: boolean;
}

/**
 * Canlı sistem sağlığı şeridi (yalnızca admin).
 *  - Realtime: sahne/admin'in event_config kanalının durumu (telefonlar bilerek Realtime kullanmaz)
 *  - TPM: son 60 sn'deki yatırım işlemi sayısı (yalnızca sayım — satır çekilmez)
 *  - Aktif yatırımcı: son 5 dk'da en az bir yatırım yapan farklı kişi sayısı. Telefonlar
 *    sunucuya "buradayım" sinyali göndermediği için (500 cihazda ek yük olurdu) gerçek "bağlı
 *    cihaz" sayısı ölçülemez; bu, ona en yakın ve maliyetsiz göstergedir.
 * Sekme gizliyken yoklama durur.
 */
export function TelemetryStrip() {
  const realtime = useEventStore((s) => s.realtime);
  const status = useEventStore((s) => s.status);
  const [t, setT] = useState<Telemetry | null>(null);
  const join = useJoinRate();

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sb = getBrowserClient();

    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const now = Date.now();
          const [tpmRes, activeRes] = await Promise.all([
            sb
              .from("investments")
              .select("id", { count: "exact", head: true })
              .gte("created_at", new Date(now - TPM_WINDOW_MS).toISOString()),
            sb
              .from("investments")
              .select("investor_id")
              .gte("created_at", new Date(now - ACTIVE_WINDOW_MS).toISOString())
              .limit(ACTIVE_SAMPLE_LIMIT),
          ]);
          if (alive && !tpmRes.error && !activeRes.error) {
            const rows = activeRes.data ?? [];
            setT({
              tpm: tpmRes.count ?? 0,
              activeInvestors: new Set(rows.map((r) => r.investor_id)).size,
              activeCapped: rows.length >= ACTIVE_SAMPLE_LIMIT,
            });
          }
        } catch {
          /* geçici ağ hatası — sonraki turda */
        }
      }
      if (alive) timer = setTimeout(() => void tick(), POLL_MS);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className="space-y-2">
      <section
        aria-label="Sistem sağlığı"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 text-xs sm:grid-cols-3 lg:grid-cols-5"
      >
        <Cell icon={<Radio />} label="Realtime" tone={realtimeTone(realtime)}>
          <span className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", DOT[realtimeTone(realtime)], realtime === "connected" && "animate-pulse")} />
            {REALTIME_LABEL[realtime]}
          </span>
        </Cell>
        <Cell icon={<Activity />} label="Veri akışı" tone={status === "live" ? "ok" : status === "connecting" ? "warn" : "bad"}>
          {status === "live" ? "Güncel" : status === "connecting" ? "Bağlanıyor" : "Gecikmeli"}
        </Cell>
        <Cell icon={<Zap />} label="İşlem hızı (TPM)" tone="neutral">
          <span className="tabular">{t ? t.tpm : "—"}</span>
          <span className="ml-1 font-normal text-muted-foreground">/ dk</span>
        </Cell>
        <Cell icon={<Users />} label="Aktif yatırımcı · son 5 dk" tone="neutral">
          <span className="tabular">{t ? `${t.activeInvestors}${t.activeCapped ? "+" : ""}` : "—"}</span>
        </Cell>
        <Cell icon={<UserPlus />} label="Yeni katılım / dk" tone={join?.alert ? "bad" : "neutral"} highlight={join?.alert}>
          <span className="tabular">{join ? join.joinsLastMinute : "—"}</span>
          {join && <span className="ml-1 font-normal text-muted-foreground tabular">/ eşik {join.threshold}</span>}
        </Cell>
      </section>
      {join?.alert && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200"
        >
          <TriangleAlert className="size-4 shrink-0 text-rose-400" />
          Olağandışı katılım: moderasyonu kontrol edin.
        </p>
      )}
    </div>
  );
}

type Tone = "ok" | "warn" | "bad" | "neutral";
const DOT: Record<Tone, string> = { ok: "bg-emerald-400", warn: "bg-amber-400", bad: "bg-rose-500", neutral: "bg-zinc-400" };
const REALTIME_LABEL: Record<RealtimeStatus, string> = {
  connected: "CONNECTED",
  connecting: "CONNECTING",
  reconnecting: "RECONNECTING",
  off: "KAPALI",
};
const realtimeTone = (r: RealtimeStatus): Tone => (r === "connected" ? "ok" : r === "off" ? "bad" : "warn");

function Cell({
  icon,
  label,
  tone,
  highlight,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  tone: Tone;
  /** Alarm: hücreyi canlı/kırmızı vurgula */
  highlight?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-center gap-2.5 px-3 py-2.5", highlight ? "bg-rose-950/80 ring-1 ring-inset ring-rose-500/60" : "bg-[#0d0d13]")}>
      <span
        className={cn(
          "[&_svg]:size-4",
          tone === "ok" && "text-emerald-400",
          tone === "warn" && "text-amber-400",
          tone === "bad" && "text-rose-400",
          tone === "neutral" && "text-violet-300",
        )}
        aria-hidden
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="font-display text-sm font-bold">{children}</div>
      </div>
    </div>
  );
}
