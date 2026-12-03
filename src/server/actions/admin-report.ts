"use server";

import { getServiceClient } from "@/lib/supabase/admin";
import type { ActionResult } from "@/lib/action-result";
import { runAdmin, unwrap } from "./_runner";

/**
 * Etkinlik raporu (CSV). Excel'in Türkçe yerel ayarında doğrudan açılsın diye:
 *  - alan ayırıcı ";" (TR Excel liste ayırıcısı), satır sonu CRLF
 *  - UTF-8 BOM'u istemci ekler (dosya indirirken)
 *  - tutarlar binlik ayırıcısız tam sayı, tarihler İstanbul saatiyle "YYYY-AA-GG SS:DD:ss"
 * Tek dosyada üç bölüm: özet, Community Choice sıralaması, tüm yatırım hareketleri.
 */

const PAGE = 1000;
const MAX_ROWS = 200_000; // güvenlik sınırı (tek etkinlik için fazlasıyla yeterli)

const TZ_FMT = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});
const fmtDate = (iso: string) => TZ_FMT.format(new Date(iso));

/** RFC 4180 + Excel formül enjeksiyonuna karşı (=,+,-,@ ile başlayan metinler) koruma */
function cell(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "Evet" : "Hayır";
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const row = (...cols: Parameters<typeof cell>[0][]) => cols.map(cell).join(";");

export interface EventReport {
  filename: string;
  csv: string;
  investmentCount: number;
}

export async function exportEventReport(): Promise<ActionResult<EventReport>> {
  return runAdmin(async () => {
    const sb = getServiceClient();

    const [startups, investors] = await Promise.all([
      sb.from("startups").select("id, name, founders, pitch_order, total_raised").order("pitch_order").then(unwrap),
      sb.from("investors").select("id, nickname, is_banned, total_invested, remaining_budget").then(unwrap),
    ]);

    // Tüm yatırımlar, sayfalı (PostgREST tek istekte en fazla ~1000 satır döner)
    const investments: { id: string; investor_id: string; startup_id: string; investor_nickname: string; amount: number; created_at: string }[] = [];
    for (let from = 0; from < MAX_ROWS; from += PAGE) {
      const page = unwrap(
        await sb
          .from("investments")
          .select("id, investor_id, startup_id, investor_nickname, amount, created_at")
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + PAGE - 1),
      );
      investments.push(...page);
      if (page.length < PAGE) break;
    }

    const startupName = new Map(startups.map((s) => [s.id, s.name]));
    const investorById = new Map(investors.map((i) => [i.id, i]));

    // Girişim bazında yatırımcı sayısı ve işlem adedi
    const backers = new Map<string, Set<string>>();
    const txCount = new Map<string, number>();
    for (const inv of investments) {
      if (!backers.has(inv.startup_id)) backers.set(inv.startup_id, new Set());
      backers.get(inv.startup_id)!.add(inv.investor_id);
      txCount.set(inv.startup_id, (txCount.get(inv.startup_id) ?? 0) + 1);
    }

    const ranked = [...startups].sort((a, b) => b.total_raised - a.total_raised || a.pitch_order - b.pitch_order);
    const totalRaised = startups.reduce((sum, s) => sum + s.total_raised, 0);
    const now = new Date();

    const lines: string[] = [];
    lines.push(row("Indie Core Live Invest — Etkinlik Raporu"));
    lines.push(row("Oluşturulma", fmtDate(now.toISOString())));
    lines.push(row("Katılımcı yatırımcı", investors.length));
    lines.push(row("Engellenen yatırımcı", investors.filter((i) => i.is_banned).length));
    lines.push(row("Yatırım işlemi", investments.length));
    lines.push(row("Toplam yatırım ($IC)", totalRaised));
    lines.push("");

    lines.push(row("COMMUNITY CHOICE SIRALAMASI"));
    lines.push(row("Sıra", "Girişim", "Kurucular", "Sunum sırası", "Toplanan fon ($IC)", "Pay (%)", "Yatırımcı sayısı", "İşlem adedi"));
    ranked.forEach((s, i) => {
      const share = totalRaised > 0 ? Math.round((s.total_raised / totalRaised) * 1000) / 10 : 0;
      lines.push(
        row(
          i + 1,
          s.name,
          s.founders ?? "",
          s.pitch_order,
          s.total_raised,
          String(share).replace(".", ","), // TR Excel ondalık virgül
          backers.get(s.id)?.size ?? 0,
          txCount.get(s.id) ?? 0,
        ),
      );
    });
    lines.push("");

    lines.push(row("YATIRIM HAREKETLERİ"));
    lines.push(row("Zaman", "Yatırımcı", "Engelli", "Girişim", "Tutar ($IC)", "İşlem kimliği"));
    for (const inv of investments) {
      const investor = investorById.get(inv.investor_id);
      lines.push(
        row(
          fmtDate(inv.created_at),
          investor?.nickname ?? inv.investor_nickname,
          investor?.is_banned ?? false,
          startupName.get(inv.startup_id) ?? "(silinmiş girişim)",
          inv.amount,
          inv.id,
        ),
      );
    }

    const stamp = TZ_FMT.format(now).replace(/[: ]/g, "-");
    return { filename: `indie-core-rapor-${stamp}.csv`, csv: lines.join("\r\n") + "\r\n", investmentCount: investments.length };
  });
}
