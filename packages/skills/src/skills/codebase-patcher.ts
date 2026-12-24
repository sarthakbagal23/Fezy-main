import { Octokit } from "@octokit/rest";
import type { TaskResult } from "@muse/shared";
import type { Skill } from "./types.js";

type VercelDeployment = {
  /** The list endpoint (v6) returns `uid`; other endpoints return `id`. */
  uid?: string;
  id?: string;
  state?: string;
  readyState?: string;
  url?: string;
  createdAt?: number;
  created?: number;
  name?: string;
  target?: string;
};

/** Normalizes the deployment identifier across Vercel API versions. */
function deploymentId(deployment: VercelDeployment): string | null {
  return deployment.uid ?? deployment.id ?? null;
}

/** Surfaces the API's own error text so failures are diagnosable. */
async function vercelError(response: Response): Promise<Error> {
  const raw = await response.text().catch(() => "");
  let detail = raw;

  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
    detail = parsed.error?.message ?? parsed.message ?? raw;
  } catch {
    /* not JSON — use the raw body */
  }

  return new Error(
    `Vercel API returned ${response.status}${detail ? `: ${detail}` : ""}`
  );
}

/** Fetches the most recent Vercel deployment for a project, or null if none. */
async function fetchLatestVercelDeployment(
  credentials: CodebaseCredentials,
  projectId: string
): Promise<VercelDeployment | null> {
  // Listing deployments is v6. (v13 is the *create* endpoint and rejects GET
  // with "Invalid API version".)
  const url = new URL("https://api.vercel.com/v6/deployments");
  url.searchParams.set("projectId", projectId);
  url.searchParams.set("limit", "1");

  // Team-owned projects are invisible without teamId.
  if (credentials.vercelTeamId) {
    url.searchParams.set("teamId", credentials.vercelTeamId);
  }

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${credentials.vercelToken ?? ""}` }
  });

  if (!response.ok) {
    throw await vercelError(response);
  }

  const body = (await response.json()) as { deployments?: VercelDeployment[] };
  return body.deployments?.[0] ?? null;
}

type CodebaseCredentials = {
  accessToken: string;
  selectedRepos?: string[];
  vercelToken?: string;
  vercelProjectId?: string;
  vercelTeamId?: string;
};

type RepoRef = { owner: string; repo: string };

/**
 * Works out which repository an action targets.
 *
 * Order of precedence:
 *   1. explicit `owner` + `repo` params
 *   2. a single `repo` param in "owner/repo" form
 *   3. the workspace's connected repo (when exactly one is selected)
 *
 * Returning a TaskResult means the caller should surface it as the failure.
 */
function resolveRepo(
  credentials: CodebaseCredentials,
  params: Record<string, unknown>
): RepoRef | TaskResult {
  const owner = params.owner;
  const repo = params.repo;

  if (typeof owner === "string" && owner && typeof repo === "string" && repo) {
    return { owner, repo };
  }

  // "owner/repo" supplied as a single value.
  if (typeof repo === "string" && repo.includes("/")) {
    const [o, r] = repo.split("/");
    if (o && r) return { owner: o, repo: r };
  }

  const selected = credentials.selectedRepos ?? [];

  if (selected.length === 1) {
    const [o, r] = selected[0].split("/");
    if (o && r) return { owner: o, repo: r };
  }

  if (selected.length > 1) {
    return fail(
      `Multiple repositories are connected (${selected.join(", ")}). ` +
        `Say which one to use, e.g. "in ${selected[0]}".`
    );
  }

  return fail(
    "No repository is connected. Connect GitHub and select a repository in Settings, " +
      "or name one explicitly (owner/repo)."
  );
}

function fail(error: string): TaskResult {
  return { success: false, error };
}

function requireAccessToken(credentials: unknown): CodebaseCredentials | TaskResult {
  const creds = credentials as Partial<CodebaseCredentials>;

  if (!creds.accessToken) {
    return fail(
      "GitHub is not connected. Sign into GitHub from the Muse dashboard to enable this skill."
    );
  }

  return {
    accessToken: creds.accessToken,
    selectedRepos: creds.selectedRepos,
    vercelToken: creds.vercelToken,
    vercelProjectId: creds.vercelProjectId,
    vercelTeamId: creds.vercelTeamId
  };
}

function resolveVercelProjectId(
  credentials: CodebaseCredentials,
  params: Record<string, unknown>
): string | null {
  if (typeof params.vercelProjectId === "string" && params.vercelProjectId.trim()) {
    return params.vercelProjectId;
  }

  return credentials.vercelProjectId ?? null;
}

async function getCommits(octokit: Octokit, { owner, repo }: RepoRef): Promise<TaskResult> {
  const { data } = await octokit.repos.listCommits({ owner, repo, per_page: 10 });

  return {
    success: true,
    data: {
      commits: data.map((commit) => ({
        sha: commit.sha,
        message: commit.commit.message,
        author: commit.commit.author?.name ?? commit.author?.login ?? null,
        date: commit.commit.author?.date ?? null
      }))
    }
  };
}

async function getFileTree(
  octokit: Octokit,
  { owner, repo }: RepoRef,
  params: Record<string, unknown>
): Promise<TaskResult> {
  // Opt-in recursion so "list all files" can reach beyond the repo root.
  const recursive = params.recursive === true || params.recursive === "true";

  const { data: repository } = await octokit.repos.get({ owner, repo });
  const { data: ref } = await octokit.git.getRef({
    owner,
    repo,
    ref: `heads/${repository.default_branch}`
  });
  const { data: tree } = await octokit.git.getTree({
    owner,
    repo,
    tree_sha: ref.object.sha,
    ...(recursive ? { recursive: "true" } : {})
  });

  return {
    success: true,
    data: {
      tree: (tree.tree ?? []).map((entry) => ({
        path: entry.path ?? "",
        type: entry.type ?? "blob"
      }))
    }
  };
}

async function getFileContent(
  octokit: Octokit,
  { owner, repo }: RepoRef,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const filePath = params.path;

  if (typeof filePath !== "string" || !filePath) {
    return fail("Missing required param: path");
  }

  const { data } = await octokit.repos.getContent({ owner, repo, path: filePath });

  if (Array.isArray(data) || data.type !== "file" || !("content" in data)) {
    return fail("Path is not a file.");
  }

  const content = Buffer.from(data.content, "base64").toString("utf8");

  return {
    success: true,
    data: {
      content,
      sha: data.sha,
      path: data.path ?? filePath
    }
  };
}

/**
 * Finds an existing file matching `filePath`, tolerating case differences in the
 * filename. Returns the real path + blob sha, or null if there's genuinely no
 * such file (in which case the caller should create it).
 */
async function findExistingFile(
  octokit: Octokit,
  owner: string,
  repo: string,
  filePath: string
): Promise<{ path: string; sha: string } | null> {
  // Exact match first — the common case.
  try {
    const { data } = await octokit.repos.getContent({ owner, repo, path: filePath });
    if (!Array.isArray(data) && data.type === "file") {
      return { path: data.path ?? filePath, sha: data.sha };
    }
  } catch {
    /* not an exact match — fall through to a case-insensitive search */
  }

  const slash = filePath.lastIndexOf("/");
  const dir = slash >= 0 ? filePath.slice(0, slash) : "";
  const name = (slash >= 0 ? filePath.slice(slash + 1) : filePath).toLowerCase();

  try {
    const { data: listing } = await octokit.repos.getContent({ owner, repo, path: dir });
    if (Array.isArray(listing)) {
      const match = listing.find(
        (entry) => entry.type === "file" && (entry.name ?? "").toLowerCase() === name
      );
      if (match?.path && match.sha) {
        return { path: match.path, sha: match.sha };
      }
    }
  } catch {
    /* directory doesn't exist — genuinely a new file */
  }

  return null;
}

async function commitFile(
  octokit: Octokit,
  { owner, repo }: RepoRef,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const filePath = params.path;
  const content = params.content;
  const message = params.message;

  if (
    typeof filePath !== "string" ||
    typeof content !== "string" ||
    typeof message !== "string"
  ) {
    return fail("Missing required params: path, content, message");
  }

  // Resolve which file the user meant. GitHub needs the current blob sha to
  // update a file, and its paths are case-sensitive — but users aren't. If they
  // said "readme.md" and the repo has "README.md", target the real file instead
  // of silently creating a duplicate. No match = a genuine new file (create).
  let targetPath = filePath;
  let sha = typeof params.sha === "string" && params.sha ? params.sha : undefined;

  if (!sha) {
    const existing = await findExistingFile(octokit, owner, repo, filePath);
    if (existing) {
      targetPath = existing.path;
      sha = existing.sha;
    }
  }

  const { data } = await octokit.repos.createOrUpdateFileContents({
    owner,
    repo,
    path: targetPath,
    message,
    content: Buffer.from(content, "utf8").toString("base64"),
    ...(sha ? { sha } : {})
  });

  return {
    success: true,
    data: {
      commitSha: data.commit.sha
    }
  };
}

async function getDeployStatus(
  credentials: CodebaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const projectId = resolveVercelProjectId(credentials, params);

  if (!projectId) {
    return {
      success: true,
      data: { available: false }
    };
  }

  if (!credentials.vercelToken) {
    return fail("Vercel token is not configured.");
  }

  const deployment = await fetchLatestVercelDeployment(credentials, projectId);

  if (!deployment) {
    return {
      success: true,
      data: { available: false }
    };
  }

  return {
    success: true,
    data: {
      status: deployment.state ?? deployment.readyState ?? "unknown",
      url: deployment.url ?? "",
      createdAt: deployment.createdAt ?? deployment.created ?? ""
    }
  };
}

async function triggerRedeploy(
  credentials: CodebaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const projectId = resolveVercelProjectId(credentials, params);

  if (!projectId) {
    return fail("Vercel project ID is not configured.");
  }

  if (!credentials.vercelToken) {
    return fail("Vercel token is not configured.");
  }

  const latestDeployment = await fetchLatestVercelDeployment(credentials, projectId);
  const latestId = latestDeployment ? deploymentId(latestDeployment) : null;

  if (!latestId) {
    return fail("No existing deployment found to redeploy.");
  }

  // Creating a deployment IS v13 — only the list endpoint above is v6.
  const redeployUrl = new URL("https://api.vercel.com/v13/deployments");

  if (credentials.vercelTeamId) {
    redeployUrl.searchParams.set("teamId", credentials.vercelTeamId);
  }

  const response = await fetch(redeployUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${credentials.vercelToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      deploymentId: latestId,
      name: latestDeployment?.name ?? projectId,
      project: projectId,
      target: latestDeployment?.target ?? "production"
    })
  });

  if (!response.ok) {
    throw await vercelError(response);
  }

  const body = (await response.json()) as { id?: string };

  return {
    success: true,
    data: {
      deploymentId: body.id
    }
  };
}

export const codebasePatcher: Skill = {
  name: "codebase-patcher",
  actions: [
    "get_commits",
    "get_file_tree",
    "get_file_content",
    "commit_file",
    "get_deploy_status",
    "trigger_redeploy"
  ],
  async execute(action, params, credentials): Promise<TaskResult> {
    try {
      // Vercel-only actions never touch GitHub, so they must not require a
      // GitHub token. This lets the Guardian deploy check run for a workspace
      // that has connected Vercel but not GitHub.
      if (action === "get_deploy_status" || action === "trigger_redeploy") {
        const creds = (credentials ?? {}) as CodebaseCredentials;
        return action === "get_deploy_status"
          ? await getDeployStatus(creds, params)
          : await triggerRedeploy(creds, params);
      }

      const resolved = requireAccessToken(credentials);

      if ("success" in resolved) {
        return resolved;
      }

      const octokit = new Octokit({ auth: resolved.accessToken });

      // Every GitHub action targets a repository — resolve it once, defaulting
      // to the workspace's connected repo.
      const repoRef = resolveRepo(resolved, params);

      if ("success" in repoRef) {
        return repoRef;
      }

      switch (action) {
        case "get_commits":
          return await getCommits(octokit, repoRef);
        case "get_file_tree":
          return await getFileTree(octokit, repoRef, params);
        case "get_file_content":
          return await getFileContent(octokit, repoRef, params);
        case "commit_file":
          return await commitFile(octokit, repoRef, params);
        default:
          return fail(`Unknown action: ${action}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Action failed";
      return fail(message);
    }
  }
};
