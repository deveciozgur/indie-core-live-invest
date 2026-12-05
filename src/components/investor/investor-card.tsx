"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Loader2, Share2, X } from "lucide-react";
import { AVATARS, splitAvatar } from "@/lib/avatar";
import { canvasToFile, drawInvestorCard, type InvestorCardData } from "@/lib/investor-card-canvas";
import { rankStartups } from "@/lib/ranking";
import { revealTimeline } from "@/lib/reveal-timeline";
import { getBrowserClient } from "@/lib/supabase/client";
import { useEventStore } from "@/stores/event-store";
import { selectTotalInvested, useInvestorStore } from "@/stores/investor-store";

/**
 * Etkinlik sonu "Melek Yatırımcı Kartı".
 *
 * Ne zaman açılır: LEADERBOARD_REVEAL'e geçilince, sahnedeki açıklama ödüllere gelene kadar
 * BEKLER (şampiyonu sahneden önce ele vermesin). Süre sahneyle aynı zaman çizelgesinden
 * (`revealTimeline`) hesaplanır; açıklama sırasında sayfayı yeniden açan telefon için
 * event_config.updated_at'ten geçen süre düşülür. Kapatılırsa sonuçlar bandındaki
 * düğmeyle yeniden açılır.
 *
 * Şampiyon: telefonlar girişim toplamlarını yoklamadığı için kart açılırken toplamlar bir kez
 * taze çekilir (sıralama sahneyle aynı: toplam ↓, sunum sırası ↑).
 */

const OPEN_BUFFER_MS = 1500;

async function buildCardData(): Promise<InvestorCardData> {
  const inv = useInvestorStore.getState();
  const { avatar, name } = splitAvatar(inv.nickname ?? "");
  const holdings = { ...inv.portfolio };
  for (const p of inv.pending) holdings[p.startupId] = (holdings[p.startupId] ?? 0) + p.amount;

  let startups = useEventStore.getState().startups;
  try {
    const { data } = await getBrowserClient().from("startups").select("*").order("pitch_order");
    if (data?.length) startups = data;
  } catch {
    /* ağ hatası → store'daki (olası eski) toplamlarla devam */
  }

  const ranked = rankStartups(startups);
  const champion = ranked[0] && ranked[0].total_raised > 0 ? ranked[0] : null;

  const favEntry = Object.entries(holdings)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])[0];
  const favStartup = favEntry ? startups.find((s) => s.id === favEntry[0]) : undefined;

  return {
    avatar: avatar ?? "👼",
    avatarTitle: AVATARS.find((a) => a.emoji === avatar)?.title ?? null,
    name: name || "Melek Yatırımcı",
    totalInvested: selectTotalInvested(inv),
    investmentCount: inv.investmentCount + inv.pending.length,
    startupCount: Object.values(holdings).filter((v) => v > 0).length,
    favorite: favStartup && favEntry ? { name: favStartup.name, amount: favEntry[1] } : null,
    champion: champion ? { name: champion.name, backed: (holdings[champion.id] ?? 0) > 0 } : null,
  };
}

/** Açıklama modunda kartın otomatik açılma zamanlaması. */
export function useInvestorCardAutoOpen(): [boolean, (open: boolean) => void] {
  const mode = useEventStore((s) => s.config?.stage_mode);
  const updatedAt = useEventStore((s) => s.config?.updated_at);
  const startupCount = useEventStore((s) => s.startups.length);
  const [open, setOpen] = useState(false);

  // Yalnızca moda girişte planlanır (deps: mode) — çıkışta zamanlayıcı temizlenir
  useEffect(() => {
    if (mode !== "LEADERBOARD_REVEAL") {
      // Moddan çıkınca kapat: aksi halde açıklama yeniden başlatıldığında açık kalan kart
      // sahne şampiyonu göstermeden önce görünürdü.
      queueMicrotask(() => setOpen(false));
      return;
    }
    const { awardsMs } = revealTimeline(startupCount);
    const sinceStart = updatedAt ? Math.max(0, Date.now() - Date.parse(updatedAt)) : 0;
    // Saat farkına karşı alt/üst sınır: en az 1,5 sn, en fazla tam süre + tampon
    const delay = Math.min(awardsMs + OPEN_BUFFER_MS, Math.max(OPEN_BUFFER_MS, awardsMs + OPEN_BUFFER_MS - sinceStart));
    const t = setTimeout(() => setOpen(true), delay);
    return () => clearTimeout(t);
    // Yalnızca moda girişte planlanır (updated_at sonradan duyuru vb. ile değişebilir)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return [open, setOpen];
}

export function InvestorCardDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);

  const generate = useCallback(async () => {
    setBusy(true);
    try {
      const data = await buildCardData();
      const canvas = await drawInvestorCard(data);
      const f = await canvasToFile(canvas, "indie-core-melek-yatirimci-karti.png");
      setCanShare(typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [f] }));
      setFile(f);
      setUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(f);
      });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (open) queueMicrotask(() => void generate());
  }, [open, generate]);

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const download = () => {
    if (!url || !file) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({
        files: [file],
        title: "Indie Core Melek Yatırımcı Kartım",
        text: "Indie Core Demo Day'de Community Choice için melek yatırımcıydım! #IndieCore",
      });
    } catch {
      /* kullanıcı paylaşımı iptal etti */
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 p-4 pt-[max(env(safe-area-inset-top),16px)] pb-[max(env(safe-area-inset-bottom),16px)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Melek Yatırımcı Kartı"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-[max(env(safe-area-inset-top),12px)] right-3 rounded-full bg-white/10 p-2.5 text-white"
            aria-label="Kapat"
          >
            <X className="size-5" />
          </button>

          <motion.div
            initial={{ scale: 0.85, rotate: -4, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 160, damping: 16 }}
            className="relative grid aspect-[9/16] h-[min(68dvh,640px)] max-w-full place-items-center overflow-hidden rounded-3xl border border-white/15 bg-[#0d0d13] shadow-[0_0_60px_-10px_rgba(124,58,237,0.7)]"
          >
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt="Indie Core Melek Yatırımcı Kartınız" className="size-full object-contain" />
            ) : (
              <Loader2 className="size-8 animate-spin text-violet-300" aria-label="Kart hazırlanıyor" />
            )}
          </motion.div>

          <p className="mt-4 text-center font-display text-lg font-bold text-white">Melek Yatırımcı Kartınız hazır</p>
          <p className="mt-1 max-w-xs text-center text-sm text-zinc-400">
            Hikâyenizde paylaşabilir veya galerinize kaydedebilirsiniz. İndirme çalışmazsa görsele basılı tutarak kaydedin.
          </p>

          <div className="mt-4 flex w-full max-w-xs gap-2">
            {canShare && (
              <button
                type="button"
                onClick={() => void share()}
                disabled={busy || !file}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-600 font-display font-bold text-white disabled:opacity-50"
              >
                <Share2 className="size-5" /> Paylaş
              </button>
            )}
            <button
              type="button"
              onClick={download}
              disabled={busy || !url}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] font-display font-bold text-white disabled:opacity-50"
            >
              <Download className="size-5" /> İndir
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
