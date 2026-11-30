"use client";

import { useSyncExternalStore } from "react";

/** Sahne tasarım çözünürlüğü. Tüm sahne bileşenleri bu piksel ızgarasına göre yazılır. */
export const STAGE_W = 1920;
export const STAGE_H = 1080;

function subscribe(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}
const getScale = () => Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
const getServerScale = () => 1;

/**
 * 1920×1080 sabit tuvali ekrana orantılı sığdırır (letterbox).
 * Full HD, 4K veya farklı en-boy oranlı LED duvarlarında yerleşim birebir aynı kalır;
 * içerik vektörel (SVG/metin) olduğu için 4K'da da keskindir.
 * Ölçekleme `transform` ile GPU'da yapılır → yeniden yerleşim (reflow) maliyeti yok.
 */
export function StageCanvas({ children }: { children: React.ReactNode }) {
  const scale = useSyncExternalStore(subscribe, getScale, getServerScale);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#050507]">
      {/* Taşan 1920 px'lik içerik grid/flex hücresini genişletip merkezi kaydırmasın diye mutlak konum */}
      <div
        className="absolute top-1/2 left-1/2 overflow-hidden bg-[#050507] text-white"
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `translate(-50%, -50%) scale(${scale})`,
          transformOrigin: "center",
        }}
      >
        {children}
      </div>
    </div>
  );
}
