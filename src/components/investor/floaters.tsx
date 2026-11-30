"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useShallow } from "zustand/react/shallow";
import { useFloaterStore } from "@/stores/floater-store";

/** Bir girişim kartının üzerinde uçan "−100K" etiketleri. Kartın `relative` olması gerekir. */
export function Floaters({ startupId, className = "right-4 top-3" }: { startupId: string; className?: string }) {
  const floaters = useFloaterStore(useShallow((s) => s.floaters.filter((f) => f.startupId === startupId)));

  return (
    <div className={`pointer-events-none absolute ${className}`} aria-hidden>
      <AnimatePresence>
        {floaters.map((f) => (
          <motion.span
            key={f.id}
            initial={{ opacity: 0, y: 8, scale: 0.7 }}
            animate={{ opacity: [0, 1, 1, 0], y: -46, scale: 1.15 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.95, ease: "easeOut" }}
            className="absolute right-0 top-0 whitespace-nowrap text-xl font-black text-yellow-300 tabular drop-shadow-[0_0_12px_rgba(250,204,21,0.6)] will-change-transform"
          >
            {f.text}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}
