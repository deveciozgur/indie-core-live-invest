/**
 * RFC 4122 v4 UUID. `crypto.randomUUID()` yalnızca güvenli bağlamda (HTTPS/localhost) ve
 * iOS Safari 15.4+ / Chrome 92+'da var; eski telefonlarda yoksa uygulama açılışta çöküyordu.
 * Yedek: `crypto.getRandomValues` (iOS 6+, tüm modern tarayıcılar).
 */
export function uuid(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") {
    try {
      return c.randomUUID();
    } catch {
      /* güvensiz bağlam (http LAN testi) → yedek */
    }
  }
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6]! & 0x0f) | 0x40; // sürüm 4
  b[8] = (b[8]! & 0x3f) | 0x80; // varyant 10xx
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
