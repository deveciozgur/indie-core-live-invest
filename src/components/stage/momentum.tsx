"use client";

import { useEffect, useRef, useState } from "react";
import { Flame } from "lucide-react";
import { formatShort } from "@/lib/format";
import { cn } from "@/lib/utils";

const WINDOW_MS = 10_000;

/** Son 10 sn'de toplanan $IC → ivme seviyesi (0–4). Eşikler tek etkinlik ölçeğine göre. */
const LEVELS = [
  { min: 0, label: "Sakin", color: "bg-zinc-600", text: "text-zinc-400" },
  { min: 1, label: "Isınıyor", color: "bg-emerald-400", text: "text-emerald-300" },
  { min: 300_000, label: "Hızlanıyor", color: "bg-lime-300", text: "text-lime-200" },
  { min: 1_000_000, label: "Yüksek ivme", color: "bg-amber-400", text: "text-amber-300" },
  { min: 3_000_000, label: "Alev alıyor", color: "bg-orange-500", text: "text-orange-300" },
] as const;

export interface Momentum {
  /** Son 10 sn'de toplanan */
  raised: number;
  level: number;
}

/**
 * Sahnedeki girişimin son 10 saniyedeki fon artışı. Yatırım başına veri gerekmez:
 * girişim toplamı (sahne her saniye yokluyor) örneklenir ve pencerenin başındaki değerle
 * karşılaştırılır. Yeni veri gelmese de saniyede bir yeniden hesaplanır → ivme söner.
 * Girişim değişince ölçüm sıfırlanır.
 */
export function useMomentum(startupId: string | null, total: number): Momentum {
  const samples = useRef<{ t: number; v: number }[]>([]);
  const idRef = useRef<string | null>(null);
  const [m, setM] = useState<Momentum>({ raised: 0, level: 0 });
  const computeRef = useRef<() => void>(() => {});

  // Yeni toplam gelince örnekle ve HEMEN yeniden hesapla (zamanlayıcıyı beklemeden)
  useEffect(() => {
    if (idRef.current !== startupId) {
      idRef.current = startupId;
      samples.current = [];
    }
    samples.current.push({ t: Date.now(), v: total });
    queueMicrotask(() => computeRef.current());
  }, [startupId, total]);

  useEffect(() => {
    const compute = () => {
      const now = Date.now();
      const s = samples.current;
      // Pencere dışındaki örnekleri at, ama başlangıç referansı için en yeni eskiyi tut
      while (s.length > 1 && s[1]!.t <= now - WINDOW_MS) s.shift();
      const latest = s.at(-1)?.v ?? 0;
      const base = s[0] && s[0].t <= now - WINDOW_MS ? s[0].v : (s[0]?.v ?? latest);
      const raised = Math.max(0, latest - base);
      let level = 0;
      LEVELS.forEach((l, i) => {
        if (raised >= l.min && i > 0) level = i;
      });
      setM((prev) => (prev.raised === raised && prev.level === level ? prev : { raised, level }));
      // Hiç yeni örnek gelmezse pencereyi kaydırmak için "aynı değer" örneği ekle
      if (s.length === 0 || now - s.at(-1)!.t > 1000) s.push({ t: now, v: latest });
    };
    computeRef.current = compute;
    compute();
    const id = setInterval(compute, 1000);
    return () => clearInterval(id);
  }, []);

  return m;
}

/** Fon kartının köşesindeki 4 segmentli ivme göstergesi. */
export function MomentumMeter({ momentum }: { momentum: Momentum }) {
  const lvl = LEVELS[momentum.level]!;
  return (
    <div className="flex items-center gap-[16px]" aria-label={`Yatırım ivmesi: ${lvl.label}`}>
      <div className="text-right">
        <p className="text-[16px] font-bold uppercase tracking-[0.2em] text-zinc-500">Yatırım ivmesi · 10 sn</p>
        <p className={cn("font-display text-[24px] font-bold", lvl.text)}>
          {lvl.label}
          {momentum.raised > 0 && <span className="ml-[10px] text-zinc-300 tabular">+{formatShort(momentum.raised)}</span>}
        </p>
      </div>
      <div className="flex h-[52px] items-end gap-[6px]">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={cn(
              "w-[14px] rounded-[4px] transition-colors duration-300",
              i <= momentum.level ? LEVELS[i]!.color : "bg-white/10",
              i <= momentum.level && momentum.level === 4 && "animate-pulse",
            )}
            style={{ height: 14 + i * 9 }}
          />
        ))}
      </div>
      {momentum.level === 4 && <Flame className="size-[36px] animate-pulse text-orange-400" aria-hidden />}
    </div>
  );
}

/** Fon kartı ışıması: ivme arttıkça yoğunlaşır (yalnızca box-shadow; blur filtresi yok). */
export function momentumGlow(level: number): string {
  const glows = [
    "0 0 80px -30px rgba(16,185,129,0.6)",
    "0 0 90px -26px rgba(16,185,129,0.75)",
    "0 0 100px -20px rgba(163,230,53,0.7)",
    "0 0 120px -16px rgba(245,158,11,0.8)",
    "0 0 150px -10px rgba(249,115,22,0.95)",
  ];
  return glows[level] ?? glows[0]!;
}
