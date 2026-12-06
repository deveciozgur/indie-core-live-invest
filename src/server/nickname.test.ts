import { describe, expect, it } from "vitest";
import { emojiCount, isOffensive, sanitizeNickname } from "./nickname";

describe("sanitizeNickname", () => {
  it("baştaki/sondaki boşlukları kırpar, iç boşlukları teke indirir", () => {
    expect(sanitizeNickname("  Ayşe   Yılmaz \n ")).toBe("Ayşe Yılmaz");
  });

  it("yön çeviren (RTL override) ve sıfır genişlikli karakterleri siler", () => {
    expect(sanitizeNickname("abc‮def")).toBe("abcdef");
    expect(sanitizeNickname("a​b")).toBe("ab");
  });

  it("emoji birleştiricisini (ZWJ) korur", () => {
    const family = "👨‍👩‍👧";
    expect(sanitizeNickname(`${family} Ali`)).toBe(`${family} Ali`);
  });

  it("Zalgo metnini harf başına en fazla 2 işarete indirir", () => {
    const zalgo = "á̂̃̄";
    const out = sanitizeNickname(zalgo).normalize("NFD");
    expect(out.match(/\p{M}/gu)?.length).toBe(2);
  });

  it("Türkçe harfleri bozmaz", () => {
    expect(sanitizeNickname("Çağrı Şükrü Öğün İnce")).toBe("Çağrı Şükrü Öğün İnce");
  });
});

describe("isOffensive", () => {
  it.each(["amk", "Orospu çocuğu", "f.u.c.k", "o r o s p u", "Siktir", "göt", "sh1t"])("engeller: %s", (n) => {
    expect(isOffensive(n)).toBe(true);
  });

  it.each(["Sıkı Yatırımcı", "Got Talent", "Ashita", "Mert", "Pic Studio", "Ayşe K."])("izin verir: %s", (n) => {
    expect(isOffensive(n)).toBe(false);
  });
});

describe("emojiCount", () => {
  it("emoji sayısını döner", () => {
    expect(emojiCount("🚀🔥 Ali")).toBe(2);
    expect(emojiCount("Ali")).toBe(0);
  });
});
