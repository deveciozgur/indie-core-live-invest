import { describe, expect, it } from "vitest";
import { cell, row } from "./csv";

describe("cell", () => {
  it.each(["=SUM(A1)", "+1", "-1", "@cmd", "\tx"])("formül enjeksiyonunu etkisizleştirir: %s", (v) => {
    expect(cell(v).replace(/^"/, "").startsWith("'")).toBe(true);
  });

  it("ayırıcı ve tırnak içeren metni RFC 4180'e göre kaçışlar", () => {
    expect(cell('a;b')).toBe('"a;b"');
    expect(cell('say "hi"')).toBe('"say ""hi"""');
    expect(cell('x;"y"')).toBe('"x;""y"""');
    expect(cell("satır\nsonu")).toBe('"satır\nsonu"');
  });

  it("sayı, boolean ve boş değerleri biçimlendirir", () => {
    expect(cell(1500)).toBe("1500");
    expect(cell(-3)).toBe("-3");
    expect(cell(true)).toBe("Evet");
    expect(cell(false)).toBe("Hayır");
    expect(cell(null)).toBe("");
    expect(cell(undefined)).toBe("");
  });
});

describe("row", () => {
  it("hücreleri ; ile birleştirir", () => {
    expect(row("Ad", 10, null, "=x")).toBe("Ad;10;;'=x");
  });
});
