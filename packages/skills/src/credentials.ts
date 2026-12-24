import type { SkillName, WorkspaceConnections } from "@muse/shared";

/**
 * Maps a workspace's connections to the credential shape a skill expects.
 *
 * Pure and transport-agnostic: the backend uses it to execute tasks inline,
 * and the (parked) local agent uses it when credentials arrive in a dispatch
 * payload. Skills themselves report a clear error when something is missing,
 * so absent connections simply produce an empty/partial credential object.
 */
export function resolveSkillCredentials(
  skill: SkillName,
  connections: WorkspaceConnections | undefined
): Record<string, unknown> {
  if (skill === "database-guardian") {
    const supabase = connections?.supabase;

    if (!supabase) {
      return {};
    }

    return {
      url: supabase.url,
      serviceRoleKey: supabase.serviceRoleKey,
      accessToken: supabase.accessToken
    };
  }

  if (skill === "codebase-patcher") {
    const resolved: Record<string, unknown> = {};

    if (connections?.github?.accessToken) {
      resolved.accessToken = connections.github.accessToken;
    }

    if (connections?.github?.selectedRepos?.length) {
      resolved.selectedRepos = connections.github.selectedRepos;
    }

    if (connections?.vercel?.token) {
      resolved.vercelToken = connections.vercel.token;
    }

    if (connections?.vercel?.projectId) {
      resolved.vercelProjectId = connections.vercel.projectId;
    }

    if (connections?.vercel?.teamId) {
      resolved.vercelTeamId = connections.vercel.teamId;
    }

    return resolved;
  }

  if (skill === "site-launcher") {
    const resolved: Record<string, unknown> = {};

    // Needs GitHub to create the repo and Vercel to host it. The Groq key is
    // injected by the backend (it is server config, not a user connection).
    if (connections?.github?.accessToken) {
      resolved.accessToken = connections.github.accessToken;
    }

    if (connections?.github?.selectedRepos?.length) {
      resolved.selectedRepos = connections.github.selectedRepos;
    }

    if (connections?.vercel?.token) {
      resolved.vercelToken = connections.vercel.token;
    }

    if (connections?.vercel?.teamId) {
      resolved.vercelTeamId = connections.vercel.teamId;
    }

    // Supabase powers the waitlist actions only. `supabaseAccessToken` is
    // renamed so it can't be confused with the GitHub token above.
    if (connections?.supabase) {
      resolved.url = connections.supabase.url;
      resolved.serviceRoleKey = connections.supabase.serviceRoleKey;
      resolved.supabaseAccessToken = connections.supabase.accessToken;
    }

    return resolved;
  }

  if (skill === "calendar-scout") {
    const calendar = connections?.googleCalendar;

    if (!calendar) {
      return {};
    }

    // `capabilities` (which other providers are connected) is added by the
    // backend — it's what gates the "Do this now?" suggestions.
    return {
      accessToken: calendar.accessToken,
      calendarId: calendar.calendarId,
      timeZone: calendar.timeZone
    };
  }

  // carousel-maker, launch-video and viral-reel need no user connection; their Groq key is server config
  // injected by the backend, like site-launcher's.

  return {};
}
