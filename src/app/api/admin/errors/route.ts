import { verifyAdminSession } from "@/server/auth/admin-session";
import { fetchRecentErrors } from "@/server/error-log";

const NO_STORE = { "Cache-Control": "no-store" };

/** Admin → Sistem → "Son hatalar" kartı (yalnızca admin, salt okunur). Server Action değil: bkz. api/admin/investors. */
export async function GET() {
  if (!(await verifyAdminSession())) return Response.json({ error: "UNAUTHORIZED" }, { status: 401, headers: NO_STORE });
  try {
    return Response.json({ rows: await fetchRecentErrors() }, { headers: NO_STORE });
  } catch (e) {
    console.error("[admin] hata kaydı okunamadı:", e);
    return Response.json({ error: "UNKNOWN" }, { status: 500, headers: NO_STORE });
  }
}
