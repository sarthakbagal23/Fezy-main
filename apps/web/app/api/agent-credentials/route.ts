import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import {
  deleteUserProviderCredential,
  getAgentCredentialStatus,
  isAgentCredentialProvider,
  saveUserApiKey,
  verifyProviderApiKey,
  type AgentCredentialProvider
} from "../../../lib/agent-credentials";
import { parseJsonBody, RequestBodyError } from "../../../lib/request-body";
import { getSupabaseServiceClient } from "../../../lib/supabase";

type SaveAgentCredentialBody = { provider?: unknown; apiKey?: unknown };

const MAX_CREDENTIAL_BODY_BYTES = 2_000;
const UNKNOWN_PROVIDER_ERROR = 'Unknown key provider. Use "groq" or "fish".';

function requestedProvider(value: unknown): AgentCredentialProvider | null {
  // Older clients send no provider; they mean the Groq key.
  if (value === undefined || value === null || value === "") return "groq";
  return isAgentCredentialProvider(value) ? value : null;
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const status = await getAgentCredentialStatus(getSupabaseServiceClient(), user.id);
    return NextResponse.json(status);
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Failed to load personal AI key status." }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = await parseJsonBody<SaveAgentCredentialBody>(request, MAX_CREDENTIAL_BODY_BYTES);
    const provider = requestedProvider(body.provider);
    if (!provider) {
      return NextResponse.json({ error: UNKNOWN_PROVIDER_ERROR }, { status: 400 });
    }

    const apiKey = await verifyProviderApiKey(provider, body.apiKey);
    const supabase = getSupabaseServiceClient();
    await saveUserApiKey(supabase, user.id, provider, apiKey);
    return NextResponse.json(await getAgentCredentialStatus(supabase, user.id), { status: 201 });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save personal AI key." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const provider = requestedProvider(searchParams.get("provider"));
    if (!provider) {
      return NextResponse.json({ error: UNKNOWN_PROVIDER_ERROR }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    await deleteUserProviderCredential(supabase, user.id, provider);
    return NextResponse.json(await getAgentCredentialStatus(supabase, user.id));
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to remove personal AI key." },
      { status: 500 }
    );
  }
}
