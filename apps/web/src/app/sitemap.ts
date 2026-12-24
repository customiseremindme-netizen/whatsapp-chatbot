import type { MetadataRoute } from "next";
export const dynamic = "force-dynamic";
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
  return ["", "/pricing", "/register"].map((path) => ({
    url: `${origin}${path}`,
  }));
}
