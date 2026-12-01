"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { Zap } from "lucide-react";
import { splitAvatar } from "@/lib/avatar";
import { formatIC, formatShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FeedItem } from "@/hooks/use-stage-feed";

const EMOJIS = ["🚀", "🔥", "💎", "⚡", "🦄", "💰", "🪙", "✨"];
const emojiFor = (id: string) => EMOJIS[id.charCodeAt(0) % EMOJIS.length]!;

/** Köşedeki sabit mini QR. */
export function MiniQr({ joinUrl, className }: { joinUrl: string; className?: string }) {
  if (!joinUrl) return null;
  return (
    <div className={cn("flex items-end gap-4", className)}>
      <p className="mb-1 text-right text-[20px] font-semibold leading-tight text-zinc-300">
        QR kodu okutun,
        <br />
        <span className="text-violet-300">yatırıma katılın</span>
      </p>
      <div className="rounded-[18px] bg-[linear-gradient(135deg,#9333ea,#f97316)] p-[4px] shadow-[0_0_50px_-8px_rgba(147,51,234,0.8)]">
        <div className="rounded-[14px] bg-white p-[10px]">
          <QRCodeSVG value={joinUrl} size={150} level="M" />
        </div>
      </div>
    </div>
  );
}

/**
 * Canlı yatırım akışı balonları (kısmalı kuyruktan gelir).
 * Bilerek ÇIKIŞ animasyonu yok: her 280 ms'de yeni balon gelirken çıkış animasyonları
 * sürekli kesilip bitmiyor ve DOM'da birikiyordu (saatlerce açık LED ekranda sızıntı).
 * Taşan balon maskenin altında zaten görünmez; anında kaldırılır.
 */
export function LiveFeed({
  items,
  highlightStartupId,
  nameOf,
}: {
  items: FeedItem[];
  highlightStartupId?: string | null;
  nameOf: (startupId: string) => string | undefined;
}) {
  return (
    <ul className="space-y-[12px]">
      <AnimatePresence initial={false}>
        {items.map((item) => {
          if (item.kind === "summary") {
            return (
              <motion.li
                key={item.key}
                layout
                initial={{ opacity: 0, x: 80, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 26 }}
                className="flex items-center gap-[14px] rounded-[18px] bg-gradient-to-r from-orange-500/30 to-rose-500/10 px-[22px] py-[16px] text-[26px] ring-1 ring-orange-400/40"
              >
                <Zap className="size-[30px] shrink-0 text-orange-300" />
                <span className="min-w-0 flex-1 truncate">
                  <b>+{item.count} yeni yatırım</b>{" "}
                  <b className="text-yellow-300 tabular">{formatShort(item.total)} $IC</b>
                </span>
              </motion.li>
            );
          }
          const inv = item.investment;
          const forActive = !highlightStartupId || inv.startup_id === highlightStartupId;
          const big = inv.amount >= 250_000;
          const { avatar, name } = splitAvatar(inv.investor_nickname);
          return (
            <motion.li
              key={item.key}
              layout
              initial={{ opacity: 0, x: 80, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className={cn(
                "relative flex items-center gap-[14px] overflow-hidden rounded-[18px] px-[22px] py-[16px] text-[26px] will-change-transform",
                forActive
                  ? big
                    ? "neon-gold bg-gradient-to-r from-amber-500/30 via-yellow-500/15 to-orange-500/10"
                    : "border border-white/10 bg-white/[0.07]"
                  : "bg-white/[0.03] text-zinc-400",
              )}
            >
              {big && forActive && <div className="animate-shimmer pointer-events-none absolute inset-0 opacity-60" />}
              <span className="relative text-[32px]" aria-hidden>
                {avatar ?? emojiFor(inv.id)}
              </span>
              <span className="relative min-w-0 flex-1">
                {big && forActive && (
                  <span className="mb-[2px] block font-display text-[17px] font-bold tracking-[0.2em] text-amber-300">
                    LİDER YATIRIM
                  </span>
                )}
                <span className="block truncate">
                  <b className={forActive ? "text-white" : "text-zinc-300"}>{name}</b>
                  <span className="text-zinc-500"> • </span>
                  <b className={cn("font-display tabular", big ? "text-amber-300" : "text-emerald-300")}>+{formatIC(inv.amount)} $IC</b>
                  {big && forActive && <span aria-hidden> 🚀</span>}
                  {!forActive && <span className="text-zinc-500"> · {nameOf(inv.startup_id) ?? "…"}</span>}
                </span>
              </span>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

/** Ekran üstü küçük marka etiketi. */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("font-display text-[22px] font-bold uppercase tracking-[0.4em] text-violet-300", className)}>{children}</p>;
}
