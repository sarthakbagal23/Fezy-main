import { getSupabaseServiceClient } from "./supabase";

/** Default number of public submissions allowed in a short IP window. */
export const DAILY_SUBMISSION_LIMIT = 10;

/**
 * Best-effort client IP extraction. On Vercel, `x-forwarded-for` is set by the
 * platform and cannot be spoofed by the client; the first entry is the origin IP.
 */
export function getClientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp?.trim()) return realIp.trim();

  return null;
}

export type RateLimitResult =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number };

export type AgentRateLimitResult =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number };

// Two fixed windows make this predictable for people and effective against
// bursts: a user can have a normal back-and-forth, but cannot burn through a
// model/provider budget with automation. These can be tuned per deployment.
const AGENT_REQUESTS_PER_MINUTE = Number(process.env.AGENT_REQUESTS_PER_MINUTE ?? 12);
const AGENT_REQUESTS_PER_DAY = Number(process.env.AGENT_REQUESTS_PER_DAY ?? 2);
const TASK_EXECUTIONS_PER_MINUTE = Number(process.env.TASK_EXECUTIONS_PER_MINUTE ?? 6);
const TASK_EXECUTIONS_PER_DAY = Number(process.env.TASK_EXECUTIONS_PER_DAY ?? 2);

/**
 * A server-only, exact-email allowlist for founders and internal test accounts.
 * This is deliberately an environment variable rather than client data or a
 * public profile field: only Supabase's verified user record is considered.
 */
export function hasUnlimitedAgentUsage(email: string | null | undefined): boolean {
  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail) return false;

  const allowedEmails = (process.env.FEZY_UNLIMITED_USAGE_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  return allowedEmails.includes(normalizedEmail);
}

type BucketResult = { allowed?: unknown; remaining?: unknown; reset_at?: unknown };

export type AgentUsage = {
  messages: { used: number; limit: number; remaining: number; unlimited: boolean };
  actions: { used: number; limit: number; remaining: number; unlimited: boolean };
  resetsAt: string;
};

function safeLimit(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function utcDayWindow(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

/** The daily allowance the client can display alongside the enforced counters. */
export function getAgentUsageLimits(): { messages: number; actions: number } {
  return {
    messages: safeLimit(AGENT_REQUESTS_PER_DAY, 2),
    actions: safeLimit(TASK_EXECUTIONS_PER_DAY, 2)
  };
}

/** Reads today's counters without consuming any budget. */
export async function getAgentUsage(userId: string, email?: string | null): Promise<AgentUsage> {
  const window = utcDayWindow();

  if (hasUnlimitedAgentUsage(email)) {
    return {
      messages: { used: 0, limit: 0, remaining: 0, unlimited: true },
      actions: { used: 0, limit: 0, remaining: 0, unlimited: true },
      resetsAt: window.end
    };
  }

  const supabase = getSupabaseServiceClient();
  const limits = getAgentUsageLimits();
  const { data, error } = await supabase
    .from("user_rate_limit_buckets")
    .select("bucket, count")
    .eq("user_id", userId)
    .in("bucket", ["agent_day", "task_day"])
    .gte("window_start", window.start)
    .lt("window_start", window.end);

  if (error) throw new Error(error.message);

  let messageCount = 0;
  let actionCount = 0;

  for (const row of (data ?? []) as Array<{ bucket?: unknown; count?: unknown }>) {
    const count = typeof row.count === "number" ? row.count : 0;
    if (row.bucket === "agent_day") messageCount = count;
    if (row.bucket === "task_day") actionCount = count;
  }

  return {
    messages: {
      used: messageCount,
      limit: limits.messages,
      remaining: Math.max(limits.messages - messageCount, 0),
      unlimited: false
    },
    actions: {
      used: actionCount,
      limit: limits.actions,
      remaining: Math.max(limits.actions - actionCount, 0),
      unlimited: false
    },
    resetsAt: window.end
  };
}

function retryAfter(resetAt: unknown): number {
  const timestamp = typeof resetAt === "string" ? Date.parse(resetAt) : Number.NaN;
  return Number.isFinite(timestamp)
    ? Math.max(1, Math.ceil((timestamp - Date.now()) / 1000))
    : 60;
}

async function enforceUserBucket(
  userId: string,
  bucket: "agent_minute" | "agent_day" | "task_minute" | "task_day",
  limit: number
): Promise<AgentRateLimitResult> {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase.rpc("enforce_user_rate_limit", {
    p_user_id: userId,
    p_bucket: bucket,
    p_limit: limit
  });

  if (error) {
    // Unlike public-form limits, this must fail closed: these routes can spend
    // money. A missing migration or database incident must not become an
    // unlimited paid-API bypass.
    console.error("enforce_user_rate_limit failed", error);
    return { allowed: false, retryAfterSeconds: 60 };
  }

  const result = (data ?? {}) as BucketResult;
  if (result.allowed === true) {
    return { allowed: true, remaining: Number(result.remaining ?? 0) };
  }

  return { allowed: false, retryAfterSeconds: retryAfter(result.reset_at) };
}

/** Limit model-routing messages before a Groq request is made. */
export async function enforceAgentRequestRateLimit(
  userId: string,
  email?: string | null
): Promise<AgentRateLimitResult> {
  if (hasUnlimitedAgentUsage(email)) {
    return { allowed: true, remaining: Number.MAX_SAFE_INTEGER };
  }

  const minute = await enforceUserBucket(
    userId,
    "agent_minute",
    safeLimit(AGENT_REQUESTS_PER_MINUTE, 12)
  );
  if (!minute.allowed) return minute;

  return enforceUserBucket(userId, "agent_day", safeLimit(AGENT_REQUESTS_PER_DAY, 2));
}

/** Limit real skill executions, which may call Groq, GitHub, Vercel, or Supabase. */
export async function enforceTaskExecutionRateLimit(
  userId: string,
  email?: string | null
): Promise<AgentRateLimitResult> {
  if (hasUnlimitedAgentUsage(email)) {
    return { allowed: true, remaining: Number.MAX_SAFE_INTEGER };
  }

  const minute = await enforceUserBucket(
    userId,
    "task_minute",
    safeLimit(TASK_EXECUTIONS_PER_MINUTE, 6)
  );
  if (!minute.allowed) return minute;

  return enforceUserBucket(userId, "task_day", safeLimit(TASK_EXECUTIONS_PER_DAY, 2));
}

/**
 * Enforces a short, per-IP public-form limit. This fails closed in production:
 * an unavailable limiter must not turn into an automated account/email abuse
 * bypass. Local development can run without a proxy-provided client IP.
 */
export async function enforceIpRateLimit(
  request: Request,
  options: { bucket: "signup" | "otp_verify" | "suggestion"; limit: number; windowSeconds?: number }
): Promise<RateLimitResult> {
  const ip = getClientIp(request);
  if (!ip) {
    return process.env.NODE_ENV === "production"
      ? { allowed: false, retryAfterSeconds: 60 }
      : { allowed: true, remaining: options.limit };
  }

  try {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.rpc("enforce_public_rate_limit", {
      p_ip: ip,
      p_bucket: options.bucket,
      p_limit: options.limit,
      p_window_seconds: options.windowSeconds ?? 600
    });

    if (error) {
      console.error("enforce_public_rate_limit failed", error);
      return { allowed: false, retryAfterSeconds: 60 };
    }

    const result = (data ?? {}) as BucketResult;
    if (result.allowed === true) return { allowed: true, remaining: Number(result.remaining ?? 0) };
    return { allowed: false, retryAfterSeconds: retryAfter(result.reset_at) };
  } catch (err) {
    console.error("enforce_public_rate_limit threw", err);
    return { allowed: false, retryAfterSeconds: 60 };
  }
}
