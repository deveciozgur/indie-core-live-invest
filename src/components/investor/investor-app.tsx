"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Ban, Briefcase, Loader2, Lock, Trophy, WifiOff, Zap } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { useEventSync } from "@/hooks/use-event-sync";
import { useInvest } from "@/hooks/use-invest";
import { useInvestorSession } from "@/hooks/use-investor-session";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import { selectBalance, selectHasPending, useInvestorStore } from "@/stores/investor-store";
import { InvestView } from "./invest-view";
import { Onboarding } from "./onboarding";
import { PortfolioView } from "./portfolio-view";

/**
 * Yatırımcı istemcisi (QR'ın açtığı sayfa). Telefona göre tasarlandı; lg (≥1024px) ve üstünde
 * bilgisayardan katılanlar için iki sütunlu düzene geçer (liste + yapışkan yatırım paneli).
 * Yalnızca event_config'e abone olur (liveStartups: false) — 500 telefonun
 * her yatırımda startups güncellemesi almaması için.
 */
export function InvestorApp() {
  useEventSync({ mode: "mobile" });
  const session = useInvestorSession();
  const invest = useInvest({ getToken: session.getToken, refresh: session.refresh });

  const config = useEventStore((s) => s.config);
  const eventError = useEventStore((s) => s.error);
  const status = useInvestorStore((s) => s.status);
  const isBanned = useInvestorStore((s) => s.isBanned);

  let content: React.ReactNode;
  if (eventError && !config) {
    content = <FullScreenMessage title="Bağlantı kurulamadı" detail={eventError} onRetry={() => window.location.reload()} />;
  } else if (status === "error") {
    content = <FullScreenMessage title="Sunucuya bağlanılamadı" onRetry={session.retry} />;
  } else if (status === "loading" || !config) {
    content = (
      <main className="grid min-h-dvh place-items-center">
        <Loader2 className="size-8 animate-spin text-primary" aria-label="Yükleniyor" />
      </main>
    );
  } else if (status === "anonymous") {
    content = <Onboarding budget={config.initial_budget} onJoin={session.join} persistent={session.isPersistent()} />;
  } else if (isBanned) {
    content = <BannedScreen />;
  } else {
    content = <Dashboard onInvest={invest} />;
  }

  return (
    <>
      {content}
      <Toaster position="top-center" richColors />
    </>
  );
}

function Dashboard({ onInvest }: { onInvest: ReturnType<typeof useInvest> }) {
  const mode = useEventStore((s) => s.config!.stage_mode);
  const connection = useEventStore((s) => s.status);
  const nickname = useInvestorStore((s) => s.nickname);
  const balance = useInvestorStore(selectBalance);
  const syncing = useInvestorStore(selectHasPending);
  const [tab, setTab] = useState<"invest" | "portfolio">("invest");

  const locked = mode === "VOTING_LOCKED";
  const results = mode === "LEADERBOARD_SUSPENSE" || mode === "LEADERBOARD_REVEAL";
  // Yatırım kapalıyken yatırım sekmesinin anlamı yok → portföyü göster
  const activeTab = locked || results ? "portfolio" : tab;

  return (
    <main className="bg-grid relative mx-auto min-h-dvh max-w-md lg:max-w-6xl">
      <header className="sticky top-0 z-20 border-b border-white/5 bg-background/85 px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)] backdrop-blur-xl lg:px-6 lg:py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p lang="en" className="text-[10px] font-bold uppercase tracking-[0.25em] text-violet-300 lg:text-xs">
              Indie Core · Demo Day
            </p>
            <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground lg:text-base">
              <span aria-hidden>👼</span>
              <span className="truncate font-semibold text-foreground">{nickname}</span>
              {connection === "offline" && <WifiOff className="size-3.5 shrink-0 text-destructive" aria-label="Bağlantı yok" />}
            </p>
          </div>
          <div className="text-right" aria-live="polite">
            <p className="flex items-center justify-end gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
              {syncing && <Loader2 className="size-3 animate-spin" aria-label="Gönderiliyor" />} Bakiye
            </p>
            <p className="text-xl font-extrabold text-emerald-400 tabular lg:text-3xl">
              <AnimatedNumber value={Math.max(0, balance)} stiffness={180} /> <span className="text-xs text-emerald-600">$IC</span>
            </p>
          </div>
        </div>

        {/* Masaüstünde yatırım ve portföy yan yana durduğu için sekmeye gerek yok */}
        {!locked && !results && (
          <div role="tablist" aria-label="Görünüm" className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1 text-sm font-semibold lg:hidden">
            {(["invest", "portfolio"] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={activeTab === t}
                onClick={() => setTab(t)}
                className={cn("relative rounded-lg py-2 transition-colors", activeTab === t ? "text-foreground" : "text-muted-foreground")}
              >
                {activeTab === t && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-lg bg-white/10" />}
                <span className="relative flex items-center justify-center gap-1.5">
                  {t === "invest" ? <Zap className="size-4" /> : <Briefcase className="size-4" />}
                  {t === "invest" ? "Yatırım yap" : "Portföyüm"}
                </span>
              </button>
            ))}
          </div>
        )}
      </header>

      {locked && (
        <Banner icon={<Lock className="size-5" />} tone="rose" title="Oylama kilitlendi!">
          Jüri ve halk oylaması hesaplanıyor…
        </Banner>
      )}
      {results && (
        <Banner icon={<Trophy className="size-5" />} tone="amber" title="Sonuçlar dev ekranda!">
          Gözler sahneye 👀 Portföyün aşağıda.
        </Banner>
      )}

      {locked || results ? (
        <div className="lg:mx-auto lg:max-w-2xl">
          <PortfolioView />
        </div>
      ) : (
        <>
          {/* Masaüstünde sekme yok sayılır: yatırım görünümü + yan panelde portföy */}
          <div className={activeTab === "invest" ? undefined : "hidden lg:block"}>
            <InvestView onInvest={onInvest} sidebar={<PortfolioView embedded />} />
          </div>
          {activeTab === "portfolio" && (
            <div className="lg:hidden">
              <PortfolioView />
            </div>
          )}
        </>
      )}
    </main>
  );
}

function Banner({
  icon,
  tone,
  title,
  children,
}: {
  icon: React.ReactNode;
  tone: "rose" | "amber";
  title: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      role="status"
      className={cn(
        "mx-4 mt-4 flex items-start gap-3 rounded-2xl border p-4 lg:mx-auto lg:mt-6 lg:max-w-2xl",
        tone === "rose" ? "border-rose-500/25 bg-rose-500/10 text-rose-100" : "border-amber-500/25 bg-amber-500/10 text-amber-100",
      )}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span>
        <b className="block">{title}</b>
        <span className="text-sm opacity-80">{children}</span>
      </span>
    </motion.div>
  );
}

/** Yönetici tarafından engellenen yatırımcı — yatırım yapamaz, adı ekranda gizlidir. */
function BannedScreen() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-xs space-y-4">
        <Ban className="mx-auto size-12 text-destructive" />
        <h1 className="text-xl font-bold">Hesabın engellendi</h1>
        <p className="text-sm text-muted-foreground text-pretty">
          Etkinlik yöneticisi bu cihazdan yatırım yapılmasını durdurdu. Bir hata olduğunu düşünüyorsan görevlilere
          danışabilirsin.
        </p>
      </div>
    </main>
  );
}

function FullScreenMessage({ title, detail, onRetry }: { title: string; detail?: string; onRetry: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="space-y-4">
        <WifiOff className="mx-auto size-10 text-destructive" />
        <p className="font-semibold">{title}</p>
        {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
        <Button onClick={onRetry} size="lg">
          Tekrar dene
        </Button>
      </div>
    </main>
  );
}
