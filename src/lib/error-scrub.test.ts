import { describe, expect, it } from "vitest";
import { MAX_MESSAGE, MAX_STACK, scrubError, scrubRoute, scrubStack, scrubText } from "./error-scrub";

describe("scrubText", () => {
  it("kimlik, e-posta, cihaz anahtarı ve anahtar benzeri dizileri maskeler", () => {
    const out = scrubText(
      "Yatırımcı 3f2a1b4c-1111-4222-8333-444455556666 (ayse@example.com) v1:9f86d081884c7d659a2feaa0c55ad015 eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 bulunamadı",
      MAX_MESSAGE,
    );
    expect(out).toBe("Yatırımcı [kimlik] ([e-posta]) [cihaz] [gizli] bulunamadı");
  });

  it.each([
    ["Tutar 250000 geçersiz", "Tutar [sayı] geçersiz"],
    ["Bakiye 1.000.000 $IC", "Bakiye [sayı] $IC"],
    ["kalan 850,000", "kalan [sayı]"],
    ["port 3100", "port [sayı]"],
  ])("yatırım tutarı olabilecek uzun sayıları maskeler: %s", (input, expected) => {
    expect(scrubText(input, MAX_MESSAGE)).toBe(expected);
  });

  it("kısa sayılara ve satır numaralarına dokunmaz", () => {
    expect(scrubText("TypeError at line 42:7 (HTTP 500)", MAX_MESSAGE)).toBe("TypeError at line 42:7 (HTTP 500)");
  });

  it("adres sorgularını atar", () => {
    expect(scrubText("GET /api/x?token=abc&nick=Ayşe başarısız", MAX_MESSAGE)).toBe("GET /api/x başarısız");
  });

  it("uzun metni keser, metin olmayan girdiyi boşa çevirir", () => {
    expect(scrubText("a".repeat(20) + " " + "b ".repeat(400), MAX_MESSAGE)).toHaveLength(MAX_MESSAGE);
    expect(scrubText({ secret: "x" }, MAX_MESSAGE)).toBe("");
    expect(scrubText(undefined, MAX_MESSAGE)).toBe("");
  });
});

describe("scrubStack", () => {
  it("ilk satırları tutar, alan adını ve mutlak yolları kısaltır", () => {
    const stack = [
      "Error: boom",
      "    at render (https://invest.gamedev.ist/_next/static/chunks/app.js:10:5)",
      "    at run (C:\\Users\\ayse\\proje\\node_modules\\react\\index.js:3:1)",
      ...Array.from({ length: 20 }, (_, i) => `    at f${i} (x.js:1:1)`),
    ].join("\n");
    const out = scrubStack(stack);
    expect(out).toContain("Error: boom");
    expect(out).toContain("/_next/static/chunks/app.js:10:5");
    expect(out).not.toContain("invest.gamedev.ist");
    expect(out).not.toContain("ayse");
    expect(out).not.toContain("f7");
    expect(out.length).toBeLessThanOrEqual(MAX_STACK);
  });

  it("yığın yoksa boş döner", () => {
    expect(scrubStack(undefined)).toBe("");
  });
});

describe("scrubRoute / scrubError", () => {
  it("yalnızca yolu tutar", () => {
    expect(scrubRoute("/invest?nick=Ayşe#x")).toBe("/invest");
    expect(scrubRoute("stage")).toBe("/stage");
    expect(scrubRoute(null)).toBe("");
  });

  it("mesaj boşsa hiçbir şey döndürmez", () => {
    expect(scrubError({ message: "   " })).toBeNull();
    expect(scrubError({ message: "Error: x", route: "/admin?a=1" })).toEqual({ message: "Error: x", stack: "", route: "/admin" });
  });

  it("temizlenmiş metni yeniden temizlemek sonucu değiştirmez", () => {
    const once = scrubError({ message: "Tutar 250000, kimlik 3f2a1b4c-1111-4222-8333-444455556666", stack: "Error\n at a (b.js:1:1)", route: "/" })!;
    expect(scrubError(once)).toEqual(once);
  });
});
