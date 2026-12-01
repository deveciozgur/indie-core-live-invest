import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export const metadata: Metadata = {
  title: "Live Director — Indie Core Demo Day",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={300}>
      {/* Mission Control zemini: obsidyen + hafif mesh aura */}
      <div className="mesh-bg min-h-dvh">{children}</div>
      <Toaster position="bottom-center" richColors closeButton />
    </TooltipProvider>
  );
}
