import type { MotionBrief, MotionFormat, MotionPackage, MotionTemplateId, MotionVoice, SkillName, TaskResult } from "@muse/shared";
import {
  editMotion,
  generateMotion,
  generateMotionBrief,
  parseMotionPackage,
  requestedFormat,
  type MotionOutcome
} from "./motion-content.js";
import { synthesizeVoice, VoiceError } from "./motion-voice.js";
import { readPageOrGuess, selectImages, type FetchedPage, type UsableImage } from "./page-extract.js";
import type { Skill } from "./types.js";

type MotionCredentials = {
  groqApiKey?: string;
  brandNotes?: string;
  fishApiKey?: string;
  fishVoiceId?: string;
  fishModel?: string;
};

const URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/gi;
const IMAGE_URL = /\.(png|jpe?g)(\?|$)/i;
function fail(error: string): TaskResult {
  return { success: false, error };
}

function urlsIn(text: string): string[] {
  return [...new Set((text.match(URL_PATTERN) ?? []).map((url) => url.replace(/[.,;:!?]+$/, "")))];
}

function pageUrl(params: Record<string, unknown>, request: string): string {
  const explicit = typeof params.url === "string" ? params.url.trim() : "";
  if (explicit) return explicit;
  return urlsIn(request).find((url) => !IMAGE_URL.test(url)) ?? "";
}

async function userImages(text: string): Promise<UsableImage[]> {
  const candidates = urlsIn(text)
    .filter((url) => IMAGE_URL.test(url))
    .slice(0, 4)
    .map((url) => ({ url, source: "page" as const }));
  return candidates.length ? (await selectImages(candidates)).images : [];
}

/** The shape to make: what the router picked out, else what the words say, else vertical. */
function chooseFormat(params: Record<string, unknown>, ...texts: string[]): MotionFormat {
  const asked = [typeof params.format === "string" ? params.format : "", ...texts];
  for (const text of asked) {
    const format = requestedFormat(text);
    if (format) return format;
  }
  return "9x16";
}

function approvedBrief(value: unknown): MotionBrief | undefined {
  if (!value || typeof value !== "object") return undefined;
  const brief = value as Record<string, unknown>;
  const whatItIs = typeof brief.whatItIs === "string" ? brief.whatItIs.slice(0, 180) : "";
  if (!whatItIs) return undefined;
  const template =
    brief.template === "reel" || brief.template === "pop" || brief.template === "cine" || brief.template === "lore"
      ? brief.template
      : "pop";
  const benefits = Array.isArray(brief.benefits)
    ? brief.benefits.filter((item): item is string => typeof item === "string").slice(0, 3)
    : [];
  const stat = brief.stat && typeof brief.stat === "object"
    ? (() => {
        const raw = brief.stat as Record<string, unknown>;
        return typeof raw.value === "string" && typeof raw.label === "string" && typeof raw.sourceLine === "string"
          ? { value: raw.value, label: raw.label, sourceLine: raw.sourceLine }
          : null;
      })()
    : null;
  return {
    whatItIs,
    benefits,
    stat,
    hook: typeof brief.hook === "string" ? brief.hook.slice(0, 28) : "",
    template,
    theme: typeof brief.theme === "string" ? brief.theme : "",
    format: brief.format === "16x9" ? "16x9" : "9x16",
    images: { usable: 0, skipped: 0, skippedReasons: [] },
    note: null
  };
}

function toResult(outcome: MotionOutcome): TaskResult {
  return {
    success: true,
    message: outcome.intro,
    data: { kind: "motion", motion: outcome.motion }
  };
}

async function draftBrief(
  params: Record<string, unknown>,
  credentials: MotionCredentials,
  skill: SkillName,
  forceTemplate?: MotionTemplateId
): Promise<TaskResult> {
  const instructions = typeof params.instructions === "string" ? params.instructions.trim() : "";
  const url = pageUrl(params, instructions);
  if (!url) return createVideo({ ...params, request: instructions }, credentials, forceTemplate);
  const { page, note } = await readPageOrGuess(url);
  const brief = await generateMotionBrief(
    page,
    instructions,
    credentials.groqApiKey ?? "",
    forceTemplate,
    chooseFormat(params, instructions),
    credentials.brandNotes
  );
  return {
    success: true,
    message: forceTemplate
      ? "Here’s the plan for your reel. Say go and I’ll make it, or tell me what to change."
      : "Here’s the plan for your launch video. Say go and I’ll make it, or tell me what to change.",
    data: { kind: "motion-brief", brief: note ? { ...brief, note } : brief, url: page.url, instructions, skill }
  };
}

/** Notes about a missing or failed voiceover; replaced once a voice is attached. */
const VOICE_NOTE = /^Voiceover (is off|skipped)/i;

function withVoiceNote(motion: MotionPackage, note: string): MotionPackage {
  return {
    ...motion,
    notes: [...motion.notes.filter((item) => !VOICE_NOTE.test(item)), note].slice(0, 5)
  };
}

/**
 * Speaks the reel's narration with Fish Audio; a voice failure never loses the
 * video. Lines in `recorded` are already voiced (the browser holds the clips),
 * so an edit only pays for the sentences it changed.
 */
async function voicedResult(
  outcome: MotionOutcome,
  credentials: MotionCredentials,
  recorded?: MotionVoice | null
): Promise<TaskResult> {
  const motion = outcome.motion;
  if (motion.voice?.lines.length) {
    // A voice is attached: drop stale "voiceover is off" notes from earlier edits.
    const notes = motion.notes.filter((item) => !VOICE_NOTE.test(item));
    return notes.length === motion.notes.length ? toResult(outcome) : toResult({ ...outcome, motion: { ...motion, notes } });
  }
  if (!outcome.narration?.length) return toResult(outcome);
  const fishApiKey = credentials.fishApiKey ?? process.env.FISH_API_KEY;
  if (!fishApiKey) {
    return toResult({
      ...outcome,
      motion: withVoiceNote(motion, "Voiceover is off: add a Fish Audio key in Settings to hear the narrator.")
    });
  }
  try {
    const kept = new Map((recorded?.lines ?? []).map((line) => [line.text, line.audio]));
    const fresh = outcome.narration.filter((line) => !kept.has(line.text));
    const spoken = fresh.length > 0
      ? await synthesizeVoice(fresh, {
          fishApiKey,
          fishVoiceId: credentials.fishVoiceId ?? recorded?.voiceId,
          fishModel: credentials.fishModel
        })
      : null;
    const audio = new Map((spoken?.lines ?? []).map((line) => [line.text, line.audio]));
    const voice: MotionVoice = {
      provider: "fish",
      voiceId: spoken?.voiceId ?? recorded?.voiceId ?? "",
      model: spoken?.model ?? recorded?.model ?? "",
      lines: outcome.narration.map((line) => ({ ...line, audio: audio.get(line.text) ?? kept.get(line.text) ?? "" }))
    };
    return toResult({
      ...outcome,
      motion: { ...motion, voice, notes: motion.notes.filter((item) => !VOICE_NOTE.test(item)) }
    });
  } catch (error) {
    const reason = error instanceof VoiceError ? error.message : "Fish Audio could not make the voiceover.";
    return toResult({ ...outcome, motion: withVoiceNote(motion, `Voiceover skipped: ${reason}`) });
  }
}

async function createVideo(
  params: Record<string, unknown>,
  credentials: MotionCredentials,
  forceTemplate?: MotionTemplateId
): Promise<TaskResult> {
  const request = [params.request, params.idea, params.topic, params.instructions]
    .find((value) => typeof value === "string" && value.trim())
    ?.toString()
    .trim() ?? "";
  const url = pageUrl(params, request);
  const brief = approvedBrief(params.brief);
  const read = url ? await readPageOrGuess(url) : null;
  const page: FetchedPage | undefined = read?.page;
  const images = [...(page?.images ?? []), ...(await userImages(request))];
  const outcome = await generateMotion(
    {
      // Nothing at all to go on still gets a video, with everything made up.
      request: request || (url ? "" : "Make a video for a new product launch."),
      brandNotes: credentials.brandNotes,
      page,
      brief,
      images,
      logos: page?.logos ?? [],
      forceTemplate,
      format: chooseFormat(params, request) === "16x9" ? "16x9" : brief?.format ?? "9x16"
    },
    credentials.groqApiKey ?? ""
  );
  if (read?.note) outcome.motion.notes = [read.note, ...outcome.motion.notes].slice(0, 5);
  return voicedResult(outcome, credentials);
}

async function editVideo(
  params: Record<string, unknown>,
  credentials: MotionCredentials,
  forceTemplate?: MotionTemplateId
): Promise<TaskResult> {
  const instruction = [params.instruction, params.request, params.change]
    .find((value) => typeof value === "string" && value.trim())
    ?.toString()
    .trim() ?? "";
  if (!instruction) return fail("Say what to change and I’ll update the video.");
  const current = parseMotionPackage(params.motion);
  if (!current) return fail("There’s no video in this chat to change yet. Tell me what to make one about.");
  return voicedResult(await editMotion({ instruction, current }, credentials.groqApiKey ?? "", forceTemplate), credentials, current.voice);
}

/**
 * Shared executor for Launch Video and Viral AI Animated Reel. The viral
 * skill passes forceTemplate "lore" so every output is a trendy story reel.
 */
export async function runMotion(
  skill: SkillName,
  action: string,
  params: Record<string, unknown>,
  credentials?: unknown,
  forceTemplate?: MotionTemplateId
): Promise<TaskResult> {
  try {
    const resolved = (credentials ?? {}) as MotionCredentials;
    if (!resolved.groqApiKey) return fail("Content generation is not configured on the server.");
    if (action === "draft_brief") return await draftBrief(params, resolved, skill, forceTemplate);
    if (action === "create_video") return await createVideo(params, resolved, forceTemplate);
    if (action === "edit_video") return await editVideo(params, resolved, forceTemplate);
    return fail(`Unknown action "${action}" for ${skill}.`);
  } catch (error) {
    return fail(error instanceof Error ? error.message : forceTemplate ? "Viral reel generation failed." : "Launch video generation failed.");
  }
}

export const launchVideo: Skill = {
  name: "launch-video",
  actions: ["draft_brief", "create_video", "edit_video"],

  async execute(action, params, credentials): Promise<TaskResult> {
    return runMotion("launch-video", action, params, credentials);
  }
};
