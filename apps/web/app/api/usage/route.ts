import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { getAgentUsage } from "../../../lib/rate-limit";

/** Daily account allowance for the sidebar and Settings page. */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    return NextResponse.json(await getAgentUsage(user.id, user.email));
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Failed to load usage." }, { status: 500 });
  }
}
