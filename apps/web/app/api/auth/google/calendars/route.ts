import { NextResponse } from "next/server";
import { requireAuth } from "../../../../../lib/auth";
import {
  ensureFreshGoogleToken,
  type GoogleCalendarConnectionConfig
} from "../../../../../lib/google-connection";
import { listGoogleCalendars } from "../../../../../lib/google-oauth";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import {
  decryptConnectionConfig,
  listConnectionsForWorkspace,
  requireWorkspaceForUser,
  upsertConnection
} from "../../../../../lib/workspaces";

type SelectCalendarBody = {
  workspaceId?: string;
  calendarId: string;
  calendarName?: string;
  timeZone?: string | null;
};

async function loadGoogleConfig(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  workspaceId: string
): Promise<GoogleCalendarConnectionConfig | null> {
  const connections = await listConnectionsForWorkspace(supabase, workspaceId);
  const google = connections.find((c) => c.provider === "google-calendar");

  return google
    ? (decryptConnectionConfig("google-calendar", google.config) as GoogleCalendarConnectionConfig)
    : null;
}

/**
 * GET /api/auth/google/calendars
 *
 * Lists the calendars the stored token can read (token refreshed server-side).
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const config = await loadGoogleConfig(supabase, workspace.id);

    if (!config?.accessToken && !config?.refreshToken) {
      return NextResponse.json({ error: "Google Calendar is not connected." }, { status: 400 });
    }

    const { accessToken } = await ensureFreshGoogleToken(supabase, workspace.id, config);
    const calendars = await listGoogleCalendars(accessToken);

    return NextResponse.json({
      calendars,
      selectedCalendarId: config.calendarId ?? null
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load calendars." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/auth/google/calendars
 *
 * Saves the chosen calendar (and its time zone) into the stored connection.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as SelectCalendarBody;

    if (!body.calendarId) {
      return NextResponse.json({ error: "calendarId is required." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(
      supabase,
      user.id,
      request,
      body.workspaceId ?? null
    );
    const config = await loadGoogleConfig(supabase, workspace.id);

    if (!config?.accessToken && !config?.refreshToken) {
      return NextResponse.json({ error: "Google Calendar is not connected." }, { status: 400 });
    }

    const connection = await upsertConnection(supabase, workspace.id, "google-calendar", {
      ...config,
      calendarId: body.calendarId,
      calendarName: body.calendarName?.trim() || body.calendarId,
      timeZone: body.timeZone ?? config.timeZone ?? null
    });

    return NextResponse.json({
      connection: {
        id: connection.id,
        provider: connection.provider,
        calendarId: body.calendarId
      }
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save calendar." },
      { status: 500 }
    );
  }
}
