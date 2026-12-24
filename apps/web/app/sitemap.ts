import type { MetadataRoute } from "next";

/**
 * The canonical list of pages we want Google to index. While the product is
 * pre-launch this is intentionally limited to public marketing pages — the
 * app itself (dashboard, auth, onboarding, desktop) is kept out of search.
 * Add a route here only when it should be publicly discoverable.
 */
const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://usemuse.dev"
).replace(/\/+$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const routes: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
    { path: "/", priority: 1.0, changeFrequency: "weekly" },
    { path: "/manifesto", priority: 0.8, changeFrequency: "monthly" },
    { path: "/suggest-skill", priority: 0.7, changeFrequency: "monthly" },
    { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
    { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  ];

  return routes.map((r) => ({
    url: `${SITE_URL}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
