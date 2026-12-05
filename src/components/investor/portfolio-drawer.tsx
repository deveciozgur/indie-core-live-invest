"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useDragControls } from "framer-motion";
import { X } from "lucide-react";
import { PortfolioView } from "./portfolio-view";

/** Telefonda alttan açılan portföy çekmecesi (aşağı sürükleyerek veya dışına dokunarak kapanır). */
export function PortfolioDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Yalnızca üstteki tutamaktan sürüklenir; liste gövdesi normal kaydırılır
  const drag = useDragControls();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <motion.button
            type="button"
            aria-label="Portföyü kapat"
            className="absolute inset-0 bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-title"
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[80dvh] max-w-md overflow-y-auto rounded-t-[2rem] border-t border-white/12 bg-[#101017] pb-[max(env(safe-area-inset-bottom),12px)] shadow-[0_-20px_60px_-10px_rgba(0,0,0,0.9)]"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) onClose();
            }}
          >
            <div className="sticky top-0 z-10 touch-none bg-[#101017] px-5 pt-3 pb-1" onPointerDown={(e) => drag.start(e)}>
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden />
              <div className="flex items-center justify-between">
                <h2 id="portfolio-title" className="font-display text-lg font-bold">
                  Portföyüm
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="rounded-full p-2 text-zinc-400 hover:bg-white/10"
                  aria-label="Kapat"
                >
                  <X className="size-5" />
                </button>
              </div>
            </div>
            <PortfolioView />
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
