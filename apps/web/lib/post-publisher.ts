import type { SupabaseClient } from "@supabase/supabase-js";
import type { Carousel } from "@muse/shared";
import { renderCarouselPngs } from "./carousel-render";
import { decryptIfEncrypted } from "./crypto";
import {
  isLinkedInTokenExpired,
  publishToLinkedIn,
  type LinkedInConnectionConfig,
  type PublishResult
} from "./linkedin";
import { listConnectionsForWorkspace } from "./workspaces";

/** The workspace's LinkedIn connection with its token decrypted, or null. */
export async function getLinkedInConnection(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<LinkedInConnectionConfig | null> {
  const connections = await listConnectionsForWorkspace(supabase, workspaceId);
  const found = connections.find((c) => c.provider === "linkedin");
  if (!found) return null;
  const config = { ...(found.config as LinkedInConnectionConfig) };
  if (typeof config.accessToken === "string") config.accessToken = decryptIfEncrypted(config.accessToken);
  return config;
}

/**
 * Posts to LinkedIn right now. Callers must already hold the user's approval
 * (parsePostRequest, or a scheduled_posts row that was created from one).
 */
export async function postToLinkedIn(
  supabase: SupabaseClient,
  workspaceId: string,
  input: { text: string; carousel: Carousel | null }
): Promise<PublishResult> {
  const config = await getLinkedInConnection(supabase, workspaceId);
  if (!config?.accessToken || !config.memberId) {
    throw new Error("LinkedIn isn't connected. Connect it in Settings first.");
  }
  if (isLinkedInTokenExpired(config)) {
    throw new Error("Your LinkedIn connection expired. Connect LinkedIn again in Settings.");
  }

  const images = input.carousel
    ? await renderCarouselPngs(input.carousel, input.carousel.slides.map((_, i) => i))
    : [];

  return publishToLinkedIn({
    accessToken: config.accessToken,
    memberId: config.memberId,
    text: input.text,
    images,
    altText: input.carousel ? altTextFor(input.carousel) : undefined
  });
}

function altTextFor(carousel: Carousel): string {
  const first = carousel.slides[0];
  return first && "headline" in first ? first.headline : "Carousel";
}
