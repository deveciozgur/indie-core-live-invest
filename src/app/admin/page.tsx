import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { AdminConsole } from "@/components/admin/admin-console";
import { LoginScreen } from "@/components/admin/login-screen";
import { verifyAdminSession } from "@/server/auth/admin-session";

/**
 * Oturum kontrolü burada (sunucuda) yapılır; giriş yoksa panel kodu hiç render
 * edilmez. Bu yalnızca arayüz kapısıdır — asıl yetki kontrolü her Server Action'ın
 * içinde (runAdmin) tekrar yapılır.
 */
async function AdminGate() {
  return (await verifyAdminSession()) ? <AdminConsole /> : <LoginScreen />;
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-dvh place-items-center">
          <Loader2 className="size-8 animate-spin text-primary" aria-label="Yükleniyor" />
        </main>
      }
    >
      <AdminGate />
    </Suspense>
  );
}
