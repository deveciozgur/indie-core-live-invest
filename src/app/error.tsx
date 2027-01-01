"use client"; // Hata sınırları istemci bileşeni olmalı

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Telefon (/ , /invest) ve admin için hata sınırı. Bir render hatası ekranı boş
 * bırakmak yerine bu kartı gösterir; "Yeniden dene" segmenti yeniden çizer.
 * Bakiye ve yatırımlar sunucuda tutulduğu için yeniden denemek veri kaybettirmez.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[ui] beklenmeyen hata:", error);
    reportError(error);
  }, [error]);

  return (
    <main className="mesh-bg grid min-h-dvh place-items-center p-6">
      <div className="glass w-full max-w-sm space-y-4 rounded-2xl p-6 text-center">
        <h1 className="font-display text-xl font-bold">Beklenmeyen bir sorun oluştu</h1>
        <p className="text-sm text-muted-foreground">
          Bakiyeniz ve yatırımlarınız güvende. Sayfayı yeniden yüklemek için aşağıdaki butonu kullanabilirsiniz.
        </p>
        <Button className="w-full" onClick={() => retry()}>
          <RotateCw aria-hidden />
          Yeniden dene
        </Button>
      </div>
    </main>
  );
}
