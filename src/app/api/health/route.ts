import { connection } from "next/server";
import { getServiceClient } from "@/lib/supabase/admin";

/**
 * Sağlık kontrolü: uygulama + veritabanı ayakta mı?
 *
 * GitHub Actions'taki `uptime.yml` bunu düzenli aralıkla çağırır:
 *  - Yanıt 200 değilse iş başarısız olur → depo sahibine GitHub e-postası (basit uptime alarmı).
 *  - Her çağrı tek satırlık bir veritabanı okuması yapar → Supabase Free'nin "1 hafta
 *    hareketsiz kalan projeyi duraklatma" kuralına karşı canlı tutar.
 * Yalnızca durum ve gecikme döner; hata ayrıntısı / sürüm / ortam bilgisi sızdırılmaz.
 */
export async function GET() {
  await connection(); // her istekte çalışsın (önbelleklenmez / derlemede üretilmez)
  const started = Date.now();
  let ok = false;
  try {
    const { error } = await getServiceClient().from("event_config").select("id").eq("id", 1).single();
    ok = !error;
    if (error) console.error("[health] veritabanı okunamadı:", error.code);
  } catch (e) {
    console.error("[health] beklenmeyen hata:", e);
  }
  return Response.json(
    { ok, db_ms: Date.now() - started },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
