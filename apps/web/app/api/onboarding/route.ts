import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import {
  getOnboardingState,
  isOnboardingComplete,
  markOnboardingComplete,
  ONBOARDED_COOKIE,
  resetOnboarding,
  saveOnboardingState,
  type OnboardingState
} from "../../../lib/onboarding";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";

/**
 * GET /api/onboarding — completion flag plus any saved progress, so a user who
 * dropped mid-flow resumes on the step they left.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const completed = await isOnboardingComplete(supabase, user.id);
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const state = await getOnboardingState(supabase, workspace.id);

    return NextResponse.json({ completed, state, workspaceId: workspace.id });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load onboarding state." }, { status: 500 });
  }
}

/**
 * POST /api/onboarding — mark onboarding complete for the user's workspace.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const stored = await markOnboardingComplete(supabase, workspace.id);
    const response = NextResponse.json({ ok: true, stored });

    // Belt and braces: if the column can't record completion, the cookie still
    // gets the user out of the flow instead of looping them through it forever.
    response.cookies.set(ONBOARDED_COOKIE, user.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365
    });

    return response;
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to update onboarding state." }, { status: 500 });
  }
}

/**
 * PATCH /api/onboarding — persist progress through the flow.
 */
export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as { state?: OnboardingState };
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const state = await saveOnboardingState(supabase, workspace.id, body.state ?? {});

    return NextResponse.json({ state });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to save onboarding state." }, { status: 500 });
  }
}

/**
 * DELETE /api/onboarding — clear completion so the intro can be replayed.
 */
export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    await resetOnboarding(supabase, workspace.id);

    // The cookie is a completion marker too — replay has to clear it.
    const response = NextResponse.json({ ok: true });
    response.cookies.delete(ONBOARDED_COOKIE);

    return response;
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to reset onboarding." }, { status: 500 });
  }
}
