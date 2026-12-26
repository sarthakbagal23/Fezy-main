import type { CarouselBrief, TaskResult } from "@muse/shared";
import { CAROUSEL_LIMITS } from "@muse/shared";
import {
  editCarousel,
  generateBrief,
  generateCarousel,
  parseBrief,
  parseCarousel,
  parseColor,
  parseTemplate,
  type CarouselOutcome
} from "./carousel-content.js";
import { readPageOrGuess, selectImages, type UsableImage } from "./page-extract.js";
import type { Skill } from "./types.js";

/**
 * Carousel Maker — turns a request or a link into carousel JSON.
 *
 * Copy only. The slides are drawn by the web app's renderer from the JSON
 * returned here, so nothing in this file knows about pixels.
 *
 *   draft_brief      link → what Fezy understood, for a quick OK
 *   create_carousel  request and/or link → carousel
 *   edit_carousel    carousel + change → carousel (untouched slides verbatim)
 */

type CarouselCredentials = { groqApiKey?: string; brandNotes?: string };

function fail(error: string): TaskResult {
  return { success: false, error };
}

const URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/gi;
const IMAGE_URL = /\.(png|jpe?g)(\?|$)/i;

function urlsIn(text: string): string[] {
  return [...new Set((text.match(URL_PATTERN) ?? []).map((u) => u.replace(/[.,;:!?]+$/, "")))];
}

/**
 * The page link, from `url` or the first non-image URL in the request. The
 * router usually splits it out, but a pasted link left in the request text
 * must still mean link mode rather than "write about this URL from memory".
 */
function pageUrl(params: Record<string, unknown>, request: string): string {
  const explicit = typeof params.url === "string" ? params.url.trim() : "";
  if (explicit) return explicit;
  return urlsIn(request).find((u) => !IMAGE_URL.test(u)) ?? "";
}

/** Image links the user typed themselves — still measured against the size rule. */
async function userImages(text: string): Promise<UsableImage[]> {
  const candidates = urlsIn(text)
    .filter((u) => IMAGE_URL.test(u))
    .slice(0, 4)
    .map((url) => ({ url, source: "page" as const }));
  if (candidates.length === 0) return [];
  return (await selectImages(candidates)).images;
}

function slideCount(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(CAROUSEL_LIMITS.maxSlides, Math.max(CAROUSEL_LIMITS.minSlides, Math.round(n)));
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function toResult(outcome: CarouselOutcome): TaskResult {
  return {
    success: true,
    message: outcome.intro,
    // `kind` routes the chat to the slide preview rather than a JSON dump.
    data: {
      kind: "carousel",
      carousel: outcome.carousel,
      notes: outcome.notes,
      warnings: outcome.warnings
    }
  };
}

async function draftBrief(params: Record<string, unknown>, groqApiKey: string, brandNotes?: string): Promise<TaskResult> {
  const instructions = typeof params.instructions === "string" ? params.instructions.trim() : "";
  const url = pageUrl(params, instructions);
  if (!url) return createCarousel({ ...params, request: instructions }, groqApiKey, brandNotes);

  const read = await readPageOrGuess(url);
  const { page } = read;
  const { brief, note: briefNote } = await generateBrief(page, instructions, groqApiKey, brandNotes);
  const note = read.note ?? briefNote;

  return {
    success: true,
    message: `Here's what I pulled from ${hostOf(page.url)}. Say go and I'll make it, or tell me what to fix.`,
    data: {
      kind: "carousel-brief",
      brief,
      note,
      url: page.url,
      instructions
    }
  };
}

async function createCarousel(params: Record<string, unknown>, groqApiKey: string, brandNotes?: string): Promise<TaskResult> {
  const request = [params.request, params.idea, params.topic, params.instructions]
    .find((v) => typeof v === "string" && v.trim())
    ?.toString()
    .trim() ?? "";
  const url = pageUrl(params, request);

  const read = url ? await readPageOrGuess(url) : null;
  const page = read?.page;
  const images = [...(page?.images ?? []), ...(await userImages(request))];
  const brief: CarouselBrief | undefined = parseBrief(params.brief);

  const outcome = await generateCarousel(
      {
        // Nothing at all to go on still gets a carousel, with an idea picked for them.
        request: request || (url ? "" : "Make a carousel with a genuinely useful idea."),
        brandNotes,
        page,
        images,
        brief,
        slideCount: slideCount(params.slides ?? params.slideCount),
        template: parseTemplate(params.template) ?? undefined,
        accent: parseColor(params.accentColor ?? params.color) ?? undefined
      },
      groqApiKey
  );
  if (read?.note) outcome.notes.unshift(read.note);
  return toResult(outcome);
}

async function editExisting(params: Record<string, unknown>, groqApiKey: string): Promise<TaskResult> {
  const instruction = [params.instruction, params.request, params.change]
    .find((v) => typeof v === "string" && v.trim())
    ?.toString()
    .trim() ?? "";
  if (!instruction) return fail("Say what to change and I'll update the carousel.");

  const carousel = parseCarousel(params.carousel);
  if (!carousel) {
    return fail("There's no carousel in this chat to change yet. Tell me what to make one about.");
  }

  // Images already on the carousel stay allowed; new ones must come from the user.
  const existing: UsableImage[] = carousel.slides
    .map((s) => s.image)
    .filter((u): u is string => Boolean(u))
    .map((url) => ({ url, width: 0, height: 0, source: "page" as const }));
  const images = [...existing, ...(await userImages(instruction))];

  return toResult(await editCarousel({ instruction, carousel, images }, groqApiKey));
}

export const carouselMaker: Skill = {
  name: "carousel-maker",
  actions: ["draft_brief", "create_carousel", "edit_carousel"],

  async execute(action, params, credentials): Promise<TaskResult> {
    try {
      const { groqApiKey, brandNotes } = (credentials ?? {}) as CarouselCredentials;
      if (!groqApiKey) return fail("Content generation is not configured on the server.");

      if (action === "draft_brief") return await draftBrief(params, groqApiKey, brandNotes);
      if (action === "create_carousel") return await createCarousel(params, groqApiKey, brandNotes);
      if (action === "edit_carousel") return await editExisting(params, groqApiKey);

      return fail(`Unknown action "${action}" for carousel-maker.`);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Carousel generation failed.");
    }
  }
};
