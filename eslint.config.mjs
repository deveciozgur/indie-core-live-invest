import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import tseslint from "typescript-eslint";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Tip bilgisi kullanan kurallar — tipler TypeScript 7'den (tsgo) gelir.
  // typescript-eslint ayrıştırma için hâlâ TypeScript 6 API'sini ister (`typescript` takma adı);
  // tip bilgisini ise `@typescript/native` (TypeScript 7.1) verir. Seçenek deneyseldir:
  // adı/davranışı bir sürümde değişebilir, bu yüzden typescript-eslint sürümü sabitlenmiştir.
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [tseslint.configs.recommendedTypeCheckedOnly],
    languageOptions: {
      parserOptions: {
        projectService: { EXPERIMENTAL_backend: "tsgo" },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // `dizi[i]!` bilerek yazılıyor (noUncheckedIndexedAccess açılırsa gerekecek); 46 yerde var
      "@typescript-eslint/no-unnecessary-type-assertion": "off",
      // Next.js API'leri (headers(), mock'lanan next/headers) await içermese de async ister
      "@typescript-eslint/require-await": "off",
      // Supabase kanal durumu düz metinle karşılaştırılıyor ("SUBSCRIBED")
      "@typescript-eslint/no-unsafe-enum-comparison": "off",
    },
  },
  // Testler, betikler ve test altyapısı: mock'lar ve ham veritabanı satırları `any` taşır
  {
    files: ["**/*.test.ts", "**/*.spec.ts", "scripts/**/*.ts", "test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-base-to-string": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
