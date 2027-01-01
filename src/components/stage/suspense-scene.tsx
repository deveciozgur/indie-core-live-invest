"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import { StartupLogo } from "@/components/StartupLogo";
import { useEventStore } from "@/stores/event-store";
import { Eyebrow } from "./shared";

/**
 * LEADERBOARD_SUSPENSE — girişimler SUNUM SIRASIYLA listelenir (sıralama ipucu
 * vermemek için), miktarlar kayan şifreli karakterlerle gizlenir. Bar uzunlukları da sahtedir ve eşittir.
 * Satır yüksekliği girişim sayısına göre küçülür (`--row`); logo, yazı ve çubuk ölçüleri ona
 * göre sınırlanır (12 girişimde 88 px'lik logolar 44 px'lik satırlarda üst üste biniyordu).
 * Not: gerçek rakamlar DOM'a hiç yazılmaz (bulanıklaştırılmış metin bile değil); kayan
 * "şifreli" rakamlar tamamen rastgeledir.
 */
export function SuspenseScene() {
  const startups = useEventStore((s) => s.startups);
  const rowH = Math.min(120, Math.floor(720 / Math.max(1, startups.length)) - 16);

  return (
    <div className="absolute inset-0 flex flex-col px-[120px] py-[72px] tall:px-[56px] tall:py-[120px]">
      <header className="mb-[48px] text-center">
        <Eyebrow>
          <span lang="en">Community Choice</span> Sıralaması
        </Eyebrow>
        <h1 className="mt-[16px] font-display text-[100px] font-bold leading-none tracking-tight text-balance tall:leading-[1.1]">
          Community Choice <span className="text-gradient">şampiyonu kim?</span>
        </h1>
      </header>

      <ol className="flex flex-1 flex-col justify-center gap-[16px]">
        {startups.map((s, i) => (
          <motion.li
            key={s.id}
            initial={{ opacity: 0, x: -60 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.12, type: "spring", stiffness: 120, damping: 18 }}
            className="flex items-center gap-[28px] tall:gap-[20px]"
            style={{ height: rowH, "--row": `${rowH}px` } as React.CSSProperties}
          >
            <span className="grid w-[70px] shrink-0 place-items-center text-zinc-500 tall:w-[40px]">
              <Lock className="size-[min(34px,calc(var(--row)*0.6))] tall:size-[min(28px,calc(var(--row)*0.6))]" />
            </span>
            <StartupLogo
              startup={s}
              className="size-[min(88px,var(--row))] shrink-0 text-[length:calc(min(88px,var(--row))*0.36)] tall:size-[min(72px,var(--row))] tall:text-[length:calc(min(72px,var(--row))*0.36)]"
              rounded="rounded-[calc(min(88px,var(--row))*0.25)]"
            />
            <span className="w-[440px] shrink-0 truncate font-display text-[length:min(44px,calc(var(--row)*0.68))] font-bold tall:w-[330px] tall:text-[length:min(38px,calc(var(--row)*0.68))]">
              {s.name}
            </span>
            <div className="relative h-[min(56px,calc(var(--row)-12px))] flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-zinc-700 to-zinc-500"
                initial={{ width: "0%" }}
                animate={{ width: ["35%", "62%", "48%"] }}
                transition={{ repeat: Infinity, repeatType: "mirror", duration: 2.4 + (i % 3) * 0.4, ease: "easeInOut" }}
              >
                <div className="animate-shimmer absolute inset-0" />
              </motion.div>
            </div>
            <span className="w-[300px] shrink-0 text-right font-display text-[length:min(48px,calc(var(--row)*0.72))] font-bold text-violet-200/80 tabular tall:w-[190px] tall:text-[length:min(38px,calc(var(--row)*0.72))]">
              <Scramble seed={i} /> <span className="text-zinc-500">$IC</span>
            </span>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

const GLYPHS = "0123456789#%&$?@";

/** Rastgele kayan "şifreli" karakterler — gerçek miktarla hiçbir ilişkisi yoktur. */
function Scramble({ seed, length = 6 }: { seed: number; length?: number }) {
  const [text, setText] = useState("??????".slice(0, length));
  useEffect(() => {
    const id = setInterval(
      () => setText(Array.from({ length }, () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join("")),
      110 + (seed % 3) * 30,
    );
    return () => clearInterval(id);
  }, [seed, length]);
  return <span aria-label="gizli miktar">{text}</span>;
}
