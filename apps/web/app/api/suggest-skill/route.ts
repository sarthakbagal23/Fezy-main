import { NextResponse } from "next/server";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { DAILY_SUBMISSION_LIMIT, enforceIpRateLimit } from "../../../lib/rate-limit";

type SuggestBody = {
  name?: unknown;
  description?: unknown;
};

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const rate = await enforceIpRateLimit(request, {
      bucket: "suggestion",
      limit: DAILY_SUBMISSION_LIMIT
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many submissions from this network. Please try again later." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as SuggestBody;

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Skill name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (name.length > 100) {
      return NextResponse.json(
        { error: "Skill name must be under 100 characters." },
        { status: 400 }
      );
    }

    if (!description || description.length < 10) {
      return NextResponse.json(
        { error: "Please add a bit more detail in the description." },
        { status: 400 }
      );
    }

    if (description.length > 1000) {
      return NextResponse.json(
        { error: "Description must be under 1000 characters." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServiceClient();

    const { error } = await supabase.from("skill_suggestions").insert({
      name,
      description,
      created_at: new Date().toISOString()
    });

    if (error) {
      return NextResponse.json(
        { error: "Could not save your suggestion. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
