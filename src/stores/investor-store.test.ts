import { beforeEach, describe, expect, it } from "vitest";
import type { InvestorSession } from "@/server/actions/investor";
import { selectBalance, selectStartupHolding, selectTotalInvested, useInvestorStore } from "./investor-store";

const get = () => useInvestorStore.getState();

function session(over: Partial<InvestorSession["investor"]> = {}, portfolio: InvestorSession["portfolio"] = []): InvestorSession {
  return {
    investor: { nickname: "😇 Ada", is_banned: false, remaining_budget: 1_000_000, total_invested: 0, ...over },
    portfolio,
    investmentCount: portfolio.length,
  } as unknown as InvestorSession;
}

beforeEach(() => {
  get().applySession(null);
});

describe("investor-store iyimser defter", () => {
  it("bekleyen yatırımlar ekrandaki bakiyeden düşer, onayda sunucu değeri esas alınır", () => {
    get().applySession(session());
    get().addPending({ id: "a", startupId: "s1", amount: 100_000 });
    get().addPending({ id: "b", startupId: "s2", amount: 50_000 });
    expect(selectBalance(get())).toBe(850_000);
    expect(selectTotalInvested(get())).toBe(150_000);

    get().confirmPending("a", { remaining_budget: 900_000, total_invested: 100_000 });
    expect(get().pending.map((p) => p.id)).toEqual(["b"]);
    expect(selectBalance(get())).toBe(850_000);
    expect(selectStartupHolding("s1")(get())).toBe(100_000);
    expect(get().investmentCount).toBe(1);
  });

  it("hata yalnızca ilgili kaydı geri alır", () => {
    get().applySession(session());
    get().addPending({ id: "a", startupId: "s1", amount: 100_000 });
    get().addPending({ id: "b", startupId: "s1", amount: 200_000 });
    get().rollbackPending("a");
    expect(selectBalance(get())).toBe(800_000);
    expect(selectStartupHolding("s1")(get())).toBe(200_000);
  });

  it("bilinmeyen id ile onay durumu değiştirmez", () => {
    get().applySession(session());
    get().confirmPending("yok", { remaining_budget: 1, total_invested: 1 });
    expect(get().confirmedBalance).toBe(1_000_000);
  });

  it("bekleyen işlem varken oturum yenilemesi bakiyeyi ezmez (çift sayım yok)", () => {
    get().applySession(session());
    get().addPending({ id: "a", startupId: "s1", amount: 100_000 });
    // Sunucu görüntüsü bekleyen işlemi zaten içeriyor olabilir
    get().applySession(session({ remaining_budget: 900_000, total_invested: 100_000, is_banned: true }));
    expect(get().confirmedBalance).toBe(1_000_000);
    expect(selectBalance(get())).toBe(900_000);
    expect(get().isBanned).toBe(true); // kimlik yine de güncellenir
  });

  it("bekleyen işlem yokken oturum sunucu durumunu birebir uygular", () => {
    get().applySession(session({ remaining_budget: 700_000, total_invested: 300_000 }, [{ startup_id: "s1", amount: 300_000 }] as never));
    expect(selectBalance(get())).toBe(700_000);
    expect(selectStartupHolding("s1")(get())).toBe(300_000);
  });

  it("oturum yoksa anonim duruma döner ve defteri temizler", () => {
    get().applySession(session());
    get().addPending({ id: "a", startupId: "s1", amount: 1 });
    get().applySession(null);
    expect(get().status).toBe("anonymous");
    expect(get().pending).toEqual([]);
  });
});
