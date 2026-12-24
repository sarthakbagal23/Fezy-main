import type { MetadataRoute } from "next";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://usemuse.dev"
).replace(/\/+$/, "");

/**
 * The app/auth routes are disallowed for crawl efficiency. The auth pages
 * (login/signup/…) additionally carry a `noindex` robots meta via the (auth)
 * layout — that meta is the real guarantee they stay out of the index, since a
 * page only needs to be crawlable for Google to see it. We deliberately do NOT
 * disallow the auth routes here so that noindex remains visible to crawlers.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/dashboard",
        "/onboarding",
        "/desktop",
        "/download",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
