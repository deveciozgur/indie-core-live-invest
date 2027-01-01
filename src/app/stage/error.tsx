"use client"; // Hata sınırları istemci bileşeni olmalı

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

const RETRY_MS = 3000;

/**
 * Sahne (LED ekran) hata sınırı. Sahnede butona basacak kimse olmadığı için
 * birkaç saniyede bir kendiliğinden yeniden dener; arada sade bir koyu ekran
 * gösterir (blur yok — LED FPS). Hata sürerse her denemede zamanlayıcı yeniden kurulur.
 */
export default function StageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[stage] beklenmeyen hata:", error);
    reportError(error);
    const t = setTimeout(() => retry(), RETRY_MS);
    return () => clearTimeout(t);
  }, [error, retry]);

  return (
    <main className="grid h-dvh w-full place-items-center bg-[#060609]">
      <p className="font-display text-2xl font-semibold tracking-wide text-zinc-400">Yeniden bağlanıyor…</p>
    </main>
  );
}
