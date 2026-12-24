import type { MetadataRoute } from "next";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: ["/dashboard", "/admin", "/api/"] },
    sitemap: `${process.env.WEB_ORIGIN ?? "http://localhost:3000"}/sitemap.xml`,
  };
}
