import type { NextRequest } from "next/server";
import { verifyAdminSession } from "@/server/auth/admin-session";
import { fetchInvestorList, investorListSchema } from "@/server/investor-list";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Yatırımcı moderasyon listesi (yalnızca admin, salt okunur).
 *
 * Bilerek Server Action DEĞİL: Next.js bir sekmedeki Server Action'ları sıraya koyup tek tek
 * gönderir. 5 sn'lik yoklama o sıraya girince sahne modu düğmeleri listenin arkasında
 * bekliyordu (zayıf ağda saniyelerce). Yazma işlemleri Server Action olarak kalır.
 */
export async function GET(request: NextRequest) {
  if (!(await verifyAdminSession())) return Response.json({ error: "UNAUTHORIZED" }, { status: 401, headers: NO_STORE });

  const parsed = investorListSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return Response.json({ error: "VALIDATION_FAILED" }, { status: 400, headers: NO_STORE });

  try {
    return Response.json(await fetchInvestorList(parsed.data), { headers: NO_STORE });
  } catch (e) {
    console.error("[admin] yatırımcı listesi okunamadı:", e);
    return Response.json({ error: "UNKNOWN" }, { status: 500, headers: NO_STORE });
  }
}
