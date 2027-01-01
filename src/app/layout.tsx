import type { Metadata, Viewport } from "next";
import { ErrorReporter } from "@/components/error-reporter";
import { Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL, THEME_COLOR } from "@/lib/site-url";
import { cn } from "@/lib/utils";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
});

// Başlıklar ve sayaçlar (tabular-nums ile titremeyen rakamlar)
const grotesk = Space_Grotesk({
  variable: "--font-grotesk",
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "tr_TR",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  // Ana ekrana eklenince tarayıcı çubuğu olmadan açılsın (iOS)
  appleWebApp: { capable: true, title: "IC Invest", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

/** Hızlı yatırım butonlarına art arda basarken yanlışlıkla zoom olmasın. */
export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={cn("dark h-full antialiased", jakarta.variable, grotesk.variable)}>
      <body className="min-h-full bg-[#060609] font-sans text-zinc-100">
        <ErrorReporter />
        {children}
      </body>
    </html>
  );
}
