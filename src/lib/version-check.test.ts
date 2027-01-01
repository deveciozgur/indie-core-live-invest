import { describe, expect, it } from "vitest";
import { canReloadNow, claimReload, isDifferentBuild, MAX_RELOADS_PER_SESSION, RELOAD_MIN_GAP_MS } from "./version-check";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    dump: () => Object.fromEntries(data),
  };
}

describe("isDifferentBuild", () => {
  it("yalnızca iki kimlik de biliniyor ve farklıysa doğrudur", () => {
    expect(isDifferentBuild("a1", "b2")).toBe(true);
    expect(isDifferentBuild("a1", "a1")).toBe(false);
  });

  it.each([
    ["", "b2"],
    ["a1", ""],
    ["a1", undefined],
    ["a1", null],
    ["a1", 42],
    ["a1", { build: "b2" }],
  ])("bilinmeyen ya da bozuk kimlikte yenilemeye yol açmaz: %j / %j", (current, remote) => {
    expect(isDifferentBuild(current, remote)).toBe(false);
  });
});

describe("canReloadNow", () => {
  const ok = { screenAllows: true, visible: true, typing: false, idleForMs: 10_000 };

  it("tüm koşullar sağlanınca izin verir", () => {
    expect(canReloadNow(ok, 10_000)).toBe(true);
  });

  it.each([
    ["bekleyen yatırım / sahne modu izin vermiyor", { screenAllows: false }],
    ["sekme arka planda", { visible: false }],
    ["bir alana yazılıyor", { typing: true }],
    ["az önce dokunuldu", { idleForMs: 9_999 }],
  ])("izin vermez: %s", (_label, patch) => {
    expect(canReloadNow({ ...ok, ...patch }, 10_000)).toBe(false);
  });
});

describe("claimReload (döngü koruması)", () => {
  const T0 = 1_800_000_000_000;

  it("depolama yoksa hiç yenilemez", () => {
    expect(claimReload(null, T0)).toBe(false);
    expect(claimReload(undefined, T0)).toBe(false);
  });

  it("ilk yenilemeye izin verir ve kaydeder; 10 dakika dolmadan ikinciye izin vermez", () => {
    const s = memoryStorage();
    expect(claimReload(s, T0)).toBe(true);
    expect(claimReload(s, T0 + RELOAD_MIN_GAP_MS - 1)).toBe(false);
    expect(claimReload(s, T0 + RELOAD_MIN_GAP_MS)).toBe(true);
  });

  it("oturum başına en fazla üç yenileme", () => {
    const s = memoryStorage();
    for (let i = 0; i < MAX_RELOADS_PER_SESSION; i++) expect(claimReload(s, T0 + i * RELOAD_MIN_GAP_MS)).toBe(true);
    expect(claimReload(s, T0 + 100 * RELOAD_MIN_GAP_MS)).toBe(false);
  });

  it("bozuk kayıt ya da hata veren depolama yenilemeyi engeller ya da sıfırdan başlatır, asla çökmez", () => {
    expect(claimReload(memoryStorage({ ic_version_reload: "{bozuk" }), T0)).toBe(false);
    expect(claimReload(memoryStorage({ ic_version_reload: '"metin"' }), T0)).toBe(true);
    const throwing = {
      getItem: () => {
        throw new Error("erişim yok");
      },
      setItem: () => {},
    };
    expect(claimReload(throwing, T0)).toBe(false);
  });
});
