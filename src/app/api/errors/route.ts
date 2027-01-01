import { z } from "zod";
import { logError } from "@/server/error-log";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY = 12_000;

const reportSchema = z.object({
  message: z.string().min(1).max(2_000),
  stack: z.string().max(8_000).optional(),
  route: z.string().max(300).optional(),
});

/**
 * Tarayıcı hata bildirimi (migration 010). Herkese açıktır (telefonlarda oturum yok), bu yüzden:
 *  - yalnızca kendi sitemizden gelen istekler işlenir (Origin kontrolü),
 *  - gövde küçük tutulur ve şemayla doğrulanır,
 *  - metin sunucuda yeniden temizlenir; tekrar / üst sınır / dakika sınırı veritabanındadır.
 * Yanıt her durumda 204'tür: bildirimin sonucu istemciye bilgi sızdırmaz ve sayfayı etkilemez.
 *
 * Bilerek Server Action DEĞİL: onlar sekme başına sıraya girer ve sürüm kaymasında çalışmaz;
 * hata bildirimi ikisinden de bağımsız olmalı.
 */
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    const sameOrigin = !origin || (host !== null && new URL(origin).host === host);
    if (sameOrigin) {
      const text = await request.text();
      if (text.length <= MAX_BODY) {
        const parsed = reportSchema.safeParse(JSON.parse(text));
        if (parsed.success) await logError("client", parsed.data);
      }
    }
  } catch {
    /* bozuk gövde — yok say */
  }
  return new Response(null, { status: 204, headers: NO_STORE });
}
