"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { Zap } from "lucide-react";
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
      <p className="mb-1 text-right text-[18px] font-semibold leading-tight text-zinc-400">
        Okut &amp;
        <br />
        <span className="text-violet-300">yatırım yap</span>
      </p>
      <div className="rounded-[16px] bg-white p-[10px] shadow-[0_0_60px_-8px_rgba(168,85,247,0.7)]">
        <QRCodeSVG value={joinUrl} size={150} level="M" />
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
                  <b>+{item.count} yatırım</b> birden!{" "}
                  <b className="text-yellow-300 tabular">{formatShort(item.total)} $IC</b>
                </span>
              </motion.li>
            );
          }
          const inv = item.investment;
          const forActive = !highlightStartupId || inv.startup_id === highlightStartupId;
          const big = inv.amount >= 250_000;
          return (
            <motion.li
              key={item.key}
              layout
              initial={{ opacity: 0, x: 80, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className={cn(
                "flex items-center gap-[14px] rounded-[18px] px-[22px] py-[16px] text-[26px] will-change-transform",
                forActive
                  ? big
                    ? "bg-gradient-to-r from-yellow-500/25 to-orange-500/10 ring-1 ring-yellow-400/40"
                    : "bg-white/[0.07]"
                  : "bg-white/[0.03] text-zinc-400",
              )}
            >
              <span className="text-[30px]" aria-hidden>
                {emojiFor(inv.id)}
              </span>
              <span className="min-w-0 flex-1 truncate">
                <b className={forActive ? "text-white" : "text-zinc-300"}>{inv.investor_nickname}</b>
                <span className="text-zinc-500"> → </span>
                <b className={cn("tabular", big ? "text-yellow-300" : "text-emerald-400")}>+{formatIC(inv.amount)} $IC</b>
                {!forActive && <span className="text-zinc-500"> · {nameOf(inv.startup_id) ?? "…"}</span>}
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
  return <p className={cn("text-[22px] font-bold uppercase tracking-[0.4em] text-violet-300", className)}>{children}</p>;
}
