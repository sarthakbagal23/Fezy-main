import { NextResponse } from "next/server";
import { requireAuth } from "../../../../../../lib/auth";
import { getWorkspaceForUser } from "../../../../../../lib/workspaces";
import { getSupabaseServiceClient } from "../../../../../../lib/supabase";

type RouteContext = {
  params: Promise<{ workspaceId: string }>;
};

type ValidateBody = {
  url?: string;
  serviceRoleKey?: string;
};

type ValidationResult = {
  ok: boolean;
  projectRef: string | null;
  projectName: string | null;
  error?: string;
};

function extractProjectRef(url: string): string | null {
  try {
    const hostname = new URL(url).hostname;
    const match = hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * POST /api/workspaces/[workspaceId]/connections/validate
 *
 * Validates a Supabase connection by making a real API call.
 * Does NOT persist anything — call PUT /connections to save.
 */
export async function POST(
  request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const { workspaceId } = await context.params;
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await getWorkspaceForUser(
      supabase,
      workspaceId,
      user.id
    );

    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    const body = (await request.json()) as ValidateBody;

    if (!body.url || !body.serviceRoleKey) {
      return NextResponse.json<ValidationResult>(
        { ok: false, projectRef: null, projectName: null, error: "URL and service role key are required." },
        { status: 400 }
      );
    }

    const projectRef = extractProjectRef(body.url);

    if (!projectRef) {
      return NextResponse.json<ValidationResult>(
        { ok: false, projectRef: null, projectName: null, error: "URL must be a valid Supabase project URL (e.g. https://abcdef.supabase.co)." },
        { status: 400 }
      );
    }

    // Probe the project's own REST API to confirm the service role key is valid.
    // GET /rest/v1/ returns the OpenAPI schema — requires a valid service role key.
    // This is the correct endpoint for a service role key (NOT the management API).
    const probe = await fetch(
      `${body.url.replace(/\/$/, "")}/rest/v1/`,
      {
        headers: {
          Authorization: `Bearer ${body.serviceRoleKey}`,
          apikey: body.serviceRoleKey,
          "Content-Type": "application/json",
        },
      }
    );

    if (!probe.ok) {
      const status = probe.status;
      if (status === 401 || status === 403) {
        return NextResponse.json<ValidationResult>(
          { ok: false, projectRef, projectName: null, error: "Invalid service role key. Check it in your Supabase project settings under API." },
          { status: 200 }
        );
      }
      if (status === 404) {
        return NextResponse.json<ValidationResult>(
          { ok: false, projectRef, projectName: null, error: "Project not found. Double-check your project URL." },
          { status: 200 }
        );
      }
      return NextResponse.json<ValidationResult>(
        { ok: false, projectRef, projectName: null, error: `Supabase returned ${status}. Check your URL and key.` },
        { status: 200 }
      );
    }

    // Key is valid — use the project ref as the name since we no longer call the management API
    return NextResponse.json<ValidationResult>({
      ok: true,
      projectRef,
      projectName: projectRef,
      error: undefined,
    });
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json(
      { ok: false, projectRef: null, projectName: null, error: "Validation failed." },
      { status: 500 }
    );
  }
}
