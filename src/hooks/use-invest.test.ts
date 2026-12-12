// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InvestorSession } from "@/server/actions/investor";
import type { EventConfig } from "@/types/database";

const investAction = vi.fn();
const toastError = vi.fn();
const reloadIfStaleDeploy = vi.fn<(e: unknown) => boolean>(() => false);
const requestEventRefresh = vi.fn();

vi.mock("@/server/actions/investor", () => ({ invest: (...a: unknown[]) => investAction(...a) }));
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: (...a: unknown[]) => toastError(...a) } }));
vi.mock("@/lib/deploy-skew", () => ({ reloadIfStaleDeploy: (e: unknown) => reloadIfStaleDeploy(e) }));
vi.mock("@/hooks/use-event-sync", () => ({ requestEventRefresh: () => requestEventRefresh() }));

const { useInvest } = await import("./use-invest");
const { useEventStore } = await import("@/stores/event-store");
const { useInvestorStore, selectBalance } = await import("@/stores/investor-store");

const SID = "11111111-1111-4111-8111-111111111111";
const ok = (remaining: number, invested: number) => ({
  ok: true,
  data: { remaining_budget: remaining, total_invested: invested, startup_total: invested, investment_id: "x" },
});

function setup() {
  const refresh = vi.fn(async () => {});
  const { result } = renderHook(() => useInvest({ getToken: () => "token-123456789012345678901234", refresh }));
  return { invest: result.current, refresh };
}

/** Yatırımı başlatır ve arka plandaki async akışın (tekrarlar dahil) bitmesini bekler. */
async function fire(invest: ReturnType<typeof setup>["invest"], amount = 100_000) {
  let started = false;
  await act(async () => {
    started = invest(SID, amount, `k${Math.random()}`);
    await vi.advanceTimersByTimeAsync(5_000);
  });
  return started;
}

beforeEach(() => {
  vi.useFakeTimers();
  investAction.mockReset();
  toastError.mockReset();
  reloadIfStaleDeploy.mockReset().mockReturnValue(false);
  requestEventRefresh.mockReset();
  useEventStore
    .getState()
    .setConfig({ id: 1, stage_mode: "PITCHING", investment_scope: "ALL_STARTUPS", active_startup_id: null } as unknown as EventConfig, {
      force: true,
    });
  useInvestorStore.getState().applySession({
    investor: { nickname: "😇 Ada", is_banned: false, remaining_budget: 1_000_000, total_invested: 0 },
    portfolio: [],
    investmentCount: 0,
  } as unknown as InvestorSession);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useInvest", () => {
  it("başarıda istek kimliğini gönderir ve iyimser kaydı onaylar", async () => {
    investAction.mockResolvedValue(ok(900_000, 100_000));
    const { invest } = setup();
    expect(await fire(invest)).toBe(true);
    expect(investAction).toHaveBeenCalledTimes(1);
    const [, sid, amount, requestId] = investAction.mock.calls[0]!;
    expect([sid, amount]).toEqual([SID, 100_000]);
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(useInvestorStore.getState().pending).toEqual([]);
    expect(selectBalance(useInvestorStore.getState())).toBe(900_000);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("bağlantı hatasında AYNI kimlikle bir kez tekrar dener", async () => {
    investAction.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(ok(900_000, 100_000));
    const { invest } = setup();
    await fire(invest);
    expect(investAction).toHaveBeenCalledTimes(2);
    expect(investAction.mock.calls[1]![3]).toBe(investAction.mock.calls[0]![3]);
    expect(selectBalance(useInvestorStore.getState())).toBe(900_000);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("iki bağlantı hatasından sonra geri alır, uyarır ve gerçek bakiyeyi çeker", async () => {
    investAction.mockRejectedValue(new TypeError("fetch failed"));
    const { invest, refresh } = setup();
    await fire(invest);
    expect(investAction).toHaveBeenCalledTimes(2);
    expect(useInvestorStore.getState().pending).toEqual([]);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(String(toastError.mock.calls[0]![0])).toContain("Bağlantı sorunu");
    expect(refresh).toHaveBeenCalled();
  });

  it("RATE_LIMITED bir kez tekrar edilir", async () => {
    investAction.mockResolvedValueOnce({ ok: false, error: "RATE_LIMITED" }).mockResolvedValueOnce(ok(900_000, 100_000));
    const { invest } = setup();
    await fire(invest);
    expect(investAction).toHaveBeenCalledTimes(2);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("kural hatası (VOTING_CLOSED) tekrar edilmez, kayıt geri alınır", async () => {
    investAction.mockResolvedValue({ ok: false, error: "VOTING_CLOSED" });
    const { invest } = setup();
    await fire(invest);
    expect(investAction).toHaveBeenCalledTimes(1);
    expect(useInvestorStore.getState().pending).toEqual([]);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(requestEventRefresh).toHaveBeenCalled();
  });

  it("eski deploy hatasında tekrar denemez (sayfa yenilenir)", async () => {
    investAction.mockRejectedValue(new Error("UnrecognizedActionError"));
    reloadIfStaleDeploy.mockReturnValue(true);
    const { invest } = setup();
    await fire(invest);
    expect(investAction).toHaveBeenCalledTimes(1);
    expect(useInvestorStore.getState().pending).toEqual([]);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("bakiye yetersizse sunucuya hiç gitmez", async () => {
    const { invest } = setup();
    expect(await fire(invest, 2_000_000)).toBe(false);
    expect(investAction).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledTimes(1);
  });
});
