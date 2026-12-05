"use client";

import { useSyncExternalStore } from "react";

/**
 * Sahne tasarım ızgarası. Bileşenler piksel değerlerini 1080 px yüksekliğe (yatay) veya
 * 1080 px genişliğe (dikey) göre yazar; tuvalin DİĞER kenarı ekranın en-boy oranına uyar:
 *
 *   - Yatay, ≥16:10  → yükseklik 1080, genişlik 1728…2560 (16:9 = 1920, 21:9 ≈ 2520)
 *   - Yatay, <16:10  → genişlik 1728, yükseklik 1080…1728 (4:3 = 1296) — projektörler
 *   - Dikey (<4:5: telefon, dikey LED) → genişlik 1080, yükseklik 1600…2400 ve `tall` düzeni
 *
 * Böylece ekranda siyah bant (letterbox) neredeyse hiç kalmaz; aşırı oranlarda sınırlara
 * takılan kısım yine bantla doldurulur. Sahneler dikey düzen için Tailwind `tall:` varyantını
 * kullanır (globals.css → [data-stage-layout="tall"]).
 */
export const STAGE_W = 1920;
export const STAGE_H = 1080;

const BASE = 1080;
const WIDE_MIN_W = 1728; // 16:10
const WIDE_MAX_W = 2560;
// Dikey düzen (kürsü + liste + ödüller alt alta) en az bu yüksekliğe sığar; 3:4 tablette
// yanlarda ince bant kalır. 0.8'den kareye kadar olan dikey ekranlar yatay düzeni kullanır.
const TALL_BELOW_ASPECT = 0.8;
const TALL_MIN_H = 1600;
const TALL_MAX_H = 2400;

export type StageLayout = "wide" | "tall";
interface StageBox {
  w: number;
  h: number;
  scale: number;
  layout: StageLayout;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function computeBox(vw: number, vh: number): StageBox {
  const aspect = vw / Math.max(1, vh);
  let w: number;
  let h: number;
  let layout: StageLayout = "wide";
  if (aspect < TALL_BELOW_ASPECT) {
    layout = "tall";
    w = BASE;
    h = Math.round(clamp(BASE / aspect, TALL_MIN_H, TALL_MAX_H));
  } else if (aspect >= WIDE_MIN_W / BASE) {
    h = BASE;
    w = Math.round(clamp(BASE * aspect, WIDE_MIN_W, WIDE_MAX_W));
  } else {
    w = WIDE_MIN_W;
    h = Math.round(clamp(WIDE_MIN_W / aspect, BASE, WIDE_MIN_W));
  }
  return { w, h, layout, scale: Math.min(vw / w, vh / h) };
}

function subscribe(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}
// useSyncExternalStore kararlı (ilkel) anlık görüntü ister → kutu dizeye kodlanır
const getSnapshot = () => {
  const b = computeBox(window.innerWidth, window.innerHeight);
  return `${b.w}|${b.h}|${b.scale}|${b.layout}`;
};
const getServerSnapshot = () => `${STAGE_W}|${STAGE_H}|1|wide`;

/** Tuvalin mantıksal yüksekliği (duyuru bandı ölçeği vb. için). */
export function useStageHeight(): number {
  return Number(useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot).split("|")[1]);
}

/**
 * Sahne tuvali: mantıksal boyutu ekran oranına uyarlar ve ekrana orantılı ölçekler.
 * Ölçekleme `transform` ile GPU'da yapılır → yeniden yerleşim (reflow) yalnızca pencere
 * boyutu değişince olur; içerik vektörel olduğu için 4K'da da keskindir.
 */
export function StageCanvas({ children }: { children: React.ReactNode }) {
  const [w, h, scale, layout] = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot).split("|");

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#060609]">
      {/* Taşan içerik grid/flex hücresini genişletip merkezi kaydırmasın diye mutlak konum */}
      <div
        data-stage-layout={layout}
        className="absolute top-1/2 left-1/2 overflow-hidden bg-[#060609] text-white"
        style={{
          width: Number(w),
          height: Number(h),
          transform: `translate(-50%, -50%) scale(${scale})`,
          transformOrigin: "center",
        }}
      >
        {children}
      </div>
    </div>
  );
}
