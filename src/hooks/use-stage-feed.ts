"use client";

import { useEffect, useRef, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import type { Investment } from "@/types/database";

/**
 * Sahne ekranı canlı yatırım akışı — imleçli yoklama + kuyruk + kısma.
 *
 * Realtime yerine yoklama (denetim bulgusu): Free planda Realtime 100 mesaj/sn ile
 * sınırlı; yoğun anda yatırım başına mesaj sınırı aşar. Sahne tek istemci olduğundan
 * POLL_MS'de bir "imleçten sonraki yatırımlar" sorgusu hem ucuz hem de doğal olarak toplu.
 *
 *   - İmleç = görülen en yeni created_at. created_at transaction BAŞLANGIÇ zamanıdır;
 *     daha erken başlayıp daha geç commit eden işlem kaçmasın diye OVERLAP_MS geri
 *     bakılır, tekrarlar kimlikle ayıklanır.
 *   - Kuyruktan saniyede en fazla ~3,5 balon çıkar; birikme tek özet balonuna katlanır.
 *   - Ekranda en fazla VISIBLE_LIMIT balon; görülen-kimlik kümesi SEEN_LIMIT ile sınırlı.
 */

const POLL_MS = 800;
const OVERLAP_MS = 1000;
const FETCH_LIMIT = 500;
const RELEASE_MS = 280; // ≈ 3,5 balon/sn
const BACKLOG_LIMIT = 12;
const VISIBLE_LIMIT = 9;
const SEEN_LIMIT = 2000;

export type FeedItem =
  | { kind: "investment"; key: string; investment: Investment }
  | { kind: "summary"; key: string; count: number; total: number };

export function useStageFeed({
  onRelease,
  revalidateKey,
}: {
  /** Balon ekrana çıktığında (ses için) */
  onRelease?: (item: FeedItem) => void;
  /**
   * Değişince (event_config.data_version: moderasyon, sıfırlama, liste düzenleme) ekrandaki
   * ve kuyruktaki balonlar veritabanından yeniden doğrulanır — bkz. revalidate().
   */
  revalidateKey?: number;
}) {
  const [items, setItems] = useState<FeedItem[]>([]);
  // revalidate() en güncel listeye erişebilsin diye ayna (render tetiklemez)
  const itemsRef = useRef<FeedItem[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const queue = useRef<Investment[]>([]);
  const releaseRef = useRef(onRelease);
  useEffect(() => {
    releaseRef.current = onRelease;
  }, [onRelease]);

  // Yoklama
  useEffect(() => {
    let sb;
    try {
      sb = getBrowserClient();
    } catch {
      return;
    }
    const client = sb;
    let disposed = false;
    let cursor: string | null = null; // görülen en yeni created_at (ISO)
    let seen = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    queue.current = [];

    const markSeen = (id: string) => {
      if (seen.size >= SEEN_LIMIT) seen = new Set([...seen].slice(-SEEN_LIMIT / 2));
      seen.add(id);
    };

    // Açılış: son birkaç yatırımı kısma olmadan göster
    const init = async () => {
      const { data, error } = await client.from("investments").select("*").order("created_at", { ascending: false }).limit(VISIBLE_LIMIT);
      if (disposed) return;
      // Hata → yeniden dene (aksi halde imleç "tüm zamanlar"a düşüp yüzlerce eski yatırımı akıtırdı)
      if (error) throw error;
      const rows = data ?? [];
      rows.forEach((r) => markSeen(r.id));
      cursor = rows[0]?.created_at ?? new Date(0).toISOString();
      setItems(rows.map((investment) => ({ kind: "investment", key: investment.id, investment })));
    };

    const poll = async () => {
      if (cursor === null) return;
      const since = new Date(Date.parse(cursor) - OVERLAP_MS).toISOString();
      const { data, error } = await client
        .from("investments")
        .select("*")
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .limit(FETCH_LIMIT);
      if (disposed || error || !data) return;
      for (const inv of data) {
        if (seen.has(inv.id)) continue;
        markSeen(inv.id);
        queue.current.push(inv);
        if (inv.created_at > cursor) cursor = inv.created_at;
      }
    };

    const tick = async () => {
      if (document.visibilityState === "visible") await poll().catch(() => {});
      if (!disposed) timer = setTimeout(() => void tick(), POLL_MS);
    };

    // Açılış sorgusu (ağ kesintisi vb.) başarısız olursa artan aralıkla yeniden dene;
    // eskiden reddedilen söz zinciri kırıyor ve sahne akışı sayfa yenilenene kadar ölü kalıyordu.
    const start = (attempt: number) => {
      init().then(
        () => {
          if (!disposed) timer = setTimeout(() => void tick(), POLL_MS);
        },
        () => {
          if (!disposed) timer = setTimeout(() => start(attempt + 1), Math.min(10_000, 1000 * 2 ** attempt));
        },
      );
    };
    start(0);

    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, []);

  /*
   * Hedefli yeniden doğrulama — moderasyon sonrası eski balon ANINDA düzelir.
   *  - Ad değiştiyse / engellendiyse ("Gizli Melek") balonun adı yerinde güncellenir
   *  - Yatırım silindiyse (engelle + geri al, etkinlik sıfırlama) balon kaldırılır
   *  - Kuyruktaki, henüz gösterilmemiş yatırımlar da aynı şekilde düzeltilir
   * Diğer balonlara dokunulmaz → yeniden animasyon yok. Yalnızca İSTENEN kimlikler
   * için karar verilir; istek sürerken eklenen yeni balonlar etkilenmez.
   */
  const seenVersion = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (revalidateKey === undefined) return;
    const first = seenVersion.current === undefined;
    seenVersion.current = revalidateKey;
    if (first) return;

    const ids = [
      ...itemsRef.current.flatMap((it) => (it.kind === "investment" ? [it.investment.id] : [])),
      ...queue.current.map((i) => i.id),
    ];
    if (ids.length === 0) return;

    let cancelled = false;
    void (async () => {
      let client;
      try {
        client = getBrowserClient();
      } catch {
        return;
      }
      const { data, error } = await client.from("investments").select("id, investor_nickname").in("id", ids);
      if (cancelled || error || !data) return;

      const asked = new Set(ids);
      const names = new Map(data.map((r) => [r.id, r.investor_nickname]));
      const keep = (id: string) => !asked.has(id) || names.has(id);
      const rename = (inv: Investment): Investment => {
        const n = names.get(inv.id);
        return n !== undefined && n !== inv.investor_nickname ? { ...inv, investor_nickname: n } : inv;
      };

      queue.current = queue.current.filter((i) => keep(i.id)).map(rename);
      setItems((prev) => {
        let changed = false;
        const next = prev.flatMap((it): FeedItem[] => {
          if (it.kind !== "investment") return [it];
          if (!keep(it.investment.id)) {
            changed = true;
            return [];
          }
          const inv = rename(it.investment);
          if (inv === it.investment) return [it];
          changed = true;
          return [{ ...it, investment: inv }];
        });
        return changed ? next : prev;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [revalidateKey]);

  // Kısmalı yayın döngüsü
  useEffect(() => {
    const timer = setInterval(() => {
      const q = queue.current;
      if (q.length === 0) return;

      let item: FeedItem;
      if (q.length > BACKLOG_LIMIT) {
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
