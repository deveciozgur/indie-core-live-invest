import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const checkRateLimit = vi.fn();
vi.mock("@vercel/firewall", () => ({ checkRateLimit: (...args: unknown[]) => checkRateLimit(...args) }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "invest.gamedev.ist", "x-real-ip": "203.0.113.7" }),
}));

async function load() {
  vi.resetModules();
  return import("./join-rate-limit");
}

beforeEach(() => {
  checkRateLimit.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("isJoinRateLimited", () => {
  it("production dışında Firewall'a hiç sormaz ve katılıma izin verir", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { isJoinRateLimited } = await load();
    expect(await isJoinRateLimited()).toBe(false);
    expect(checkRateLimit).not.toHaveBeenCalled();
  });

  describe("production", () => {
    beforeEach(() => vi.stubEnv("NODE_ENV", "production"));

    it("'join' kimliğiyle ve istek başlıklarıyla sorar", async () => {
      checkRateLimit.mockResolvedValue({ rateLimited: false });
      const { isJoinRateLimited, JOIN_RATE_LIMIT_ID } = await load();
      expect(await isJoinRateLimited()).toBe(false);
      expect(JOIN_RATE_LIMIT_ID).toBe("join");
      const [id, opts] = checkRateLimit.mock.calls[0];
      expect(id).toBe("join");
      expect((opts.headers as Headers).get("x-real-ip")).toBe("203.0.113.7");
      expect(opts.timeout).toBeGreaterThan(0);
    });

    it("sınır aşıldıysa true döner", async () => {
      checkRateLimit.mockResolvedValue({ rateLimited: true });
      const { isJoinRateLimited } = await load();
      expect(await isJoinRateLimited()).toBe(true);
    });

    it("panelde kural tanımlı değilse (not-found) izin verir", async () => {
      checkRateLimit.mockResolvedValue({ rateLimited: false, error: "not-found" });
      const { isJoinRateLimited } = await load();
      expect(await isJoinRateLimited()).toBe(false);
    });

    it("zaman aşımı / ağ hatasında izin verir (fail-open)", async () => {
      checkRateLimit.mockRejectedValue(new Error("TimeoutError"));
      const { isJoinRateLimited } = await load();
      expect(await isJoinRateLimited()).toBe(false);
    });

    it("admin girişi ayrı kimlikle (admin-login) kontrol edilir", async () => {
      checkRateLimit.mockResolvedValue({ rateLimited: true });
      const { isAdminLoginRateLimited } = await load();
      expect(await isAdminLoginRateLimited()).toBe(true);
      expect(checkRateLimit.mock.calls.at(-1)?.[0]).toBe("admin-login");
    });
  });
});
