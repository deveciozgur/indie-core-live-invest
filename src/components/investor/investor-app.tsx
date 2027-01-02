"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Ban, IdCard, Loader2, Lock, Trophy, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { useEventSync } from "@/hooks/use-event-sync";
import { useVersionCheck } from "@/hooks/use-version-check";
import { useInvest } from "@/hooks/use-invest";
import { useInvestorSession } from "@/hooks/use-investor-session";
import { cn } from "@/lib/utils";
import { useEventStore } from "@/stores/event-store";
import { useInvestorStore } from "@/stores/investor-store";
import { InvestorCardDialog, useInvestorCardAutoOpen } from "./investor-card";
import { InvestView } from "./invest-view";
import { JoinWarmup } from "./join-warmup";
import { Onboarding } from "./onboarding";
import { PortfolioDrawer } from "./portfolio-drawer";
import { PortfolioView } from "./portfolio-view";
import { WalletHeader } from "./wallet-header";

/**
 * Yatırımcı istemcisi (QR'ın açtığı sayfa). Telefonda tek elle kullanılan bir "oyun kumandası":
 * üstte sabit cüzdan, ortada sahnedeki girişim, altta başparmak bölgesinde yatırım paneli.
 * lg (≥1024px) ve üstünde iki sütunlu düzene geçer (liste + yapışkan yatırım paneli + portföy).
 * Yalnızca event_config'i yoklar — 500 telefonun her yatırımda güncelleme almaması için.
 */
/** Yeni sürüme geçmek için sayfa yenilenebilir mi: yanıtı beklenen yatırım varken ASLA. */
const phoneAllowsReload = () => useInvestorStore.getState().pending.length === 0;

export function InvestorApp() {
  useEventSync({ mode: "mobile" });
  useVersionCheck({ screenAllows: phoneAllowsReload });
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
      <main className="mesh-bg grid min-h-dvh place-items-center">
        <Loader2 className="size-8 animate-spin text-primary" aria-label="Yükleniyor" />
        <JoinWarmup />
      </main>
    );
  } else if (status === "anonymous") {
    content = (
      <Onboarding
        budget={config.initial_budget}
        registrationOpen={config.registration_open}
        onJoin={session.join}
        persistent={session.isPersistent()}
      />
    );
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
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  // Etkinlik sonu yatırımcı kartı: sahnedeki açıklama ödüllere gelince otomatik açılır
  const [cardOpen, setCardOpen] = useInvestorCardAutoOpen();
  const reveal = mode === "LEADERBOARD_REVEAL";

  const locked = mode === "VOTING_LOCKED";
  const results = mode === "LEADERBOARD_SUSPENSE" || mode === "LEADERBOARD_REVEAL";
  const closed = locked || results;

  return (
    <main className="mesh-bg relative min-h-dvh">
      <div className="bg-grid pointer-events-none fixed inset-0 opacity-60" aria-hidden />
      <div className="relative mx-auto max-w-md lg:max-w-6xl">
        <WalletHeader />

        {locked && (
          <Banner icon={<Lock className="size-5" />} tone="rose" title="Oylama şu anda kilitli">
            Community Choice sonuçları hesaplanıyor…
          </Banner>
        )}
        {results && (
          <Banner icon={<Trophy className="size-5" />} tone="amber" title="Sonuçlar sahnede açıklanıyor">
            Portföyünüzü aşağıda görüntüleyebilirsiniz.
            {reveal && (
              <button
                type="button"
                onClick={() => setCardOpen(true)}
                className="mt-3 flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 font-display text-sm font-bold text-black"
              >
                <IdCard className="size-4" /> Melek Yatırımcı Kartımı göster
              </button>
            )}
          </Banner>
        )}

        {closed ? (
          // Yatırım kapalıyken yatırım paneli anlamsız → doğrudan portföy
          <div className="lg:mx-auto lg:max-w-2xl">
            <PortfolioView />
          </div>
        ) : (
          <InvestView
            onInvest={onInvest}
            onOpenPortfolio={() => setPortfolioOpen(true)}
            sidebar={<PortfolioView embedded />}
          />
        )}
      </div>

      <PortfolioDrawer open={portfolioOpen && !closed} onClose={() => setPortfolioOpen(false)} />
      <InvestorCardDialog open={cardOpen && reveal} onClose={() => setCardOpen(false)} />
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
        "glass mx-4 mt-4 flex items-start gap-3 rounded-2xl p-4 lg:mx-auto lg:mt-6 lg:max-w-2xl",
        tone === "rose" ? "!border-rose-500/30 text-rose-100" : "!border-amber-500/30 text-amber-100",
      )}
    >
      <span className={cn("mt-0.5 shrink-0", tone === "rose" ? "text-rose-400" : "text-amber-400")}>{icon}</span>
      <span>
        <b className="block font-display">{title}</b>
        <span className="text-sm opacity-85">{children}</span>
      </span>
    </motion.div>
  );
}

/** Yönetici tarafından engellenen yatırımcı — yatırım yapamaz, adı ekranda gizlidir. */
function BannedScreen() {
  return (
    <main className="mesh-bg grid min-h-dvh place-items-center p-6 text-center">
      <div className="glass max-w-xs space-y-4 rounded-3xl p-8">
        <Ban className="mx-auto size-12 text-destructive" />
        <h1 className="font-display text-xl font-bold">Hesabınız askıya alındı</h1>
        <p className="text-sm text-muted-foreground text-pretty">
          Etkinlik yönetimi bu cihazdan yatırım yapılmasını durdurdu. Bir hata olduğunu düşünüyorsanız etkinlik
          görevlilerine başvurabilirsiniz.
        </p>
      </div>
    </main>
  );
}

function FullScreenMessage({ title, detail, onRetry }: { title: string; detail?: string; onRetry: () => void }) {
  return (
    <main className="mesh-bg grid min-h-dvh place-items-center p-6 text-center">
      <div className="space-y-4">
        <WifiOff className="mx-auto size-10 text-destructive" />
        <p className="font-display text-lg font-semibold">{title}</p>
        {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
        <Button onClick={onRetry} size="lg">
          Tekrar Dene
        </Button>
      </div>
    </main>
  );
}
