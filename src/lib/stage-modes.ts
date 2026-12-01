import { EyeOff, Lock, Mic, QrCode, Trophy, type LucideIcon } from "lucide-react";
import { INVESTABLE_MODES, type StageMode } from "@/types/database";

export interface StageModeMeta {
  mode: StageMode;
  label: string;
  /** Dar alanlar için kısa ad (admin telefon mod çubuğu) */
  short: string;
  description: string;
  icon: LucideIcon;
  /** Klavye kısayolu (admin) */
  hotkey: string;
}

/** Etkinlik akışındaki sırayla. */
export const STAGE_MODE_META: readonly StageModeMeta[] = [
  { mode: "LOBBY_QR", label: "QR Bekleme", short: "QR", description: "Dev QR + katılım akışı", icon: QrCode, hotkey: "1" },
  { mode: "PITCHING", label: "Canlı Sunum", short: "Sunum", description: "Sahnedeki girişim + yatırım akışı", icon: Mic, hotkey: "2" },
  { mode: "VOTING_LOCKED", label: "Oylama Kilitli", short: "Kilit", description: "Yatırımlar kapanır, hesaplanıyor", icon: Lock, hotkey: "3" },
  { mode: "LEADERBOARD_SUSPENSE", label: "Sonuçlar Gizli", short: "Gerilim", description: "Liste görünür, rakamlar ???", icon: EyeOff, hotkey: "4" },
  { mode: "LEADERBOARD_REVEAL", label: "Büyük Açıklama", short: "Açıklama", description: "Sıralama + konfeti", icon: Trophy, hotkey: "5" },
];

export function stageModeMeta(mode: StageMode): StageModeMeta {
  return STAGE_MODE_META.find((m) => m.mode === mode) ?? STAGE_MODE_META[0]!;
}

export function isInvestable(mode: StageMode): boolean {
  return INVESTABLE_MODES.includes(mode);
}
