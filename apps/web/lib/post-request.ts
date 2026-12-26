import { parseCarousel } from "@muse/skills";
import type { Carousel } from "@muse/shared";
import { LINKEDIN_MAX_TEXT } from "./linkedin";

export class PostRequestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type ParsedPostRequest = {
  text: string;
  carousel: Carousel | null;
  /** null = post now. */
  scheduledFor: Date | null;
};

/** Furthest ahead a post can be scheduled. */
export const MAX_SCHEDULE_DAYS = 60;

/**
 * Validates a request to post. This is the approval gate: anything that
 * publishes or queues a post must pass through here, and it only passes with
 * a literal `approved: true`, which the UI sends only from the confirm button
 * of the preview. A missing or truthy-but-not-true value is rejected.
 */
export function parsePostRequest(raw: unknown, now = new Date()): ParsedPostRequest {
  if (!raw || typeof raw !== "object") throw new PostRequestError("Bad request.");
  const body = raw as Record<string, unknown>;

  if (body.approved !== true) {
    throw new PostRequestError("Fezy only posts after you approve the preview.", 403);
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) throw new PostRequestError("Write something to post.");
  if (text.length > LINKEDIN_MAX_TEXT) {
    throw new PostRequestError(`LinkedIn posts max out at ${LINKEDIN_MAX_TEXT} characters.`);
  }

  let carousel: Carousel | null = null;
  if (body.carousel !== undefined && body.carousel !== null) {
    carousel = parseCarousel(body.carousel);
    if (!carousel) throw new PostRequestError("That isn't a carousel I can post.");
  }

  let scheduledFor: Date | null = null;
  if (body.scheduledFor !== undefined && body.scheduledFor !== null) {
    const when = typeof body.scheduledFor === "string" ? new Date(body.scheduledFor) : null;
    if (!when || Number.isNaN(when.getTime())) throw new PostRequestError("That time doesn't look right.");
    if (when.getTime() < now.getTime() + 60_000) throw new PostRequestError("Pick a time in the future.");
    if (when.getTime() > now.getTime() + MAX_SCHEDULE_DAYS * 86_400_000) {
      throw new PostRequestError(`Schedule within ${MAX_SCHEDULE_DAYS} days.`);
    }
    scheduledFor = when;
  }

  return { text, carousel, scheduledFor };
}
