import { connection } from "next/server";
import { BUILD_ID } from "@/lib/version-check";

/**
 * Yayındaki sürümün kimliği. Açık sayfalar kendi gömülü kimliğini bununla karşılaştırır
 * (src/hooks/use-version-check.ts); farklıysa sayfa eski bir dağıtımdan kalmadır.
 * Veritabanına dokunmaz. Yanıt önbelleklenmez: her dağıtım kendi kimliğini döner.
 */
export async function GET() {
  await connection(); // derlemede üretilmesin, her istekte çalışsın
  return Response.json({ build: BUILD_ID }, { headers: { "Cache-Control": "no-store" } });
}
