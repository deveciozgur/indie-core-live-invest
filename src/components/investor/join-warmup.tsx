"use client";

import { useEffect, useState } from "react";
import { AVATARS } from "@/lib/avatar";

/**
 * Katılım ekranının yazı ön hazırlığı — yükleniyor ekranında görünmez olarak durur.
 *
 * Neden: tarayıcı bir yazı tipini (özellikle renkli emojiyi) ilk kez şekillendirirken ana iş
 * parçacığını bloklar. Katılım ekranı 8 rozet emojisini ve tüm metni aynı anda gösterdiği için
 * yavaş telefonda panel açılırken belirgin bir takılma oluyordu. Aynı yazılar burada, sunucu
 * yanıtı beklenirken bir kez şekillendirilir; form geldiğinde tarayıcının önbelleğindedir.
 *
 * Yazı boyutu ve sınıflar onboarding.tsx ile aynı olmalı (önbellek boyuta bağlıdır). Parça parça
 * (her adımda tek satır) eklenir ki hazırlık da tek uzun blok olmasın.
 */
const LINES: readonly { text: string; className: string }[] = [
  ...AVATARS.map((a) => ({ text: a.emoji, className: "text-xl" })),
  { text: AVATARS[0]!.emoji, className: "text-4xl" },
  { text: "Community Choice'a yatırımcı olarak katılın", className: "font-display text-[2.1rem] font-bold tracking-tight" },
  { text: "Size sanal yatırım bütçesi tanımlandı. Sahnedeki girişimlere yatırım yaparak şampiyonu", className: "" },
  { text: "Adınız 1.000.000 $IC", className: "font-display text-xl font-bold" },
  { text: "Etkinliğe Katıl", className: "font-display text-lg font-bold" },
  { text: "Yatırımcı rozetinizi seçin Adınızı veya takma adınızı girin", className: "text-sm font-medium" },
  { text: "Kayıt veya şifre gerekmez. Bu ad sahnedeki ekranda görünür; 1.000.000 $IC · Melek", className: "text-xs" },
];

export function JoinWarmup() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (count >= LINES.length) return;
    const t = setTimeout(() => setCount((n) => n + 1), 0);
    return () => clearTimeout(t);
  }, [count]);

  return (
    <div aria-hidden className="pointer-events-none invisible fixed top-0 left-0 h-0 w-screen overflow-hidden">
      {LINES.slice(0, count).map((l, i) => (
        <span key={i} className={l.className}>
          {l.text}
        </span>
      ))}
    </div>
  );
}
