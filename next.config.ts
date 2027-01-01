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

/**
 * Temel Content-Security-Policy (nonce'suz; script-src kısıtlanmaz — Next'in satır içi
 * betikleri nonce gerektirirdi ve sayfalar statik önbelleklenemezdi). Kazanım:
 *  - connect-src: tarayıcı yalnızca kendi sitemize ve Supabase projemize bağlanabilir →
 *    olası bir XSS localStorage'daki cihaz belirtecini dışarı sızdıramaz (fetch/WebSocket).
 *  - object-src / base-uri / form-action: eklenti, <base> ve form kaçırma saldırıları kapalı.
 * Supabase adresi derleme anında NEXT_PUBLIC_SUPABASE_URL'den alınır (yoksa *.supabase.co).
 * Yeni bir dış servise tarayıcıdan bağlanılacaksa buraya eklenmeli.
 */
function supabaseOrigins(): string {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    // Canlı (https) → wss; yerel Supabase (http://127.0.0.1, `npm run dev:local`) → ws
    return `${url.origin} ${url.protocol === "http:" ? "ws" : "wss"}://${url.host}`;
  } catch {
    return "https://*.supabase.co wss://*.supabase.co";
  }
}
const baseCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  // Girişim logoları admin tarafından girilen herhangi bir https adresinden gelebilir
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigins()}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");
const csp = (frameAncestors: string) => ({ key: "Content-Security-Policy", value: `${baseCsp}; frame-ancestors ${frameAncestors}` });

/** Çerçeveye alınamaz (clickjacking: yatırım butonları / admin paneli). */
const noFraming = [{ key: "X-Frame-Options", value: "DENY" }, csp("'none'")];

/**
 * Sahne ekranı OBS "Browser Source"da (çerçeve yok) ya da bir sunum aracının iframe'inde
 * açılabilsin. X-Frame-Options gönderilmez; salt okunur bir ekran olduğu için risk yok.
 */
const stageFraming = [csp("*")];

/** Oturuma bağlı yanıtlar hiçbir ara katmanda (CDN, proxy, tarayıcı) saklanmasın. */
const noStore = [{ key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" }];

/**
 * Sürüm kimliği: istemci paketine ve /api/version yanıtına derleme anında gömülür; ikisi
 * farklıysa açık sayfa eski sürümdedir (src/hooks/use-version-check.ts). Vercel'de dağıtım
 * kimliği (aynı commit yeniden dağıtılsa da değişir), yoksa commit özeti; yerelde boştur →
 * sürüm denetimi devre dışı kalır. E2E_BUILD_ID yalnızca tarayıcı testleri içindir.
 */
const buildId = (process.env.E2E_BUILD_ID ?? process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 40);

const nextConfig: NextConfig = {
  cacheComponents: true,
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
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
      // Aynı başlık birden çok kuralda varsa sonuncusu geçerli olur → CSP her yolda tek değer
      { source: "/:path*", headers: [...securityHeaders, csp("'self'")] },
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
