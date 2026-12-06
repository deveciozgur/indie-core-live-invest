import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* next/headers'ı bellekteki bir cookie kavanozuyla taklit et */
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }),
}));

const SECRET = "test-secret-key-0123456789abcdef";
const COOKIE = "ic_admin"; // test ortamı production değil

async function load() {
  vi.resetModules(); // react `cache` ve giriş sayacı her testte sıfırlansın
  return import("./admin-session");
}

beforeEach(() => {
  jar.clear();
  vi.stubEnv("ADMIN_SECRET_KEY", SECRET);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("isValidAdminSecret", () => {
  it("doğru anahtarı kabul eder, yanlışı reddeder", async () => {
    const m = await load();
    expect(m.isValidAdminSecret(SECRET)).toBe(true);
    expect(m.isValidAdminSecret(SECRET + "x")).toBe(false);
    expect(m.isValidAdminSecret("")).toBe(false);
  });

  it("kısa anahtarla yapılandırma hatası fırlatır", async () => {
    vi.stubEnv("ADMIN_SECRET_KEY", "short");
    const m = await load();
    expect(() => m.isValidAdminSecret("short")).toThrow(m.AdminConfigError);
  });
});

describe("admin oturumu", () => {
  it("oluşturulan oturum doğrulanır, çıkışta düşer", async () => {
    const m = await load();
    expect(await m.verifyAdminSession()).toBe(false);
    await m.createAdminSession();
    expect(jar.has(COOKIE)).toBe(true);
    expect(await (await load()).verifyAdminSession()).toBe(true);
    await m.destroyAdminSession();
    expect(await (await load()).verifyAdminSession()).toBe(false);
  });

  it("imzası bozulmuş token reddedilir", async () => {
    const m = await load();
    await m.createAdminSession();
    const [body, sig] = jar.get(COOKIE)!.split(".");
    // payload'ı değiştir (süreyi uzat), eski imzayı koru
    const p = JSON.parse(Buffer.from(body!, "base64url").toString());
    p.exp += 10_000;
    jar.set(COOKIE, `${Buffer.from(JSON.stringify(p)).toString("base64url")}.${sig}`);
    expect(await (await load()).verifyAdminSession()).toBe(false);
  });

  it("biçimsiz token reddedilir", async () => {
    for (const t of ["", "abc", "a.b.c", "....."]) {
      jar.set(COOKIE, t);
      expect(await (await load()).verifyAdminSession()).toBe(false);
    }
  });

  it("süresi dolan oturum reddedilir", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:00:00Z"));
    const m = await load();
    await m.createAdminSession();
    vi.setSystemTime(new Date("2026-01-02T03:00:00Z")); // +17 saat (TTL 16 saat)
    expect(await (await load()).verifyAdminSession()).toBe(false);
  });

  it("ADMIN_SECRET_KEY değişirse eski oturumlar düşer", async () => {
    await (await load()).createAdminSession();
    vi.stubEnv("ADMIN_SECRET_KEY", "another-secret-key-fedcba9876543210");
    expect(await (await load()).verifyAdminSession()).toBe(false);
  });
});

describe("giriş denemesi freni", () => {
  it("5 başarısız denemeden sonra kilitlenir, temizlenince açılır", async () => {
    const m = await load();
    for (let i = 0; i < 4; i++) await m.recordFailedLogin();
    expect(await m.isLoginLocked()).toBe(false);
    await m.recordFailedLogin();
    expect(await m.isLoginLocked()).toBe(true);
    await m.clearFailedLogins();
    expect(await m.isLoginLocked()).toBe(false);
  });
});
