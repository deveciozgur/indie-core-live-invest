import { describe, expect, it } from "vitest";
import { amountSchema, deviceTokenSchema, joinAlertSchema, nicknameSchema, startupInputSchema, tickerSchema } from "./validation";

describe("amountSchema", () => {
  it("pozitif tam sayıyı kabul eder", () => {
    expect(amountSchema.parse(1000)).toBe(1000);
  });

  it.each([0, -5, 1.5, Number.NaN, 1e13, "100"])("reddeder: %s", (v) => {
    expect(amountSchema.safeParse(v).success).toBe(false);
  });
});

describe("deviceTokenSchema", () => {
  it("UUID kabul eder, rastgele metni reddeder", () => {
    expect(deviceTokenSchema.safeParse("3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b").success).toBe(true);
    expect(deviceTokenSchema.safeParse("not-a-token").success).toBe(false);
    expect(deviceTokenSchema.safeParse("").success).toBe(false);
  });
});

describe("nicknameSchema", () => {
  it("temizlenmiş adı döner", () => {
    expect(nicknameSchema.parse("  🚀 Melek  ")).toBe("🚀 Melek");
  });

  it.each([
    ["boş", "   "],
    ["yalnızca emoji", "🚀🔥"],
    ["çok uzun", "a".repeat(33)],
    ["fazla emoji", "🚀🔥💎🦄🌟 Ali"],
    ["küfür", "amk"],
  ])("reddeder: %s", (_label, v) => {
    expect(nicknameSchema.safeParse(v).success).toBe(false);
  });
});

describe("startupInputSchema.logo_url", () => {
  const base = { name: "Test Girişim" };

  it("boş logo → null", () => {
    expect(startupInputSchema.parse({ ...base, logo_url: "" }).logo_url).toBeNull();
  });

  it("https kabul edilir", () => {
    expect(startupInputSchema.parse({ ...base, logo_url: "https://x.io/l.png" }).logo_url).toBe("https://x.io/l.png");
  });

  it.each(["http://x.io/l.png", "javascript:alert(1)", "data:image/png;base64,AAAA"])("reddeder: %s", (u) => {
    expect(startupInputSchema.safeParse({ ...base, logo_url: u }).success).toBe(false);
  });
});

describe("tickerSchema", () => {
  it("satır sonlarını tek boşluğa indirger", () => {
    expect(tickerSchema.parse("  Mola\n\n15 dk  ")).toBe("Mola 15 dk");
  });

  it("200 karakteri aşanı reddeder", () => {
    expect(tickerSchema.safeParse("x".repeat(201)).success).toBe(false);
  });
});

describe("joinAlertSchema", () => {
  it.each([1, 60, 10_000])("sınır içindeki tam sayıyı kabul eder: %s", (v) => {
    expect(joinAlertSchema.parse(v)).toBe(v);
  });

  it.each([0, -1, 10_001, 1.5, Number.NaN, "60", null])("reddeder: %s", (v) => {
    expect(joinAlertSchema.safeParse(v).success).toBe(false);
  });
});
