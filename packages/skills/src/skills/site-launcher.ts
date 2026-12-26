import { randomBytes } from "node:crypto";
import { Octokit } from "@octokit/rest";
import type { SiteDraft, SiteTemplateId, TaskResult } from "@muse/shared";
import {
  isMissingTableError,
  mgmtQuery,
  resolveTableName,
  validateTableName,
  type SupabaseCredentials
} from "./database-guardian.js";
import { editSite, generateSite, parseContent, resolveTemplate, type SiteContent, type SiteOutcome, type WaitlistConfig } from "./site-content.js";
import {
  assertAnonKey,
  deployFiles,
  OLD_SITE_FILE,
  projectFiles,
  SITE_FILE,
  TRACKING_KEY_PATTERN,
  type ProjectFile,
  type TrackingConfig
} from "./site-project.js";
import type { Skill } from "./types.js";

type LauncherCredentials = {
  accessToken?: string;
  selectedRepos?: string[];
  vercelToken?: string;
  vercelTeamId?: string;
  groqApiKey?: string;
  brandNotes?: string;
  trackingEndpoint?: string;
  // Supabase — only needed for the waitlist actions.
  url?: string;
  serviceRoleKey?: string;
  supabaseAccessToken?: string;
};

function fail(error: string): TaskResult {
  return { success: false, error };
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "my-site";
}

/* ── GitHub helpers ─────────────────────────────────────────────────────── */

/**
 * Puts every file in one commit, so the history reads "Launch Crumb & Co"
 * rather than one entry per file, and a half-written site can never be pushed.
 */
async function commitFiles(
  octokit: Octokit,
  owner: string,
  repo: string,
  files: ProjectFile[],
  message: string,
  remove: string[] = []
): Promise<void> {
  const { data: details } = await octokit.repos.get({ owner, repo });
  const branch = details.default_branch;

  for (let attempt = 0; ; attempt += 1) {
    try {
      const { data: ref } = await octokit.git.getRef({ owner, repo, ref: `heads/${branch}` });
      const { data: parent } = await octokit.git.getCommit({ owner, repo, commit_sha: ref.object.sha });
      const { data: tree } = await octokit.git.createTree({
        owner,
        repo,
        base_tree: parent.tree.sha,
        tree: [
          ...files.map((file) => ({ path: file.path, mode: "100644" as const, type: "blob" as const, content: file.content })),
          ...remove.map((path) => ({ path, mode: "100644" as const, type: "blob" as const, sha: null }))
        ]
      });
      const { data: commit } = await octokit.git.createCommit({ owner, repo, message, tree: tree.sha, parents: [ref.object.sha] });
      await octokit.git.updateRef({ owner, repo, ref: `heads/${branch}`, sha: commit.sha });
      return;
    } catch (error) {
      // A repo made a second ago can take a moment to have its first commit.
      if (attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
  }
}

type TrackedSite = SiteDraft & { tracking?: TrackingConfig };
type SavedSite = TrackedSite & { path: string };

/** The tracking block of a saved site.json, if it's one Fezy could have written. */
function savedTracking(value: unknown): TrackingConfig | undefined {
  const raw = (value ?? {}) as Record<string, unknown>;
  const { endpoint, key } = raw;
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://")) return undefined;
  if (typeof key !== "string" || !TRACKING_KEY_PATTERN.test(key)) return undefined;
  return { endpoint, key };
}

/** A site keeps its key for life, so its history stays with it. New sites get one if there's somewhere to report to. */
function trackingFor(credentials: LauncherCredentials, previous?: TrackingConfig): TrackingConfig | undefined {
  const endpoint = credentials.trackingEndpoint ?? previous?.endpoint;
  if (!endpoint) return undefined;
  return { endpoint, key: previous?.key ?? randomBytes(12).toString("hex") };
}

async function readSite(octokit: Octokit, owner: string, repo: string): Promise<SavedSite | null> {
  for (const path of [SITE_FILE, OLD_SITE_FILE]) {
    try {
      const { data } = await octokit.repos.getContent({ owner, repo, path });
      if (Array.isArray(data) || data.type !== "file" || !("content" in data)) continue;
      const saved = JSON.parse(Buffer.from(data.content, "base64").toString("utf8")) as Record<string, unknown>;
      const content = parseContent(saved.content);
      if (!content) continue;
      return {
        idea: typeof saved.idea === "string" ? saved.idea : content.tagline,
        content,
        templateId: resolveTemplate(content, saved.templateId),
        repo: `${owner}/${repo}`,
        path,
        ...(savedTracking(saved.tracking) ? { tracking: savedTracking(saved.tracking) } : {})
      };
    } catch {
      // Not there, or not readable as a site: try the older place.
    }
  }
  return null;
}

/**
 * The repo a site action targets.
 *
 * Users say "the 67 site", not "FaizKhanv7/67", so a bare repository name is
 * the normal case — it's resolved against the connected repos, then against
 * the authenticated GitHub account. Requiring owner/repo made every
 * conversational follow-up fail.
 */
async function resolveRepo(
  octokit: Octokit,
  credentials: LauncherCredentials,
  params: Record<string, unknown>
): Promise<{ owner: string; repo: string } | TaskResult> {
  const raw = [params.repo, params.site, params.name]
    .find((v) => typeof v === "string" && v.trim())
    ?.toString()
    .trim();

  const fallback =
    credentials.selectedRepos?.length === 1 ? credentials.selectedRepos[0] : "";
  const target = raw || fallback;

  if (!target) {
    return fail('Say which site, like "add a waitlist to my-bakery".');
  }

  if (target.includes("/")) {
    const [owner, repo] = target.split("/");
    if (owner && repo) return { owner, repo };
    return fail(`Invalid repository: ${target}`);
  }

  // Bare name — match a connected repo first (cheap, no API call).
  const connected = credentials.selectedRepos?.find(
    (full) => full.split("/")[1]?.toLowerCase() === target.toLowerCase()
  );

  if (connected) {
    const [owner, repo] = connected.split("/");
    return { owner, repo };
  }

  // Otherwise assume it belongs to the authenticated account — which is where
  // create_site puts everything it makes.
  try {
    const { data: user } = await octokit.users.getAuthenticated();
    return { owner: user.login, repo: target };
  } catch {
    return fail(
      `Couldn't work out who owns "${target}". Try the full name, e.g. owner/${target}.`
    );
  }
}

/* ── Vercel ─────────────────────────────────────────────────────────────── */

async function deployToVercel(
  credentials: LauncherCredentials,
  projectName: string,
  files: ProjectFile[]
): Promise<{ url: string; deploymentId: string; projectId: string }> {
  const url = new URL("https://api.vercel.com/v13/deployments");
  if (credentials.vercelTeamId) url.searchParams.set("teamId", credentials.vercelTeamId);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${credentials.vercelToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: projectName,
      target: "production",
      files: files.map((file) => ({ file: file.path, data: file.content })),
      projectSettings: {
        framework: null,
        buildCommand: null,
        outputDirectory: null,
        installCommand: null
      }
    })
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    let detail = body;
    try {
      detail = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? body;
    } catch {
      /* raw */
    }
    throw new Error(`Vercel deploy failed (${response.status}): ${detail.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    id?: string;
    url?: string;
    alias?: string[];
    projectId?: string;
  };
  const alias = data.alias?.find((a) => a && !a.includes("-git-"));

  return {
    url: alias ? `https://${alias}` : data.url ? `https://${data.url}` : "",
    deploymentId: data.id ?? "",
    // Guardian's availability checks key off the project, not the deployment —
    // deployment URLs change on every push, project ids don't.
    projectId: data.projectId ?? ""
  };
}

/* ── Supabase (waitlist) ────────────────────────────────────────────────── */

/**
 * `needsAccessToken` is true only for creating the table: reading signups goes
 * through PostgREST with the service role key, so it must not be blocked by a
 * missing or expired Management API token.
 */
function supabaseCredentials(
  credentials: LauncherCredentials,
  needsAccessToken: boolean
): SupabaseCredentials | TaskResult {
  if (!credentials.url || !credentials.serviceRoleKey) {
    return fail(
      "Supabase isn't fully connected. Connect it in Settings (a service role key is required) to add a waitlist."
    );
  }

  if (needsAccessToken && !credentials.supabaseAccessToken) {
    return fail(
      "Creating the waitlist table needs Supabase's Management API. Reconnect Supabase in Settings → Connections."
    );
  }

  return {
    url: credentials.url,
    serviceRoleKey: credentials.serviceRoleKey,
    accessToken: credentials.supabaseAccessToken ?? ""
  };
}

/** Reads the project's PUBLIC anon key — never the secret one. */
async function fetchAnonKey(creds: SupabaseCredentials): Promise<string> {
  const ref = new URL(creds.url).hostname.split(".")[0];
  const response = await fetch(
    `https://api.supabase.com/v1/projects/${ref}/api-keys?reveal=true`,
    { headers: { Authorization: `Bearer ${creds.accessToken}`, Accept: "application/json" } }
  );

  if (!response.ok) {
    throw new Error(
      `Could not read the project's anon key (${response.status}). It's needed so the published page can submit signups.`
    );
  }

  const keys = (await response.json()) as Array<{
    name?: string;
    type?: string;
    api_key?: string;
  }>;

  const anon =
    keys.find((k) => k.name === "anon") ??
    keys.find((k) => k.type === "publishable") ??
    keys.find((k) => typeof k.api_key === "string" && k.api_key.startsWith("sb_publishable_"));

  if (!anon?.api_key) throw new Error("This project has no readable anon/publishable key.");

  // Belt and braces: never let a privileged key reach public HTML.
  assertAnonKey(anon.api_key);
  return anon.api_key;
}

/* ── Actions ────────────────────────────────────────────────────────────── */

/** What the chat gets for a site that isn't online yet: the site itself, ready to draw, change or publish. */
function previewResult(outcome: SiteOutcome, idea: string, repo?: string): TaskResult {
  const site: SiteDraft = { idea, content: outcome.content, templateId: outcome.templateId, ...(repo ? { repo } : {}) };
  return { success: true, message: outcome.intro, data: { kind: "site-preview", site, notes: outcome.notes } };
}

/** A site handed back by the chat. Shaped again on arrival: it's been through the browser. */
function draftFrom(value: unknown): SiteDraft | null {
  const raw = (value ?? {}) as Record<string, unknown>;
  const content = parseContent(raw.content);
  if (!content) return null;
  return {
    idea: typeof raw.idea === "string" ? raw.idea.slice(0, 2000) : content.tagline,
    content,
    templateId: resolveTemplate(content, raw.templateId),
    ...(typeof raw.repo === "string" && raw.repo ? { repo: raw.repo } : {})
  };
}

async function previewEdit(credentials: LauncherCredentials, params: Record<string, unknown>): Promise<TaskResult> {
  const groqApiKey = credentials.groqApiKey as string;
  const instruction = typeof params.instruction === "string" ? params.instruction.trim() : "";
  if (!instruction) return fail("Say what to change and I'll update the site.");

  let site = draftFrom(params.site);
  if (!site && typeof params.repo === "string" && params.repo && credentials.accessToken) {
    const octokit = new Octokit({ auth: credentials.accessToken });
    const target = await resolveRepo(octokit, credentials, params);
    if ("success" in target) return target;
    site = await readSite(octokit, target.owner, target.repo);
    if (!site) return fail(`I couldn't find a site I made in ${target.owner}/${target.repo}.`);
  }
  // Nothing to change yet, so the change is the brief for a new one.
  if (!site) return previewResult(await generateSite(instruction, groqApiKey, undefined, credentials.brandNotes), instruction);

  return previewResult(await editSite(site.content, site.templateId, instruction, groqApiKey), site.idea, site.repo);
}

/** The result of putting a site online, or of getting as far as the repository. */
function publishedResult(
  { tracking, ...site }: TrackedSite & { repo: string },
  message: string,
  deployment?: { url: string; deploymentId: string; projectId: string }
): TaskResult {
  return {
    success: true,
    message,
    data: {
      kind: "site-live",
      site,
      productName: site.content.title,
      repo: site.repo,
      repoUrl: `https://github.com/${site.repo}`,
      templateId: site.templateId,
      deployed: Boolean(deployment),
      ...(deployment
        ? {
            siteUrl: deployment.url,
            deploymentId: deployment.deploymentId,
            vercelProjectId: deployment.projectId,
            // Only once it's online: a key that isn't on the live page would read as "no visitors".
            ...(tracking ? { trackingKey: tracking.key } : {})
          }
        : { note: message })
    }
  };
}

async function publish(credentials: LauncherCredentials, site: TrackedSite & { repo: string }, updated: boolean): Promise<TaskResult> {
  const { title } = site.content;
  if (!credentials.vercelToken) {
    return publishedResult(site, `The code for ${title} is in ${site.repo}. Connect Vercel in Settings to put it online.`);
  }
  try {
    const deployment = await deployToVercel(credentials, site.repo.split("/")[1], deployFiles(site.content, site.templateId, site.tracking));
    return publishedResult(site, updated ? `${title} is updated.` : `${title} is live.`, deployment);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Vercel didn't say why";
    return publishedResult(site, `The code for ${title} is in ${site.repo}, but it isn't online yet. ${reason}`);
  }
}

/** Makes the repository, trying "name-2", "name-3" when the user already has one called that. */
async function createRepository(octokit: Octokit, name: string, description: string, isPrivate: boolean): Promise<{ owner: string; repo: string }> {
  for (let attempt = 1; ; attempt += 1) {
    const candidate = attempt === 1 ? name : `${name}-${attempt}`;
    try {
      const { data } = await octokit.repos.createForAuthenticatedUser({
        name: candidate,
        description: description.slice(0, 300),
        private: isPrivate,
        auto_init: true
      });
      return { owner: data.owner.login, repo: data.name };
    } catch (error) {
      if (attempt >= 6 || !/already exists/i.test(error instanceof Error ? error.message : "")) throw error;
    }
  }
}

async function createSite(credentials: LauncherCredentials, idea: string, params: Record<string, unknown>): Promise<TaskResult> {
  if (!credentials.accessToken) {
    return fail("Connect GitHub in Settings first. That's where the site's code lives.");
  }

  // The site the user approved is the one that goes online, word for word.
  let site = draftFrom(params);
  if (!site) {
    if (!idea) return fail('Describe the site, like "a website for my bakery".');
    const made = await generateSite(idea, credentials.groqApiKey as string, params.templateId, credentials.brandNotes);
    site = { idea, content: made.content, templateId: made.templateId };
  }

  const name = slugify(typeof params.repoName === "string" && params.repoName.trim() ? params.repoName : site.content.title);
  const octokit = new Octokit({ auth: credentials.accessToken });
  const { owner, repo } = await createRepository(octokit, name, site.content.tagline, params.private === true || params.private === "true");
  const tracked = { ...site, tracking: trackingFor(credentials) };
  await commitFiles(octokit, owner, repo, projectFiles(tracked), `Launch ${site.content.title}`);
  return publish(credentials, { ...tracked, repo: `${owner}/${repo}` }, false);
}

/** Saves a site over the one in its repository and puts it online. */
async function replaceSite(
  credentials: LauncherCredentials,
  octokit: Octokit,
  target: { owner: string; repo: string },
  saved: SavedSite,
  next: { content: SiteContent; templateId: SiteTemplateId },
  message: string
): Promise<TaskResult> {
  const site = {
    idea: saved.idea,
    ...next,
    repo: `${target.owner}/${target.repo}`,
    tracking: trackingFor(credentials, saved.tracking)
  };
  const files = projectFiles(site);
  if (credentials.serviceRoleKey && files.some((file) => file.content.includes(credentials.serviceRoleKey as string))) {
    return fail("Stopped: the page would have contained a private key.");
  }
  const leftovers = [
    ...(saved.path === OLD_SITE_FILE ? [OLD_SITE_FILE] : []),
    ...(saved.path === SITE_FILE && saved.templateId !== next.templateId
      ? [`src/templates/${saved.templateId}.tsx`, `src/templates/${saved.templateId}.css`]
      : [])
  ];
  await commitFiles(octokit, target.owner, target.repo, files, message, leftovers);
  return publish(credentials, site, true);
}

async function updateSite(credentials: LauncherCredentials, params: Record<string, unknown>): Promise<TaskResult> {
  if (!credentials.accessToken) return fail("Connect GitHub in Settings first. That's where the site's code lives.");
  const draft = draftFrom(params);
  if (!draft?.repo) return fail("There's no live site in this chat to update yet.");

  const octokit = new Octokit({ auth: credentials.accessToken });
  const target = await resolveRepo(octokit, credentials, params);
  if ("success" in target) return target;
  const saved = await readSite(octokit, target.owner, target.repo);
  // Only ever overwrite a site Fezy made, whatever repo name came in.
  if (!saved) return fail(`I couldn't find a site I made in ${target.owner}/${target.repo}.`);

  // The waitlist belongs to the live site. A draft from before it was added must not drop it.
  const { waitlist: _fromChat, ...words } = draft.content;
  const content = { ...words, ...(saved.content.waitlist ? { waitlist: saved.content.waitlist } : {}) };
  return replaceSite(credentials, octokit, target, saved, { content, templateId: draft.templateId }, `Update ${content.title}`);
}

async function addWaitlist(
  credentials: LauncherCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  if (!credentials.accessToken) {
    return fail("GitHub is not connected.");
  }

  const supa = supabaseCredentials(credentials, true);
  if ("success" in supa) return supa;

  // Same identifier validation as every other table-touching action.
  const table = validateTableName(
    typeof params.table === "string" && params.table.trim() ? params.table : "waitlist"
  );
  if (!table) return fail("Invalid table name. Use letters, numbers, and underscores.");

  const octokit = new Octokit({ auth: credentials.accessToken });
  const target = await resolveRepo(octokit, credentials, params);
  if ("success" in target) return target;

  const saved = await readSite(octokit, target.owner, target.repo);
  if (!saved) {
    return fail(`I can only add a waitlist to a site I made, and ${target.owner}/${target.repo} isn't one.`);
  }

  // 1. Table.
  await mgmtQuery(
    supa,
    `CREATE TABLE IF NOT EXISTS public.${table} (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       email text NOT NULL,
       created_at timestamptz NOT NULL DEFAULT now()
     );`
  );

  // 2. RLS with anonymous INSERT only. No SELECT policy: the page is public
  // and ships the anon key, so a read policy would expose every signup.
  await mgmtQuery(supa, `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
  await mgmtQuery(
    supa,
    `DO $$
     BEGIN
       IF NOT EXISTS (
         SELECT 1 FROM pg_policies
         WHERE schemaname = 'public' AND tablename = '${table}' AND policyname = 'anon_insert_only'
       ) THEN
         CREATE POLICY "anon_insert_only" ON public.${table}
           FOR INSERT TO anon WITH CHECK (true);
       END IF;
     END $$;`
  );

  // 3. Re-render the existing site with the form.
  const anonKey = await fetchAnonKey(supa);
  const waitlist: WaitlistConfig = {
    restUrl: supa.url,
    anonKey,
    table,
    heading: typeof params.heading === "string" && params.heading ? params.heading : "Join the waitlist",
    blurb:
      typeof params.blurb === "string" && params.blurb
        ? params.blurb
        : "Leave your email and you'll hear first.",
    buttonLabel: "Join"
  };

  const published = await replaceSite(
    credentials,
    octokit,
    target,
    saved,
    { content: { ...saved.content, waitlist }, templateId: saved.templateId },
    "Add a waitlist"
  );
  if (!published.success) return published;
  return {
    ...published,
    message: `The waitlist is on the page. Signups go to the ${table} table in your Supabase project; visitors can join but can't read the list.`,
    data: { ...(published.data as Record<string, unknown>), table, rlsEnabled: true, waitlist: true }
  };
}

async function getWaitlistSignups(
  credentials: LauncherCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const supa = supabaseCredentials(credentials, false);
  if ("success" in supa) return supa;

  const requested = validateTableName(
    typeof params.table === "string" && params.table.trim() ? params.table : "waitlist"
  );
  if (!requested) return fail("Invalid table name.");

  const limit = typeof params.limit === "number" && params.limit > 0 ? params.limit : 25;

  // Service role — bypasses RLS, which is exactly why the owner can read the
  // list while the public page cannot.
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(supa.url, supa.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // "waitlists" is what people say; the table is usually `waitlist`. And a
  // table the user made themselves may have no created_at to sort by, so the
  // ordering is best-effort rather than a hard requirement.
  const read = (name: string, ordered: boolean) => {
    const query = client.from(name).select("*", { count: "exact" });
    return (ordered ? query.order("created_at", { ascending: false }) : query).limit(limit);
  };

  let table = requested;
  let { data, error, count } = await read(table, true);

  if (isMissingTableError(error)) {
    const resolved = await resolveTableName(supa, requested);
    if ("error" in resolved) return fail(resolved.error);
    if (resolved.table !== table) {
      table = resolved.table;
      ({ data, error, count } = await read(table, true));
    }
  }

  // 42703 = undefined_column — retry unordered rather than fail the whole read.
  if (error && (error.code === "42703" || /created_at/.test(error.message))) {
    ({ data, error, count } = await read(table, false));
  }

  if (error) return fail(error.message);

  const rows = data ?? [];
  const total = count ?? rows.length;

  return {
    success: true,
    message:
      total === 0
        ? `No signups yet in ${table}.`
        : `${total} signup${total === 1 ? "" : "s"} in ${table}.`,
    // `kind` lets the UI render a headline count rather than a raw data table.
    data: { kind: "waitlist", rows, count: total, returned: rows.length, table }
  };
}

/* ── Skill ──────────────────────────────────────────────────────────────── */

export const siteLauncher: Skill = {
  name: "site-launcher",
  actions: ["preview_site", "edit_site", "create_site", "update_site", "add_waitlist", "get_waitlist_signups"],

  async execute(action, params, credentials): Promise<TaskResult> {
    try {
      const creds = (credentials ?? {}) as LauncherCredentials;

      if (action === "get_waitlist_signups") {
        return await getWaitlistSignups(creds, params);
      }

      if (action === "add_waitlist") {
        return await addWaitlist(creds, params);
      }

      if (action === "update_site") return await updateSite(creds, params);
      if (!creds.groqApiKey) return fail("Writing sites isn't set up on this server yet.");
      if (action === "edit_site") return await previewEdit(creds, params);

      const idea = typeof params.idea === "string" ? params.idea.trim() : "";
      if (action === "create_site") return await createSite(creds, idea, params);
      if (action === "preview_site") {
        const brief = idea || "A landing page for an idea of your choice";
        return previewResult(await generateSite(brief, creds.groqApiKey, params.templateId, creds.brandNotes), brief);
      }

      return fail(`Unknown action: ${action}`);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Site launch failed.");
    }
  }
};

