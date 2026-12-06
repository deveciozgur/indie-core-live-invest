import { describe, expect, it } from "vitest";
import { compareRank, rankStartups } from "./ranking";

const s = (id: string, total_raised: number, pitch_order: number) => ({ id, total_raised, pitch_order });

describe("rankStartups", () => {
  it("toplam fona göre azalan sıralar", () => {
    const ranked = rankStartups([s("a", 100, 0), s("b", 300, 1), s("c", 200, 2)]);
    expect(ranked.map((x) => x.id)).toEqual(["b", "c", "a"]);
  });

  it("eşitlikte önce sunum sırası küçük olanı öne alır", () => {
    const ranked = rankStartups([s("late", 500, 5), s("early", 500, 1)]);
    expect(ranked.map((x) => x.id)).toEqual(["early", "late"]);
  });

  it("toplam ve sunum sırası eşitse kimliğe göre deterministik sıralar", () => {
    const a = rankStartups([s("b", 500, 1), s("a", 500, 1)]);
    const b = rankStartups([s("a", 500, 1), s("b", 500, 1)]);
    expect(a.map((x) => x.id)).toEqual(["a", "b"]);
    expect(b.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("girdi dizisini değiştirmez", () => {
    const input = [s("a", 1, 0), s("b", 2, 1)];
    rankStartups(input);
    expect(input.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("compareRank aynı öğe için 0 döner", () => {
    const x = s("a", 10, 0);
    expect(compareRank(x, x)).toBe(0);
  });
});
