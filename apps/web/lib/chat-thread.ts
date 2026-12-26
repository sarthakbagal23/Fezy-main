import {
  RENAMED_SKILLS,
  type CarouselBrief,
  type IntentResult,
  type MotionBrief,
  type MotionPackage,
  type SiteDraft,
  type TaskResult
} from "@muse/shared";
import type { WorkspaceStats } from "./site-stats";

/** "approved" is a question the user said yes to. The work itself is its own message. */
export type IntentStatus = "pending" | "approved" | "running" | "done" | "failed" | "cancelled";

/** What's kept of a file the user sent: enough to draw its card, not the bytes. */
export type AttachmentMeta = { name: string; size: number; type: string };

export type IntentMessage = {
  id: string;
  role: "assistant";
  kind: "intent";
  intent: IntentResult;
  status: IntentStatus;
  /** Fez asked before doing this one, so it's drawn as a question to answer. */
  asked?: boolean;
  reaction?: "up" | "down";
  result?: TaskResult;
  error?: string;
};

export type ChatMessage =
  | { id: string; role: "user"; kind: "text"; text: string; attachment?: AttachmentMeta }
  | { id: string; role: "assistant"; kind: "text"; text: string }
  | { id: string; role: "assistant"; kind: "acknowledgement"; text: string }
  | { id: string; role: "assistant"; kind: "thinking" }
  /** An answer to "how many signups?", as counted at the time. `text` says it in words. */
  | { id: string; role: "assistant"; kind: "stats"; text: string; stats: WorkspaceStats }
  | IntentMessage;

export type VideoSkill = "launch-video" | "viral-reel";

export function isVideoSkill(skill: string): skill is VideoSkill {
  return skill === "launch-video" || skill === "viral-reel";
}

/** Skills that make something to look at, as opposed to touching someone's data. */
export function makesContent(skill: string): boolean {
  return isVideoSkill(skill) || skill === "carousel-maker" || skill === "site-launcher";
}

function resultData(message: IntentMessage): Record<string, unknown> {
  return (message.result?.data ?? {}) as Record<string, unknown>;
}

function newestFirst(messages: readonly ChatMessage[]): IntentMessage[] {
  return messages
    .filter((message): message is IntentMessage => message.role === "assistant" && message.kind === "intent")
    .reverse();
}

/** The thing a bare "yes" would be answering. */
export type OpenQuestion =
  | { kind: "approval"; message: IntentMessage }
  | { kind: "carousel-brief"; url: string; instructions: string; brief: CarouselBrief }
  | { kind: "video-brief"; url: string; instructions: string; brief: MotionBrief; skill: VideoSkill }
  | { kind: "site"; site: SiteDraft };

/**
 * Only the newest action counts, so a stray "yes" can't reach back to an old
 * draft the user has moved on from.
 */
export function openQuestion(messages: readonly ChatMessage[]): OpenQuestion | null {
  const latest = newestFirst(messages)[0];
  if (!latest) return null;
  if (latest.status === "pending") return { kind: "approval", message: latest };
  if (latest.status !== "done") return null;

  const data = resultData(latest);
  const instructions = typeof data.instructions === "string" ? data.instructions : "";
  if (data.kind === "carousel-brief" && typeof data.url === "string" && data.brief) {
    return { kind: "carousel-brief", url: data.url, instructions, brief: data.brief as CarouselBrief };
  }
  if (data.kind === "motion-brief" && typeof data.url === "string" && data.brief) {
    return {
      kind: "video-brief",
      url: data.url,
      instructions,
      brief: data.brief as MotionBrief,
      skill: isVideoSkill(latest.intent.skill) ? latest.intent.skill : "launch-video"
    };
  }
  if (data.kind === "site-preview" && data.site) return { kind: "site", site: data.site as SiteDraft };
  return null;
}

function newestData<T>(messages: readonly ChatMessage[], pick: (data: Record<string, unknown>) => T | undefined): T | null {
  for (const message of newestFirst(messages)) {
    if (message.status !== "done") continue;
    const found = pick(resultData(message));
    if (found !== undefined) return found;
  }
  return null;
}

export function latestCarousel(messages: readonly ChatMessage[]): unknown {
  return newestData(messages, (data) => (data.kind === "carousel" && data.carousel ? data.carousel : undefined));
}

export function latestMotion(messages: readonly ChatMessage[]): MotionPackage | null {
  return newestData(messages, (data) =>
    data.kind === "motion" && data.motion ? (data.motion as MotionPackage) : undefined
  );
}

/** The newest site, whether it's still a preview or already online. */
export function latestSite(messages: readonly ChatMessage[]): SiteDraft | null {
  return newestData(messages, (data) => (data.site ? (data.site as SiteDraft) : undefined));
}

/** The repo of the site this chat most recently put online. */
export function latestLiveRepo(messages: readonly ChatMessage[]): string | null {
  return newestData(messages, (data) => {
    const repo = (data.site as SiteDraft | undefined)?.repo;
    return repo || undefined;
  });
}

/** Makes a saved thread safe to show again: nothing can still be running, and renamed skills get their new id. */
export function restoreThread(stored: unknown): ChatMessage[] {
  if (!Array.isArray(stored)) return [];
  return (stored as ChatMessage[]).map((message) => {
    if (message.role !== "assistant" || message.kind !== "intent") return message;
    const skill = RENAMED_SKILLS[message.intent.skill] ?? message.intent.skill;
    const restored: IntentMessage = { ...message, intent: { ...message.intent, skill } };
    return message.status === "running"
      ? { ...restored, status: "failed", error: "It was interrupted. Send it again." }
      : restored;
  });
}
