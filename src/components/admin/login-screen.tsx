"use client";

import { useActionState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/action-result";
import { loginAdmin } from "@/server/actions/admin-auth";

export function LoginScreen() {
  const [state, formAction, pending] = useActionState(loginAdmin, null);
  const error = state && !state.ok ? errorMessage(state.error) : null;

  return (
    <main className="bg-grid grid min-h-dvh place-items-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <div className="mb-2 grid size-11 place-items-center rounded-xl bg-primary/15 text-primary">
            <KeyRound className="size-5" />
          </div>
          <CardTitle className="text-xl">Live Director</CardTitle>
          <CardDescription>Indie Core Demo Day yönetim paneli</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="secret">Yönetici anahtarı</Label>
              <Input
                id="secret"
                name="secret"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
                aria-invalid={!!error}
                aria-describedby={error ? "secret-error" : undefined}
              />
              {error && (
                <p id="secret-error" role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Giriş Yap
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
