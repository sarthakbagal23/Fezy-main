import { describe, expect, it } from "vitest";
import { resolveSkillCredentials } from "./credentials.js";

describe("resolveSkillCredentials", () => {
  it("maps supabase connections for database-guardian", () => {
    const creds = resolveSkillCredentials("database-guardian", {
      supabase: { url: "https://abc.supabase.co", serviceRoleKey: "srk", accessToken: "pat" }
    });

    expect(creds).toEqual({
      url: "https://abc.supabase.co",
      serviceRoleKey: "srk",
      accessToken: "pat"
    });
  });

  it("returns empty credentials when the provider is not connected", () => {
    expect(resolveSkillCredentials("database-guardian", {})).toEqual({});
    expect(resolveSkillCredentials("database-guardian", undefined)).toEqual({});
    expect(resolveSkillCredentials("codebase-patcher", {})).toEqual({});
  });

  it("maps github + vercel (including teamId and selectedRepos) for codebase-patcher", () => {
    const creds = resolveSkillCredentials("codebase-patcher", {
      github: { accessToken: "gh", selectedRepos: ["owner/repo"] },
      vercel: { token: "vt", projectId: "prj_1", teamId: "team_1" }
    });

    expect(creds).toEqual({
      accessToken: "gh",
      selectedRepos: ["owner/repo"],
      vercelToken: "vt",
      vercelProjectId: "prj_1",
      vercelTeamId: "team_1"
    });
  });

  it("omits vercel teamId when absent (personal account)", () => {
    const creds = resolveSkillCredentials("codebase-patcher", {
      vercel: { token: "vt", projectId: "prj_1" }
    });

    expect(creds).toEqual({ vercelToken: "vt", vercelProjectId: "prj_1" });
    expect("vercelTeamId" in creds).toBe(false);
  });
});
