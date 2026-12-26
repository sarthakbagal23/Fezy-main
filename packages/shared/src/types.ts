export type TaskStatus =
  | "pending"
  | "dispatched"
  | "running"
  | "complete"
  | "failed"
  | "timeout";

export type SkillName =
  | "database-guardian"
  | "codebase-patcher"
  | "site-launcher"
  | "calendar-scout"
  | "carousel-maker"
  | "launch-video"
  | "viral-reel"
  | "stream-clipper";

export type SkillStatus = "available" | "coming-soon" | "beta";

export type SkillCategory =
  | "database"
  | "development"
  | "productivity"
  | "content"
  | "education";

export type SkillMetadata = {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  actions: string[];
  status: SkillStatus;
  category: SkillCategory;
};

export type ConnectionProvider = "github" | "supabase" | "vercel" | "google-calendar" | "linkedin";

export type ConnectionStatus = "connected" | "disconnected" | "error";

export type Workspace = {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  createdAt: string;
  updatedAt: string;
};

export type Connection = {
  id: string;
  workspaceId: string;
  provider: ConnectionProvider;
  config: Record<string, unknown>;
  status: ConnectionStatus;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceConnections = {
  github?: {
    accessToken: string;
    /**
     * "owner/repo" strings the user picked at connect time. Lets skills default
     * the repository so natural-language commands don't have to name it.
     */
    selectedRepos?: string[];
  };
  supabase?: {
    url: string;
    serviceRoleKey: string;
    accessToken?: string;
  };
  vercel?: {
    token: string;
    projectId: string;
    /** Present when the project lives under a Vercel team; required by the API. */
    teamId?: string;
  };
  googleCalendar?: {
    /** Short-lived; the backend refreshes it before every use. */
    accessToken: string;
    /** Which calendar to read. "primary" unless the user picked another. */
    calendarId: string;
    /** IANA zone of the chosen calendar — day boundaries are computed in it. */
    timeZone?: string;
    /** The Google account, for display only. */
    email?: string;
  };
};

export type TaskResult = {
  success: boolean;
  data?: unknown;
  message?: string;
  error?: string;
};

export type Task = {
  id: string;
  workspaceId: string;
  createdBy?: string;
  agentId?: string;
  skill: SkillName;
  action: string;
  params: Record<string, unknown>;
  status: TaskStatus;
  result?: TaskResult;
  error?: string;
  connections?: WorkspaceConnections;
  createdAt: string;
  updatedAt: string;
};

export type SkillAction = {
  skill: SkillName;
  action: string;
  params: Record<string, unknown>;
};

export type AgentStatus = "online" | "offline" | "busy";

export type AgentInfo = {
  agentId: string;
  workspaceId: string;
  machineName: string;
  status: AgentStatus;
  lastSeen: string;
  version: string;
};

// ── Guardian (monitoring) ───────────────────────────────────────────────────

export type FindingSeverity = "critical" | "warning" | "info";

export type FindingStatus = "open" | "resolved" | "dismissed";

/** If present, the UI can offer a one-tap fix that runs this skill action. */
export type FindingRemediation = {
  skill: SkillName;
  action: string;
  params: Record<string, unknown>;
};

/**
 * A finding as produced by an agent-side check and reported to the backend.
 * Identity for reconciliation is (checkId, resource) within a workspace.
 */
export type MonitorFinding = {
  checkId: string;
  severity: FindingSeverity;
  title: string;
  detail: string;
  resource: string;
  remediation?: FindingRemediation;
};

/** A stored finding as returned by the API to the dashboard. */
export type Finding = MonitorFinding & {
  id: string;
  workspaceId: string;
  status: FindingStatus;
  firstSeen: string;
  lastSeen: string;
  resolvedAt?: string;
};

/** A browser Web Push subscription, as persisted per workspace. */
export type PushSubscriptionRecord = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

// ── Intent Router ──────────────────────────────────────────────────────────

/** Per-action metadata with parameter hints for the Intent Router prompt */
export type SkillActionMeta = {
  name: string;
  description: string;
  parameters: string[];   // e.g. ["table", "column"]
  examples?: string[];    // e.g. ["Enable RLS on users"]
  /** Irreversible (deletes data, force-pushes, etc.) — the UI warns first. */
  destructive?: boolean;
};

/** Metadata exposed by each skill so the Intent Router can build its prompt */
export type SkillRouterMeta = {
  id: string;
  name: string;
  description: string;
  actions: SkillActionMeta[];
};

/** Successful intent resolution */
export type IntentResult = {
  skill: string;
  action: string;
  parameters: Record<string, unknown>;
};

/** No matching action found */
export type IntentUnsupported = {
  unsupported: true;
  message?: string;
};

/** Union of all possible intent responses */
export type IntentResponse = IntentResult | IntentUnsupported;

// ── Calendar Scout ─────────────────────────────────────────────────────────

/** One calendar entry, normalised from the Google Calendar API. */
export type CalendarEvent = {
  id: string;
  title: string;
  /** ISO instant, or a YYYY-MM-DD date for all-day events. */
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  description?: string;
  htmlLink?: string;
  /** Attendee count, when the event has any besides the user. */
  attendees?: number;
};

/**
 * A calendar entry Muse could act on itself — surfaced in chat as a
 * "Do this now?" follow-up. Carries a ready-to-run intent so accepting it
 * needs no second routing call.
 */
export type CalendarSuggestion = {
  eventId: string;
  eventTitle: string;
  /** What Muse would do, in the imperative: "build a landing page for X". */
  label: string;
  /** The request as the user might have typed it — shown as their message. */
  prompt: string;
  intent: SkillAction;
};
