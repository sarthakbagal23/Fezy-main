/**
 * One-off backfill: encrypt any plaintext secrets already sitting in the
 * `connections.config` column.
 *
 * Idempotent and safe to re-run: a row whose secrets are already in the `v1:`
 * form is skipped. Nothing about a secret's *value* is ever logged.
 *
 * Usage (from apps/web):
 *   npm run encrypt-credentials
 *
 * Requires in .env.local:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   CREDENTIAL_ENCRYPTION_KEY   (see .env.example for how to generate)
 */

import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import type { ConnectionProvider } from "@muse/shared";
import { isEncrypted } from "../lib/crypto";
import { encryptConnectionConfig } from "../lib/workspaces";

// Load env before anything reads it. Try .env.local then .env.
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const SECRET_FIELDS: Record<ConnectionProvider, readonly string[]> = {
  github: ["accessToken"],
  supabase: ["serviceRoleKey", "accessToken", "refreshToken"],
  vercel: ["token"],
  "google-calendar": ["accessToken", "refreshToken"],
  linkedin: ["accessToken", "refreshToken"]
};

type ConnectionRow = {
  id: string;
  provider: ConnectionProvider;
  config: Record<string, unknown> | null;
};

/** True if the row has at least one plaintext secret that needs encrypting. */
function needsMigration(provider: ConnectionProvider, config: Record<string, unknown>): boolean {
  return SECRET_FIELDS[provider].some((field) => {
    const value = config[field];
    return typeof value === "string" && value.length > 0 && !isEncrypted(value);
  });
}

async function main(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  }

  if (!process.env.CREDENTIAL_ENCRYPTION_KEY) {
    throw new Error("CREDENTIAL_ENCRYPTION_KEY must be set. See .env.example.");
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data, error } = await supabase
    .from("connections")
    .select("id, provider, config");

  if (error) {
    throw new Error(`Failed to read connections: ${error.message}`);
  }

  const rows = (data ?? []) as ConnectionRow[];

  let migrated = 0;
  let alreadyEncrypted = 0;
  let skippedEmpty = 0;

  for (const row of rows) {
    const config = row.config ?? {};

    if (Object.keys(config).length === 0) {
      skippedEmpty += 1;
      continue;
    }

    if (!needsMigration(row.provider, config)) {
      alreadyEncrypted += 1;
      continue;
    }

    const encryptedConfig = encryptConnectionConfig(row.provider, config);

    const { error: updateError } = await supabase
      .from("connections")
      .update({ config: encryptedConfig })
      .eq("id", row.id);

    if (updateError) {
      // Log the row id (not a secret) so a failure is diagnosable.
      throw new Error(`Failed to update connection ${row.id}: ${updateError.message}`);
    }

    migrated += 1;
  }

  console.log(
    `Connections scanned: ${rows.length} | encrypted now: ${migrated} | ` +
      `already encrypted: ${alreadyEncrypted} | empty/no-secrets: ${skippedEmpty}`
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
