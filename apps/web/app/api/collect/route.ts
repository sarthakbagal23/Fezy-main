import { MAX_EVENT_BYTES, parseCollected, recordSiteEvent } from "../../../lib/site-stats";
import { getSupabaseServiceClient } from "../../../lib/supabase";

/**
 * POST /api/collect — public. Sites Fezy published report views, link clicks
 * and signups here. It always answers 204: a visitor's browser has nothing to
 * do with a failure, and a prober learns nothing.
 */
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400"
};

const BOTS = /bot|crawl|spider|slurp|headless|preview|facebookexternalhit/i;

const done = (): Response => new Response(null, { status: 204, headers: CORS });

export async function OPTIONS(): Promise<Response> {
  return done();
}

export async function POST(request: Request): Promise<Response> {
  try {
    if (BOTS.test(request.headers.get("user-agent") ?? "")) return done();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_EVENT_BYTES) return done();
    const event = parseCollected(await request.text());
    if (event) await recordSiteEvent(getSupabaseServiceClient(), event);
  } catch (error) {
    console.error("Failed to collect a site event:", error instanceof Error ? error.message : error);
  }
  return done();
}
