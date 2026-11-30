import type { NextConfig } from "next";

/** Tüm yanıtlara eklenen temel güvenlik başlıkları. */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Yalnızca HTTPS (alt alan adı: invest.gamedev.ist; ana alan adının diğer alt alanlarını etkilememek için includeSubDomains yok)
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  // Kamera/mikrofon vb. hiç kullanılmıyor; tam ekran sahne için açık
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), fullscreen=(self)" },
];

/** Çerçeveye alınamaz (clickjacking: yatırım butonları / admin paneli). */
const noFraming = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

/**
 * Sahne ekranı OBS "Browser Source"da (çerçeve yok) ya da bir sunum aracının iframe'inde
 * açılabilsin. X-Frame-Options gönderilmez; salt okunur bir ekran olduğu için risk yok.
 */
const stageFraming = [{ key: "Content-Security-Policy", value: "frame-ancestors *" }];

/** Oturuma bağlı yanıtlar hiçbir ara katmanda (CDN, proxy, tarayıcı) saklanmasın. */
const noStore = [{ key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" }];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/", headers: noFraming },
      { source: "/invest", headers: noFraming },
      { source: "/admin", headers: [...noFraming, ...noStore] },
      { source: "/admin/:path*", headers: [...noFraming, ...noStore] },
      { source: "/stage", headers: stageFraming },
      { source: "/screen", headers: stageFraming },
    ];
  },
};

export default nextConfig;
