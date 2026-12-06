import { describe, expect, it } from "vitest";
import { AWARDS_DELAY, DRUMROLL, PODIUM_GAPS, revealTimeline, ROW_GAP, ROW_START } from "./reveal-timeline";

const PODIUM_TOTAL = PODIUM_GAPS.reduce<number>((a, b) => a + b, 0);

describe("revealTimeline", () => {
  it("3 girişimde liste satırı yok; davul + kürsü", () => {
    const { championMs, awardsMs } = revealTimeline(3);
    expect(championMs).toBe(ROW_START + DRUMROLL - ROW_GAP + PODIUM_TOTAL);
    expect(awardsMs).toBe(championMs + AWARDS_DELAY);
  });

  it("her ek girişim şampiyonu bir satır aralığı geciktirir", () => {
    expect(revealTimeline(8).championMs - revealTimeline(7).championMs).toBe(ROW_GAP);
  });

  it("girişim sayısı arttıkça süre asla azalmaz", () => {
    let prev = -1;
    for (let n = 0; n <= 30; n++) {
      const { championMs } = revealTimeline(n);
      expect(championMs).toBeGreaterThanOrEqual(prev);
      prev = championMs;
    }
  });

  it("ödüller her zaman şampiyondan sonra gelir", () => {
    for (const n of [0, 1, 2, 3, 10]) {
      const { championMs, awardsMs } = revealTimeline(n);
      expect(awardsMs).toBeGreaterThan(championMs);
    }
  });
});
