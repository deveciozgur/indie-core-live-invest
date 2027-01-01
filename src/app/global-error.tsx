"use client"; // Hata sınırları istemci bileşeni olmalı

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/**
 * Son çare: kök layout çökerse onun yerine çizilir. Global stiller ve fontlar
 * burada yüklenmez → koyu tema satır içi stille verilir.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[ui] kök düzeyde beklenmeyen hata:", error);
    reportError(error);
  }, [error]);

  return (
    <html lang="tr">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#060609",
          color: "#f4f4f5",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
          padding: 24,
        }}
      >
        <title>Indie Core Demo Day</title>
        <div style={{ maxWidth: 360 }}>
          <h1 style={{ fontSize: 20, margin: "0 0 12px" }}>Beklenmeyen bir sorun oluştu</h1>
          <p style={{ fontSize: 14, color: "#a1a1aa", margin: "0 0 20px" }}>
            Bakiyeniz ve yatırımlarınız güvende. Lütfen yeniden deneyin.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              width: "100%",
              padding: "12px 16px",
              borderRadius: 12,
              border: 0,
              background: "#7C3AED",
              color: "#fff",
              fontSize: 15,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Yeniden dene
          </button>
        </div>
      </body>
    </html>
  );
}
