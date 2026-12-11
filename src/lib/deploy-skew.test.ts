import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { reloadIfStaleDeploy } from "./deploy-skew";

const reload = vi.fn();
let store: Map<string, string>;

beforeEach(() => {
  reload.mockReset();
  store = new Map();
  vi.stubGlobal("window", { location: { reload } });
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const skew = () => new UnrecognizedActionError('Server Action "abc" was not found on the server.');

describe("reloadIfStaleDeploy", () => {
  it("sürüm kayması olmayan hatalarda hiçbir şey yapmaz", () => {
    expect(reloadIfStaleDeploy(new Error("network"))).toBe(false);
    expect(reloadIfStaleDeploy(undefined)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("sürüm kaymasında sayfayı bir kez yeniler", () => {
    expect(reloadIfStaleDeploy(skew())).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("60 sn içinde ikinci kez yenilemez (döngü koruması), sonra yine yeniler", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    expect(reloadIfStaleDeploy(skew())).toBe(true);
    vi.setSystemTime(1_000_000 + 30_000);
    expect(reloadIfStaleDeploy(skew())).toBe(false);
    vi.setSystemTime(1_000_000 + 61_000);
    expect(reloadIfStaleDeploy(skew())).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("sessionStorage kullanılamıyorsa yenilemez (sonsuz döngü riski)", () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {},
    });
    expect(reloadIfStaleDeploy(skew())).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
