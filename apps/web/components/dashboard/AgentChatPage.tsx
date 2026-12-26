"use client";

import {
  AlertTriangle,
  ArrowUp,
  ChevronRight,
  Plus,
  X
} from "lucide-react";
import { FaRegThumbsDown, FaRegThumbsUp, FaThumbsDown, FaThumbsUp } from "react-icons/fa";
import { Button } from "glisse";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CalendarSuggestion,
  CarouselBrief,
  MotionBrief,
  IntentResponse,
  IntentResult,
  SiteDraft,
  SkillName
} from "@muse/shared";
import { getErrorMessage } from "../../lib/api-error";
import {
  intentCopy,
  isApproval,
  isDecline,
  isExplicitYes,
  isPublishRequest,
  pickConfirmation,
  pickPresetAcknowledgement,
  UNSUPPORTED_REQUEST_COPY
} from "../../lib/agent-chat-copy";
import { isDestructive, requiresApproval } from "../../lib/agent-action-policy";
import type { WorkspaceStats } from "../../lib/site-stats";
import { isStatsQuestion, summarizeStats } from "../../lib/stats-question";
import { StatsCard } from "./StatsCard";
import { runTask, TaskRateLimitError } from "../../lib/tasks";
import {
  isVideoSkill,
  latestCarousel,
  latestLiveRepo,
  latestMotion,
  latestSite,
  makesContent,
  openQuestion,
  restoreThread,
  type ChatMessage,
  type IntentMessage,
  type VideoSkill
} from "../../lib/chat-thread";
import { restoreResultAudio, withoutResultAudio, withoutVoiceAudio } from "../../lib/motion-voice";
import { recentRouterContext } from "../../lib/router-context";
import { pickWelcomeMessage } from "../../lib/welcome-messages";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { ChatResult } from "./ChatResult";
import { preloadAudioTools } from "../../lib/clips/audio";
import { handOffClipFile } from "../../lib/clips/store";
import { FileCard, fileFormat, formatBytes } from "../ui/FileCard";
import { LinkAwareInput } from "./LinkAwareInput";
import { VoiceInput } from "./VoiceInput";
import { useWatching } from "./WatchSummary";
import { FezAvatar, isMascot } from "./FaizAvatar";
import { AgentConfigModal, type AgentConfig } from "./AgentConfigModal";
import { readChatBackground } from "./chatBackgrounds";
import { useShellBackground } from "./ShellBackground";

/**
 * Chat is kept in sessionStorage, not localStorage: it survives moving between
 * pages (which unmounts this component) but clears when the tab closes, so old
 * conversations never linger. Purely for visual continuity — the transcript is
 * never sent anywhere.
 */
const STORAGE_KEY = "fezy:agent-chat";
const LEGACY_STORAGE_KEY = "muse:agent-chat";
/** Cap what we persist so a few large results can't exhaust the quota. */
const MAX_PERSISTED = 30;
/** A short beat makes the local acknowledgement feel read, not instantaneous. */
const PRESET_RESPONSE_DELAY_MS = 420;
const DEFAULT_AGENT_CONFIG: AgentConfig = {
  name: "Fez",
  mascot: "normal",
  background: "plain"
};

type LimitKind = "messages" | "actions";
type LimitNotice = { kind: LimitKind; expiresAt: number };

const VIDEO_NAME = /\.(mp4|mov|m4v|webm|mkv)$/i;

function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || VIDEO_NAME.test(file.name);
}

function TypingIndicator({ label = "Agent is thinking" }: { label?: string }): JSX.Element {
  return (
    <div aria-label={label} aria-live="polite" className="imessage-typing-bubble" role="status">
      <span aria-hidden="true" className="imessage-typing-dot" />
      <span aria-hidden="true" className="imessage-typing-dot" />
      <span aria-hidden="true" className="imessage-typing-dot" />
    </div>
  );
}

function newId(): string {
  return crypto.randomUUID();
}

function withJson(headers: HeadersInit): Headers {
  const merged = new Headers(headers);
  merged.set("content-type", "application/json");
  return merged;
}

function retryAfterSeconds(data: unknown): number {
  if (
    data &&
    typeof data === "object" &&
    "retryAfterSeconds" in data &&
    typeof data.retryAfterSeconds === "number"
  ) {
    return Math.max(1, Math.ceil(data.retryAfterSeconds));
  }

  return 60;
}

function retryTime(expiresAt: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(expiresAt));
}

function waitForPresetResponse(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, PRESET_RESPONSE_DELAY_MS));
}

/** "add a waitlist" after a launch, resolved locally because the repo is in the thread. */
const WAITLIST_PHRASES =
  /^(add|create|put)( an?)? (waitlist|email list|signup form)( to (it|that|my site|the site)| on it)?[.!]?$/i;

/** What an action needs from earlier in the chat. Attached when it runs: the router never sees (or pays for) it. */
function withThreadContext(intent: IntentResult, messages: readonly ChatMessage[]): Record<string, unknown> {
  const { skill, action, parameters } = intent;
  if (action === "edit_carousel" && !parameters.carousel) {
    return { ...parameters, carousel: latestCarousel(messages) };
  }
  if (action === "edit_video" && !parameters.motion) {
    const motion = latestMotion(messages);
    return { ...parameters, motion: motion ? withoutVoiceAudio(motion) : null };
  }
  if (skill === "site-launcher" && action === "edit_site" && !parameters.site && !parameters.repo) {
    return { ...parameters, site: latestSite(messages) };
  }
  if (skill === "site-launcher" && action === "add_waitlist" && !parameters.repo) {
    const repo = latestLiveRepo(messages);
    return repo ? { ...parameters, repo } : parameters;
  }
  return parameters;
}

/** Saves the thread, giving up the bulky parts first and history only as a last resort. */
function saveThread(messages: ChatMessage[]): void {
  const versions = [
    messages,
    messages.map((message) =>
      message.role === "assistant" && message.kind === "intent" && message.result
        ? { ...message, result: withoutResultAudio(message.result) }
        : message
    ),
    messages.slice(-6).map((message) =>
      message.role === "assistant" && message.kind === "intent" && message.result
        ? { ...message, result: withoutResultAudio(message.result) }
        : message
    )
  ];
  for (const version of versions) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(version));
      return;
    } catch {
      // Over quota: try the next, smaller version.
    }
  }
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage is unavailable; the chat still works without history.
  }
}

export function AgentChatPage(): JSX.Element {
  const { activeWorkspaceId, workspaceHeaders } = useWorkspace();
  const { watching } = useWatching(activeWorkspaceId);
  const searchParams = useSearchParams();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  /** A video picked with + or dropped on the chat, waiting to be sent. */
  const [attachment, setAttachment] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const [limitNotice, setLimitNotice] = useState<LimitNotice | null>(null);
  /* Chosen on mount rather than during render: this component is still
     server-rendered, and a random pick at render time would hydrate mismatched.
     Null until the effect runs, so nothing flashes and swaps. */
  const [welcome, setWelcome] = useState<string | null>(null);

  // Agent configuration state
  const [agentConfig, setAgentConfig] = useState<AgentConfig>(DEFAULT_AGENT_CONFIG);
  const [agentConfigReady, setAgentConfigReady] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const hydrated = useRef(false);
  const lastPresetAcknowledgement = useRef<string | null>(null);
  const isMounted = useRef(true);
  /** Read by run() to attach the carousel an edit targets, without re-creating run on every message. */
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;
  const [timeString, setTimeString] = useState<string | null>(null);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    setTimeString(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
  }, []);

  /** Cleared once the reader scrolls away from the bottom themselves, so
      late-arriving content doesn't drag them back down mid-read. */
  const following = useRef(true);

  const hasMessages = messages.length > 0;

  const showLimitNotice = useCallback((kind: LimitKind, seconds: number) => {
    setLimitNotice({ kind, expiresAt: Date.now() + seconds * 1000 });
  }, []);

  useEffect(() => {
    if (!limitNotice) return undefined;

    const timeout = window.setTimeout(
      () => setLimitNotice(null),
      Math.max(1, limitNotice.expiresAt - Date.now())
    );
    return () => window.clearTimeout(timeout);
  }, [limitNotice]);

  // Restore the transcript on mount (i.e. when returning from another page).
  useEffect(() => {
    try {
      const stored =
        sessionStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(LEGACY_STORAGE_KEY);
      if (stored) {
        const restored = restoreThread(JSON.parse(stored));
        if (restored.length > 0) setMessages(restored);
      }
    } catch {
      // Corrupt or unavailable storage — start clean.
    }
    hydrated.current = true;
  }, []);

  // The tutorial's "Try it" fills in the message; sending it stays the user's move.
  const suggested = searchParams.get("ask");
  useEffect(() => {
    if (!suggested) return;
    setInput(suggested.slice(0, 200));
    inputRef.current?.focus();
    window.history.replaceState(null, "", window.location.pathname);
  }, [suggested]);

  useEffect(() => {
    setWelcome(pickWelcomeMessage());
  }, []);

  // Read client-only preferences after hydration. The server and first client
  // render intentionally use the same avatar so its SVG source cannot differ.
  useEffect(() => {
    try {
      const saved =
        localStorage.getItem("fezy:agent-config") ?? localStorage.getItem("muse:agent-config");
      if (!saved) return;

      // Older saves carry blob-avatar fields; those fall back to the defaults.
      const parsed = JSON.parse(saved) as Partial<Record<keyof AgentConfig, unknown>>;
      const savedName = typeof parsed.name === "string" ? parsed.name : "";
      setAgentConfig({
        name: savedName && savedName !== "Muse" && savedName !== "Fezy" ? savedName : DEFAULT_AGENT_CONFIG.name,
        mascot: isMascot(parsed.mascot) ? parsed.mascot : DEFAULT_AGENT_CONFIG.mascot,
        background: readChatBackground(parsed.background) ?? DEFAULT_AGENT_CONFIG.background
      });
    } catch {
      // Ignore corrupt or unavailable saved preferences.
    } finally {
      setAgentConfigReady(true);
    }
  }, []);

  // Persist only once saved preferences have been restored, preventing the
  // first default render from replacing a person's existing customization.
  useEffect(() => {
    if (!agentConfigReady) return;

    try {
      localStorage.setItem("fezy:agent-config", JSON.stringify(agentConfig));
    } catch {
      // Quota exceeded - keep going without persistence
    }
  }, [agentConfig, agentConfigReady]);

  // The chosen background fills the whole window, sidebar and tab bar included.
  useShellBackground(agentConfig.background);

  const handleAgentConfigSave = (config: AgentConfig) => {
    setAgentConfig(config);
  };

  // Persist after every change, but never before hydration (that would write
  // an empty array over a saved transcript on first render).
  useEffect(() => {
    if (!hydrated.current) return;

    // Drop transient "thinking" bubbles: they'd restore as permanent.
    const persistable = messages
      .filter((m) => !(m.role === "assistant" && m.kind === "thinking"))
      .slice(-MAX_PERSISTED);
    if (persistable.length > 0) {
      saveThread(persistable);
      return;
    }
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage is unavailable; there's nothing to clear.
    }
  }, [messages]);

  // Connection-specific starters stay gated on a real capability. Keep a few
  // site prompts available too, so a newly created or production workspace
  // never collapses into a lonely single chip while integrations load or are
  // intentionally skipped.
  const starters = useMemo(() => {
    const prompts: string[] = [];

    if (watching?.connected.supabase) {
      prompts.push("Check my database security");
      prompts.push("How many signups do I have?");
    }

    if (watching?.connected.github) {
      prompts.push("Show my recent commits");
    }

    if (watching?.connected.vercel) {
      prompts.push("Check deployment status");
    }

    if (watching?.connected.googleCalendar) {
      prompts.push("Summarize my week");
    }

    for (const prompt of [
      "Build me a landing page",
      "Make a launch video for my app",
      "Make a viral reel",
      "Make a carousel"
    ]) {
      if (prompts.length >= 4) break;
      prompts.push(prompt);
    }

    return prompts.slice(0, 4);
  }, [watching]);

  // A command tapped on a skill page arrives here as ?prompt=… — drop it into
  // the composer (not auto-sent; these actions are real).
  const promptParam = searchParams.get("prompt");

  useEffect(() => {
    if (promptParam) {
      setInput(promptParam);
      inputRef.current?.focus();
    }
  }, [promptParam]);

  /* The thread scroller lands the last message just above the composer. */
  const scrollToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    if (threadRef.current) {
      threadRef.current.scrollTo({ top: threadRef.current.scrollHeight, behavior });
    }
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  /* Only real gestures decide whether we keep following. Deriving this from
     scroll events instead would let our own smooth scroll un-follow itself on
     its way down, right when growing content needs us to keep up. */
  useEffect(() => {
    const check = (): void => {
      const gap =
        document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
      following.current = gap < 160;
    };

    window.addEventListener("wheel", check, { passive: true });
    window.addEventListener("touchmove", check, { passive: true });
    return () => {
      window.removeEventListener("wheel", check);
      window.removeEventListener("touchmove", check);
    };
  }, []);

  // The agent said something — follow it (skip on the empty initial render).
  useEffect(() => {
    if (messages.length === 0) return;
    following.current = true;
    scrollToBottom("smooth");
  }, [messages, scrollToBottom]);

  /* Results keep growing after their message commits: previews measure and
     rescale themselves, iframes load, tables reflow. The scroll above is
     computed against the pre-growth layout, so on its own it lands short and
     strands the reader above the answer — following the thread's size changes
     is what actually keeps the bottom in view. */
  useEffect(() => {
    const thread = threadRef.current;
    if (!thread) return undefined;

    const observer = new ResizeObserver(() => {
      // childElementCount, not state, so the observer is built once: an empty
      // thread must stay put or the mount-time callback scrolls past the
      // welcome screen.
      if (following.current && thread.childElementCount > 0) scrollToBottom();
    });
    observer.observe(thread);
    return () => observer.disconnect();
  }, [scrollToBottom]);

  const update = useCallback((id: string, patch: Partial<ChatMessage>) => {
    setMessages((current) =>
      current.map((m) => (m.id === id ? ({ ...m, ...patch } as ChatMessage) : m))
    );
  }, []);

  /**
   * The first reply is chosen locally, not generated. Marking it separately
   * also stops friendly filler from becoming context for the next route.
   */
  const makeAcknowledgement = useCallback((): Extract<ChatMessage, { kind: "acknowledgement" }> => {
    const text = pickPresetAcknowledgement(lastPresetAcknowledgement.current);
    lastPresetAcknowledgement.current = text;
    return { id: newId(), role: "assistant", kind: "acknowledgement", text };
  }, []);

  /** Adds an action to the thread. `asked` ones wait for a yes. */
  const queueIntent = useCallback((intent: IntentResult, asked = false): string => {
    const id = newId();
    setMessages((current) => [
      ...current,
      { id, role: "assistant", kind: "intent", intent, asked, status: asked ? "pending" : "running" }
    ]);
    return id;
  }, []);

  const run = useCallback(
    async (messageId: string, intent: IntentResult) => {
      update(messageId, { status: "running" } as Partial<ChatMessage>);
      const previousMotion = latestMotion(messagesRef.current);

      try {
        const result = await runTask(
          intent.skill as SkillName,
          intent.action,
          withThreadContext(intent, messagesRef.current),
          activeWorkspaceId ?? undefined
        );

        update(messageId, {
          status: result.success ? "done" : "failed",
          result: result.success
            ? intent.action === "edit_video"
              ? restoreResultAudio(result, previousMotion)
              : result
            : undefined,
          error: result.success ? undefined : result.error ?? result.message ?? "Something went wrong."
        } as Partial<ChatMessage>);
      } catch (e) {
        if (e instanceof TaskRateLimitError) {
          showLimitNotice("actions", e.retryAfterSeconds);
        }
        update(messageId, {
          status: "failed",
          error: getErrorMessage(e, "Something went wrong.")
        } as Partial<ChatMessage>);
      }
    },
    [activeWorkspaceId, showLimitNotice, update]
  );

  /**
   * The user signed off on something Fez showed them, by tapping or by saying
   * so. Fez answers the yes, then does it. Praise only fits things being made;
   * deleting a row gets a plain statement of what's happening.
   */
  const confirmAndRun = useCallback(
    (intent: IntentResult) => {
      let text = intentCopy(intent).running;
      if (makesContent(intent.skill)) {
        text = pickConfirmation(lastPresetAcknowledgement.current);
        lastPresetAcknowledgement.current = text;
      }
      setMessages((current) => [...current, { id: newId(), role: "assistant", kind: "acknowledgement", text }]);
      void run(queueIntent(intent), intent);
    },
    [queueIntent, run]
  );

  const approve = useCallback(
    (message: IntentMessage) => {
      update(message.id, { reaction: "up", status: "approved" } as Partial<ChatMessage>);
      confirmAndRun(message.intent);
    },
    [confirmAndRun, update]
  );

  const publishSite = useCallback(
    (site: SiteDraft) => {
      confirmAndRun({
        skill: "site-launcher",
        action: site.repo ? "update_site" : "create_site",
        parameters: { ...site }
      });
    },
    [confirmAndRun]
  );

  const addWaitlist = useCallback(
    (repo: string) => {
      queueIntent({ skill: "site-launcher", action: "add_waitlist", parameters: { repo } }, true);
    },
    [queueIntent]
  );

  const approveBrief = useCallback(
    (url: string, instructions: string, brief: CarouselBrief) => {
      confirmAndRun({
        skill: "carousel-maker",
        action: "create_carousel",
        parameters: { url, request: instructions, brief }
      });
    },
    [confirmAndRun]
  );

  const approveMotionBrief = useCallback(
    (url: string, instructions: string, brief: MotionBrief, skill: VideoSkill = "launch-video") => {
      confirmAndRun({ skill, action: "create_video", parameters: { url, request: instructions, brief } });
    },
    [confirmAndRun]
  );

  /**
   * A message with a video attached always goes to Clipping. What they typed
   * ("5 funny clips, facecam on top") still goes through the router so the
   * count, focus and layout are picked up; anything it doesn't read as a clip
   * request falls back to plain "find the best moments".
   */
  const sendVideo = useCallback(
    async (text: string, file: File) => {
      setInput("");
      setAttachment(null);
      setSending(true);
      handOffClipFile(file);
      const thinkingId = newId();
      setMessages((current) => [
        ...current,
        {
          id: newId(),
          role: "user",
          kind: "text",
          text,
          attachment: { name: file.name, size: file.size, type: file.type }
        },
        { id: thinkingId, role: "assistant", kind: "thinking" }
      ]);

      let intent: IntentResult = { skill: "stream-clipper", action: "clip_video", parameters: {} };
      try {
        if (text) {
          const body: Record<string, unknown> = {
            request: `${text}\n(The user attached a video file to clip.)`,
            recentContext: recentRouterContext(messages)
          };
          if (activeWorkspaceId) body.workspaceId = activeWorkspaceId;
          const res = await fetch("/api/intent", {
            method: "POST",
            headers: withJson(workspaceHeaders()),
            body: JSON.stringify(body)
          });
          const data = (await res.json().catch(() => ({}))) as IntentResponse | { error?: string };
          if (!isMounted.current) return;
          if (res.status === 429) {
            showLimitNotice("messages", retryAfterSeconds(data));
            const msg = "error" in data && data.error ? data.error : "Something went wrong.";
            update(thinkingId, { kind: "text", text: msg } as Partial<ChatMessage>);
            return;
          }
          if (res.ok && "skill" in data && data.skill === "stream-clipper") {
            intent = data as IntentResult;
          }
        }

        await waitForPresetResponse();
        if (!isMounted.current) return;
        const acknowledgement = makeAcknowledgement();
        update(thinkingId, { kind: acknowledgement.kind, text: acknowledgement.text } as Partial<ChatMessage>);
        void run(queueIntent(intent), intent);
      } catch (e) {
        update(thinkingId, {
          kind: "text",
          text: getErrorMessage(e, "Failed to reach the server.")
        } as Partial<ChatMessage>);
      } finally {
        setSending(false);
      }
    },
    [activeWorkspaceId, makeAcknowledgement, messages, queueIntent, run, showLimitNotice, update, workspaceHeaders]
  );

  const say = useCallback((text: string) => {
    setMessages((current) => [...current, { id: newId(), role: "assistant", kind: "text", text }]);
  }, []);

  /**
   * Answers that only make sense next to what Fez just showed: yes, no,
   * "launch it", "add a waitlist". Settled here, so they cost nothing and can't
   * be misread. Null means it's a new request for the router.
   */
  const resolveLocally = useCallback(
    (text: string): (() => void) | null => {
      const question = openQuestion(messages);

      if (question?.kind === "approval") {
        const { message } = question;
        // "Nice" is a fine yes to a draft. It isn't one to deleting a table.
        const yes = isDestructive(message.intent) ? isExplicitYes(text) : isApproval(text);
        if (yes) return () => approve(message);
        if (isDecline(text)) {
          return () => {
            update(message.id, { reaction: "down", status: "cancelled" } as Partial<ChatMessage>);
          };
        }
        return null;
      }

      if (question && isDecline(text)) {
        return () => say("No worries. Tell me what to change and I'll redo it.");
      }

      if (question?.kind === "carousel-brief" && isApproval(text)) {
        return () => approveBrief(question.url, question.instructions, question.brief);
      }
      if (question?.kind === "video-brief" && isApproval(text)) {
        return () => approveMotionBrief(question.url, question.instructions, question.brief, question.skill);
      }
      if (question?.kind === "site") {
        if (isPublishRequest(text)) return () => publishSite(question.site);
        // Going public deserves more than "nice": show exactly what would happen.
        if (isApproval(text)) {
          return () => {
            queueIntent(
              {
                skill: "site-launcher",
                action: question.site.repo ? "update_site" : "create_site",
                parameters: { ...question.site }
              },
              true
            );
          };
        }
      }

      if (WAITLIST_PHRASES.test(text)) {
        const repo = latestLiveRepo(messages);
        if (repo) return () => addWaitlist(repo);
      }
      return null;
    },
    [addWaitlist, approve, approveBrief, approveMotionBrief, messages, publishSite, queueIntent, say, update]
  );

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (sending) return;
      if (attachment) {
        await sendVideo(text, attachment);
        return;
      }
      if (!text) return;

      const reply = resolveLocally(text);

      // Numbers come straight from the database: no model, no daily allowance.
      if (!reply && isStatsQuestion(text)) {
        setInput("");
        setSending(true);
        const statsId = newId();
        setMessages((current) => [
          ...current,
          { id: newId(), role: "user", kind: "text", text },
          { id: statsId, role: "assistant", kind: "thinking" }
        ]);
        try {
          const res = await fetch("/api/stats", { cache: "no-store", headers: workspaceHeaders() });
          if (!res.ok) throw new Error("I couldn't read your numbers. Try again in a moment.");
          const stats = (await res.json()) as WorkspaceStats;
          if (!isMounted.current) return;
          update(statsId, { kind: "stats", text: summarizeStats(stats), stats } as Partial<ChatMessage>);
        } catch (e) {
          update(statsId, { kind: "text", text: getErrorMessage(e, "Failed to reach the server.") } as Partial<ChatMessage>);
        } finally {
          setSending(false);
        }
        return;
      }

      if (reply) {
        setInput("");
        setSending(true);
        setMessages((current) => [...current, { id: newId(), role: "user", kind: "text", text }]);
        await waitForPresetResponse();
        if (!isMounted.current) return;
        reply();
        setSending(false);
        return;
      }

      setInput("");
      setSending(true);
      const thinkingId = newId();

      setMessages((current) => [
        ...current,
        { id: newId(), role: "user", kind: "text", text },
        { id: thinkingId, role: "assistant", kind: "thinking" }
      ]);

      try {
        const body: Record<string, unknown> = {
          request: text,
          recentContext: recentRouterContext(messages)
        };
        if (activeWorkspaceId) body.workspaceId = activeWorkspaceId;

        const res = await fetch("/api/intent", {
          method: "POST",
          headers: withJson(workspaceHeaders()),
          body: JSON.stringify(body)
        });

        const data = (await res.json()) as IntentResponse | { error?: string };
        if (!isMounted.current) return;

        if (!res.ok) {
          if (res.status === 429) {
            showLimitNotice("messages", retryAfterSeconds(data));
          }
          const msg = "error" in data && data.error ? data.error : "Something went wrong.";
          update(thinkingId, { kind: "text", text: msg } as Partial<ChatMessage>);
          return;
        }

        const intent = data as IntentResponse;

        if ("unsupported" in intent) {
          update(
            thinkingId,
            { kind: "text", text: UNSUPPORTED_REQUEST_COPY } as Partial<ChatMessage>
          );
          return;
        }

        // A friendly acknowledgement is only appropriate after the router has
        // verified that Fez has a supported action for this request.
        await waitForPresetResponse();
        if (!isMounted.current) return;

        const acknowledgement = makeAcknowledgement();
        update(thinkingId, {
          kind: acknowledgement.kind,
          text: acknowledgement.text
        } as Partial<ChatMessage>);

        const asks = requiresApproval(intent);
        const intentId = queueIntent(intent, asks);
        if (!asks) void run(intentId, intent);
      } catch (e) {
        update(thinkingId, {
          kind: "text",
          text: getErrorMessage(e, "Failed to reach the server.")
        } as Partial<ChatMessage>);
      } finally {
        setSending(false);
      }
    },
    [
      activeWorkspaceId,
      attachment,
      sendVideo,
      makeAcknowledgement,
      messages,
      queueIntent,
      resolveLocally,
      run,
      sending,
      showLimitNotice,
      update,
      workspaceHeaders
    ]
  );

  /**
   * "Do this now?" on a calendar entry. The tap is the confirmation, so the
   * intent runs straight away — except destructive ones, which keep the usual
   * Run/Cancel step. The suggestion's prompt is shown as the user's message so
   * the thread reads the way it would have if they'd typed it.
   */
  const acceptSuggestion = useCallback(
    (suggestion: CalendarSuggestion) => {
      const { skill, action, params } = suggestion.intent;
      setMessages((current) => [
        ...current,
        { id: newId(), role: "user", kind: "text", text: suggestion.prompt }
      ]);

      const intent: IntentResult = { skill, action, parameters: params };
      const asks = isDestructive(intent);
      const id = queueIntent(intent, asks);
      if (!asks) void run(id, intent);
    },
    [queueIntent, run]
  );

  /** A video dropped anywhere on the chat is attached, same as picking it with +. */
  const [videoDragOver, setVideoDragOver] = useState(false);

  const attachVideo = useCallback((file: File | null | undefined) => {
    if (!file) return;
    if (!isVideoFile(file)) {
      setMessages((current) => [
        ...current,
        { id: newId(), role: "assistant", kind: "text", text: "I can only take video files for now — MP4 works best." }
      ]);
      return;
    }
    setAttachment(file);
    preloadAudioTools();
    inputRef.current?.focus();
  }, []);

  function isVideoDrag(e: React.DragEvent): boolean {
    return Array.from(e.dataTransfer.items ?? []).some(
      (item) => item.kind === "file" && (item.type.startsWith("video/") || item.type === "")
    );
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  }

  return (
    <div
      className={`imessage-container${videoDragOver ? " imessage-container--drop" : ""}`}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setVideoDragOver(false);
      }}
      onDragOver={(e) => {
        if (!isVideoDrag(e)) return;
        e.preventDefault();
        setVideoDragOver(true);
      }}
      onDrop={(e) => {
        setVideoDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        e.preventDefault();
        attachVideo(file);
      }}
    >
      {/* Apple Messages Navigation Header */}
      <div className="imessage-header">
        {/* Center: Fez avatar and contact pill */}
        <div className="imessage-contact-area">
          <button
            type="button"
            className="imessage-avatar-wrap"
            onClick={() => setShowConfigModal(true)}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
          >
            <FezAvatar className="imessage-avatar-img" mascot={agentConfig.mascot} size={52} />
          </button>
          <button
            type="button"
            className="imessage-contact-pill"
            onClick={() => setShowConfigModal(true)}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
          >
            <span className="imessage-contact-name">{agentConfig.name}</span>
            <ChevronRight size={12} strokeWidth={2.5} className="imessage-contact-chevron" />
          </button>
        </div>
      </div>

      {/* Scrollable Conversation Thread */}
      <div className="imessage-thread" ref={threadRef}>
        {timeString ? (
          <div className="imessage-meta-header">
            <p className="imessage-meta-time">Today at {timeString}</p>
          </div>
        ) : null}

        {/* Empty state — starters / suggested chips */}
        {!hasMessages ? (
          <div className="imessage-empty">
            {welcome ? (
              <p className="imessage-welcome-text">
                &ldquo;{welcome}&rdquo;
              </p>
            ) : null}
            <div className="imessage-starters-grid">
              {starters.map((prompt) => (
                <Button
                  className="imessage-starter-chip"
                  key={prompt}
                  size="md"
                  type="button"
                  onClick={() => {
                    setInput(prompt);
                    inputRef.current?.focus();
                  }}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((message) => {
          if (message.role === "user") {
            return (
              <div key={message.id} className="imessage-row imessage-row--user imessage-row--stack">
                {message.attachment ? (
                  <div className="file-chip">
                    <FileCard format={fileFormat(message.attachment)} />
                    <span className="file-chip__text">
                      <b>{message.attachment.name}</b>
                      <span>Video · {formatBytes(message.attachment.size)}</span>
                    </span>
                  </div>
                ) : null}
                {message.text ? (
                  <div className="imessage-bubble imessage-bubble--user">{message.text}</div>
                ) : null}
              </div>
            );
          }

          if (message.kind === "thinking") {
            return (
              <div key={message.id} className="imessage-row imessage-row--assistant">
                <TypingIndicator />
              </div>
            );
          }

          if (message.kind === "stats") {
            return (
              <div key={message.id} className="imessage-row imessage-row--assistant">
                <div className="imessage-bubble imessage-bubble--assistant imessage-bubble--result">
                  <p>{message.text}</p>
                  <StatsCard stats={message.stats} />
                </div>
              </div>
            );
          }

          if (message.kind === "text" || message.kind === "acknowledgement") {
            return (
              <div key={message.id} className="imessage-row imessage-row--assistant">
                <div className="imessage-bubble imessage-bubble--assistant">
                  {message.text}
                </div>
              </div>
            );
          }

          // Only actions Fez asked about are drawn as a question. Everything
          // else moves directly from the typing state to a result.
          if (!(message.asked ?? message.status === "pending")) {
            return (
              <div key={message.id} className="imessage-row imessage-row--assistant">
                {message.status === "running" ? (
                  <TypingIndicator label="Agent is working" />
                ) : null}

                {message.error ? (
                  <div className="imessage-bubble imessage-bubble--assistant imessage-bubble--result">
                    <p className="imessage-card-error" style={{ margin: 0 }}>
                      That didn&rsquo;t go through. {message.error}
                    </p>
                  </div>
                ) : null}

                {message.result ? (
                  <div className="imessage-bubble imessage-bubble--assistant imessage-bubble--result">
                    <ChatResult
                      onAddWaitlist={addWaitlist}
                      onApproveBrief={approveBrief}
                      onApproveMotionBrief={approveMotionBrief}
                      onPublishSite={publishSite}
                      onSuggestion={acceptSuggestion}
                      result={message.result}
                      resultKey={message.id}
                    />
                  </div>
                ) : null}
              </div>
            );
          }

          const copy = intentCopy(message.intent);
          return (
            <div key={message.id} className="imessage-row imessage-row--assistant">
              <div className="imessage-intent-stack">
                <div className="imessage-card">
                  <p className="imessage-card-request">{copy.request}</p>

                  {message.status === "pending" && isDestructive(message.intent) ? (
                    <div className="imessage-card-warning">
                      <AlertTriangle size={14} />
                      <span>This makes a permanent change and can&rsquo;t be undone.</span>
                    </div>
                  ) : null}

                  {message.status === "pending" ? (
                    <div className="imessage-card-actions">
                      <button
                        aria-label="Approve this action"
                        className="imessage-approval-button imessage-approval-button--up"
                        title="Approve"
                        type="button"
                        onClick={() => {
                          approve(message);
                        }}
                      >
                        <FaRegThumbsUp size={17} />
                      </button>
                      <button
                        aria-label="Decline this action"
                        className="imessage-approval-button imessage-approval-button--down"
                        title="Decline"
                        type="button"
                        onClick={() =>
                          update(
                            message.id,
                            { reaction: "down", status: "cancelled" } as Partial<ChatMessage>
                          )
                        }
                      >
                        <FaRegThumbsDown size={17} />
                      </button>
                    </div>
                  ) : null}

                  {message.status === "cancelled" ? (
                    <p className="imessage-card-status">{copy.cancelled}</p>
                  ) : null}
                </div>

                {message.reaction ? (
                  <span
                    aria-label={message.reaction === "up" ? "Approved" : "Declined"}
                    className={`imessage-reaction imessage-reaction--${message.reaction}`}
                    role="img"
                  >
                    {message.reaction === "up"
                      ? <FaThumbsUp size={13} />
                      : <FaThumbsDown size={13} />}
                  </span>
                ) : null}
              </div>

              {/* Running state is its own bubble — the confirmation card stays frozen */}
              {message.status === "running" ? (
                <div className="imessage-row imessage-row--assistant" style={{ marginTop: 6 }}>
                  <TypingIndicator label="Agent is working" />
                </div>
              ) : null}

              {/* Result and error render as their own bubble beneath the confirmation card */}
              {message.error ? (
                <div className="imessage-bubble imessage-bubble--assistant imessage-bubble--result">
                  <p className="imessage-card-error" style={{ margin: 0 }}>
                    That didn&rsquo;t go through. {message.error}
                  </p>
                </div>
              ) : null}

              {message.result ? (
                <div className="imessage-bubble imessage-bubble--assistant imessage-bubble--result">
                  <ChatResult
                    onAddWaitlist={addWaitlist}
                    onApproveBrief={approveBrief}
                    onApproveMotionBrief={approveMotionBrief}
                    onPublishSite={publishSite}
                    onSuggestion={acceptSuggestion}
                    result={message.result}
                    resultKey={message.id}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Apple Messages Bottom Composer */}
      <div className={`imessage-composer${attachment ? " imessage-composer--attached" : ""}`}>
        {attachment ? (
          <div className="imessage-composer__attachment">
            <div className="file-chip">
              <FileCard format={fileFormat(attachment)} size="sm" />
              <span className="file-chip__text">
                <b>{attachment.name}</b>
                <span>Video · {formatBytes(attachment.size)}</span>
              </span>
              <button
                aria-label={`Remove ${attachment.name}`}
                className="file-chip__remove"
                onClick={() => setAttachment(null)}
                type="button"
              >
                <X size={12} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        ) : null}
        {limitNotice ? (
          <div className="imessage-limit-banner" role="alert">
            <AlertTriangle aria-hidden="true" size={15} style={{ flexShrink: 0 }} />
            <p style={{ margin: 0, flex: 1 }}>
              <strong>{limitNotice.kind === "messages" ? "Message limit reached." : "Action limit reached."}</strong>{" "}
              You&rsquo;ve used today&rsquo;s allowance. Try again after {retryTime(limitNotice.expiresAt)}.
            </p>
            <Button
              aria-label="Dismiss rate limit notice"
              icon={<X size={14} />}
              size="sm"
              type="button"
              onClick={() => setLimitNotice(null)}
            />
          </div>
        ) : null}

        <Button
          aria-label="Attach a video"
          className="imessage-plus"
          disabled={sending}
          icon={<Plus size={18} strokeWidth={2.5} />}
          onClick={() => fileInputRef.current?.click()}
          title="Attach a video to clip"
        />
        <input
          accept="video/*,.mkv"
          hidden
          onChange={(e) => {
            attachVideo(e.target.files?.[0]);
            e.target.value = "";
          }}
          ref={fileInputRef}
          type="file"
        />

        <LinkAwareInput
          aria-label={`Message ${agentConfig.name}`}
          className="imessage-input"
          disabled={sending}
          onKeyDown={handleKeyDown}
          onValueChange={setInput}
          placeholder={attachment ? "How should I clip it? (or just send)" : "Ask away…"}
          ref={inputRef}
          size="lg"
          trailing={
            input.trim() || attachment ? (
              <Button
                aria-label="Send message"
                className="imessage-send"
                disabled={sending}
                icon={<ArrowUp size={16} strokeWidth={2.75} />}
                onClick={() => void send(input)}
                size="sm"
                variant="filled"
              />
            ) : (
              <VoiceInput
                disabled={sending}
                onTranscript={(text) => {
                  setInput(text);
                  inputRef.current?.focus();
                }}
                className="imessage-mic-btn"
              />
            )
          }
          value={input}
        />
      </div>

      <AgentConfigModal
        isOpen={showConfigModal}
        onClose={() => setShowConfigModal(false)}
        config={agentConfig}
        onSave={handleAgentConfigSave}
      />
    </div>
  );
}
