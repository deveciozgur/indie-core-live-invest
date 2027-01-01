import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Birim testleri — saf fonksiyonlar, store'lar ve hook'lar (hook testleri dosya başında
 * `// @vitest-environment jsdom` + @testing-library/react kullanır). Canlı Supabase'e DOKUNMAZ
 * (veritabanı uçtan uca testleri: npm run stress / simulate).
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` React Server dışında içe aktarılınca hata fırlatır; testte boş modül.
      "server-only": fileURLToPath(new URL("./test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // test/db: SQL kuralları bellek içi Postgres'te (PGlite) — test/db/pglite.ts
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
  },
});
