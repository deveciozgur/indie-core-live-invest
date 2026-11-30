import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Indie Core Demo Day — Halk Oylaması",
  description: "Sahnedeki girişimlere sanal Indie Coin yatır, halkın şampiyonunu belirle!",
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={cn("dark h-full antialiased", jakarta.variable)}>
      <body className="min-h-full bg-[#09090b] font-sans text-zinc-100">{children}</body>
    </html>
  );
}
