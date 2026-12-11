import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

/** Yalnızca giriş sayfası dizinlensin; sahne ve yönetim ekranları arama sonuçlarına girmesin. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/stage", "/screen", "/api/"] },
    host: SITE_URL,
  };
}
