"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Fish, Gift, HeartHandshake, Zap } from "lucide-react";
import { splitAvatar } from "@/lib/avatar";
import { formatIC, formatShort } from "@/lib/format";
import { getBrowserClient } from "@/lib/supabase/client";
import { useEventStore } from "@/stores/event-store";
import type { Awards, Startup } from "@/types/database";

/** Yan istatistikler (ödüller): `show` olunca get_awards çekilir ve alttan belirir. */
export function RevealAwards({ show: showAwards, ranked }: { show: boolean; ranked: Startup[] }) {
  // Ödüller
  const [awards, setAwards] = useState<Awards | null>(null);
  // Ödüller gösterilirken moderasyon olursa (ad değişikliği / engelleme) yeniden çek
  const dataVersion = useEventStore((s) => s.config?.data_version);
  useEffect(() => {
    if (!showAwards) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Şovun doruk anı: tek bir başarısız istek ödülleri hiç göstermemeli → artan beklemeyle tekrar dene
    const load = async (attempt: number) => {
      try {
        const { data, error } = await getBrowserClient().rpc("get_awards");
        if (!alive) return;
        if (!error && data?.[0]) return setAwards(data[0] as unknown as Awards);
        if (!error) return; // henüz ödül yok (boş etkinlik) — tekrar denemeye gerek yok
      } catch {
        if (!alive) return;
      }
      timer = setTimeout(() => void load(attempt + 1), Math.min(1000 * 2 ** attempt, 8000));
    };
    void load(0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [showAwards, dataVersion]);

  const nameOf = useMemo(() => new Map(ranked.map((s) => [s.id, s.name])), [ranked]);

  return (
    <AnimatePresence>
      {showAwards && awards && (
        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 120, damping: 18 }}
          className="mt-[24px] grid shrink-0 grid-cols-4 gap-[24px] tall:grid-cols-2 tall:gap-[16px]"
        >
          <Award
            icon={<Fish />}
            title="En Yüksek Tek Seferlik Yatırım"
            who={awards.whale?.nickname}
            detail={awards.whale ? `${formatIC(awards.whale.amount)} $IC · ${nameOf.get(awards.whale.startup_id) ?? "?"}` : ""}
          />
          <Award icon={<Zap />} title="En Aktif Yatırımcı" who={awards.fastest_finger?.nickname} detail={awards.fastest_finger ? `${awards.fastest_finger.count} yatırım işlemi` : ""} />
          <Award
            icon={<Gift />}
            title="En Yüksek Toplam Yatırım"
            who={awards.most_generous?.nickname}
            detail={awards.most_generous ? `Toplam ${formatShort(awards.most_generous.amount)} $IC` : ""}
          />
          <Award
            icon={<HeartHandshake />}
            title="En Geniş Destekçi Tabanı"
            who={awards.crowd_favorite ? nameOf.get(awards.crowd_favorite.startup_id) : undefined}
            detail={awards.crowd_favorite ? `${awards.crowd_favorite.backers} farklı yatırımcı` : ""}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Award({ icon, title, who, detail }: { icon: React.ReactNode; title: string; who?: string; detail: string }) {
  return (
    <div className="flex items-center gap-[20px] rounded-[24px] border border-amber-400/20 bg-[linear-gradient(135deg,rgba(245,158,11,0.12),rgba(17,17,24,0.85)_55%)] px-[24px] py-[20px] [&_svg]:size-[36px]">
      <div className="grid size-[64px] shrink-0 place-items-center rounded-[16px] bg-amber-500/15 text-amber-300">{icon}</div>
      <div className="min-w-0">
        <p className="text-[17px] font-bold uppercase tracking-wider text-zinc-500">{title}</p>
        <p className="truncate font-display text-[30px] font-bold leading-tight">{splitAvatar(who ?? "—").name}</p>
        <p className="truncate text-[19px] text-zinc-400">{detail}</p>
      </div>
    </div>
  );
}
