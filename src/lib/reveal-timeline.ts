/**
 * Büyük açıklama (LEADERBOARD_REVEAL) zaman çizelgesi — sahne ve telefon aynı kaynaktan okur.
 * Telefondaki yatırımcı kartı, şampiyonu sahneden ÖNCE ele vermesin diye bu süreyi bekler.
 *
 *   ROW_START       → 4. ve sonrası: listede alttan üste birer birer (ROW_GAP aralıkla)
 *   + DRUMROLL      → davul, kürsü "?" ile bekler
 *   3. → 2. → 1.    → PODIUM_GAPS aralıklarıyla kürsüye yükselir
 *   + AWARDS_DELAY  → yan istatistikler (ödüller)
 */
export const ROW_START = 1400;
export const ROW_GAP = 1100;
export const DRUMROLL = 1800;
export const PODIUM_GAPS = [0, 2800, 3600] as const; // 3., 2., 1. arası
export const AWARDS_DELAY = 3200;

/** Açıklama başladıktan kaç ms sonra şampiyon ve ödüller ekranda olur. */
export function revealTimeline(startupCount: number): { championMs: number; awardsMs: number } {
  const podiumCount = Math.min(3, startupCount);
  const restCount = Math.max(0, startupCount - 3);
  let t = ROW_START + restCount * ROW_GAP;
  t += DRUMROLL - ROW_GAP;
  for (let k = 0; k < podiumCount; k++) t += PODIUM_GAPS[Math.min(k, 2)]!;
  return { championMs: t, awardsMs: t + AWARDS_DELAY };
}
