"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Megaphone } from "lucide-react";

/** Duyuru bandı yüksekliği (tasarım pikseli) — sahne içeriği bu kadar yukarı çekilir. */
export const TICKER_H = 84;

/**
 * Sahnenin en altındaki duyuru bandı (admin → "Sahne duyurusu").
 * Kısa metin ortada sabit durur; uzun metin sağdan sola kayar (yalnızca transform
 * animasyonu — LED ekranda akıcı). Metin değişince band yeniden girer.
 */
export function TickerBand({ message }: { message: string | null }) {
  const long = (message?.length ?? 0) > 70;

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          key={message}
          initial={{ y: TICKER_H }}
          animate={{ y: 0 }}
          exit={{ y: TICKER_H }}
          transition={{ type: "spring", stiffness: 160, damping: 22 }}
          className="absolute inset-x-0 bottom-0 z-20 flex items-center overflow-hidden border-t border-amber-400/40 bg-[linear-gradient(90deg,#1a1205,#0d0d13_30%,#0d0d13_70%,#1a1205)] shadow-[0_-10px_40px_-10px_rgba(245,158,11,0.45)]"
          style={{ height: TICKER_H }}
          role="status"
          aria-live="polite"
        >
          <div className="z-10 flex h-full shrink-0 items-center gap-[14px] bg-gradient-to-r from-amber-500 to-orange-500 px-[32px] font-display text-[26px] font-bold tracking-[0.18em] text-black">
            <Megaphone className="size-[30px]" /> DUYURU
          </div>
          <div className="relative h-full min-w-0 flex-1 overflow-hidden">
            {long ? (
              <div className="animate-ticker absolute inset-y-0 left-0 flex items-center whitespace-nowrap font-display text-[36px] font-semibold text-amber-50">
                {/* İki kopya: kesintisiz döngü */}
                <span className="px-[80px]">{message}</span>
                <span className="px-[80px]" aria-hidden>
                  {message}
                </span>
              </div>
            ) : (
              <p className="flex h-full items-center justify-center px-[40px] text-center font-display text-[38px] font-semibold text-amber-50">
                {message}
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
