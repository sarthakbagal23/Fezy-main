import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { cleanBrandProfile, readBrandProfile } from "../../../lib/brand";
import { parseJsonBody, RequestBodyError } from "../../../lib/request-body";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";

const MAX_BRAND_BODY_BYTES = 4_000;
const NOT_READY = "Saving a profile needs the latest database update.";

/** GET /api/brand — the saved profile for the active workspace. */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    return NextResponse.json(await readBrandProfile(supabase, workspace.id));
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Failed to load your product profile." }, { status: 500 });
  }
}

/** PUT /api/brand — replaces the profile. Empty fields are forgotten. */
export async function PUT(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const profile = cleanBrandProfile(await parseJsonBody<unknown>(request, MAX_BRAND_BODY_BYTES));
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const { error } = await supabase.from("workspaces").update({ brand_profile: profile }).eq("id", workspace.id);
    if (error) {
      console.error("Failed to save brand profile:", error.message);
      return NextResponse.json({ error: NOT_READY }, { status: 503 });
    }
    return NextResponse.json({ profile, available: true });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Failed to save your product profile." }, { status: 500 });
  }
}
