"use client";

import { useEffect, useRef, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import type { Investment } from "@/types/database";

/**
 * Sahne ekranı canlı yatırım akışı — kuyruk + kısma.
 *
 * 400 kişi aynı saniyede yatırım yaptığında Realtime saniyede yüzlerce INSERT
 * olayı getirebilir. Her birini DOM'a basmak LED ekranı kilitler ve okunamaz.
 * Bu yüzden:
 *   - Gelen olaylar bir kuyruğa alınır (render tetiklemez).
 *   - Kuyruktan saniyede en fazla ~3,5 balon ekrana çıkar (RELEASE_MS).
 *   - Kuyruk BACKLOG_LIMIT'i aşarsa eskiler tek bir "+N yatırım daha" özet
 *     balonuna katlanır → ekran hep güncel kalır, gecikme birikmez.
 *   - Ekranda en fazla VISIBLE_LIMIT balon tutulur.
 */

const RELEASE_MS = 280; // ≈ 3,5 balon/sn
const BACKLOG_LIMIT = 12;
const VISIBLE_LIMIT = 9;
/** Görülen yatırım kimlikleri (ilk yükleme ↔ realtime çakışmasını ayıklamak için); sınırlı boyut. */
const SEEN_LIMIT = 2000;

export type FeedItem =
  | { kind: "investment"; key: string; investment: Investment }
  | { kind: "summary"; key: string; count: number; total: number };

export function useStageFeed({
  onRelease,
  resetKey,
}: {
  /** Balon ekrana çıktığında (ses için) */
  onRelease?: (item: FeedItem) => void;
  /** Değişince akış sıfırlanır (admin sıfırlaması → data_version) */
  resetKey?: number;
}) {
  const [items, setItems] = useState<FeedItem[]>([]);
  const queue = useRef<Investment[]>([]);
  // İlk yüklemede çekilen kayıtlar Realtime'dan bir kez daha gelebilir. Aynı React key'i
  // iki kez listeye girerse React düğümleri temizleyemez ve DOM büyür → kimlikle ayıkla.
  const seen = useRef(new Set<string>());
  const markSeen = (id: string) => {
    if (seen.current.size >= SEEN_LIMIT) seen.current = new Set([...seen.current].slice(-SEEN_LIMIT / 2));
    seen.current.add(id);
  };
  const releaseRef = useRef(onRelease);
  useEffect(() => {
    releaseRef.current = onRelease;
  }, [onRelease]);

  // Realtime aboneliği
  useEffect(() => {
    let sb;
    try {
      sb = getBrowserClient();
    } catch {
      return;
    }
    const client = sb;
    let disposed = false;
    queue.current = [];
    seen.current = new Set();

    // Açılışta son birkaç yatırımı doğrudan göster (kısma olmadan)
    void client
      .from("investments")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(VISIBLE_LIMIT)
      .then(({ data }) => {
        if (disposed || !data) return;
        data.forEach((i) => markSeen(i.id));
        setItems(data.map((investment) => ({ kind: "investment", key: investment.id, investment })));
      });

    const channel = client
      .channel(`stage-feed-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "investments" }, (payload) => {
        const inv = payload.new as Investment;
        if (seen.current.has(inv.id)) return;
        markSeen(inv.id);
        queue.current.push(inv);
      })
      .subscribe();

    return () => {
      disposed = true;
      void client.removeChannel(channel);
    };
  }, [resetKey]);

  // Kısmalı yayın döngüsü
  useEffect(() => {
    const timer = setInterval(() => {
      const q = queue.current;
      if (q.length === 0) return;

      let item: FeedItem;
      if (q.length > BACKLOG_LIMIT) {
        // Birikmeyi özetle: en yeni BACKLOG_LIMIT/2 hariç hepsini tek balona katla
        const folded = q.splice(0, q.length - Math.floor(BACKLOG_LIMIT / 2));
        const total = folded.reduce((sum, i) => sum + i.amount, 0);
        item = { kind: "summary", key: `sum-${folded[0]!.id}`, count: folded.length, total };
      } else {
        const investment = q.shift()!;
        item = { kind: "investment", key: investment.id, investment };
      }

      setItems((prev) => [item, ...prev.filter((p) => p.key !== item.key)].slice(0, VISIBLE_LIMIT));
      releaseRef.current?.(item);
    }, RELEASE_MS);

    return () => clearInterval(timer);
  }, []);

  return items;
}
