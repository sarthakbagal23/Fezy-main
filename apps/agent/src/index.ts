import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { hasValidConfig, saveConfig } from "./config.js";
import { updateConfig } from "./credentials.js";
import { startAgent } from "./runtime.js";

/**
 * Minimal first-run setup — only asks for the agent token and backend URL.
 *
 * Credentials (GitHub, Supabase, Vercel) are never collected here.
 * GitHub tokens are always provided by the Muse backend at task dispatch time.
 * Supabase / Vercel credentials can optionally be stored in agent-config.json
 * or passed as environment variables, but are not required at startup.
 */
async function runSetup(): Promise<void> {
  const rl = readline.createInterface({ input, output });

  try {
    console.log("Muse Agent setup");
    console.log("Copy your agent token from the Muse dashboard.\n");

    const agentToken = (await rl.question("Agent token: ")).trim();

    if (!agentToken) {
      throw new Error("Agent token is required.");
    }

    const backendUrlInput = await rl.question("Backend URL [http://localhost:3000]: ");
    const backendUrl = backendUrlInput.trim() || "http://localhost:3000";

    saveConfig({
      agentToken,
      workspaceId: "",
      userId: "",
      backendUrl,
      credentials: {}
    });

    console.log("\nConfiguration saved.");
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  if (process.env.MUSE_TOKEN) {
    updateConfig({
      agentToken: process.env.MUSE_TOKEN,
      backendUrl: process.env.MUSE_URL ?? "http://localhost:3000"
    });
  }

  if (!hasValidConfig()) {
    await runSetup();
  }

  const config = (await import("./config.js")).loadConfig();

  if (!config?.agentToken) {
    console.error("Agent is not configured. Run setup again.");
    process.exit(1);
  }

  const skillCount = startAgent();

  console.log(`Loaded ${skillCount} skills.`);
  console.log("Muse Agent running. Waiting for tasks...");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
