import type { SkillRouterMeta } from "@muse/shared";
import { describe, expect, it } from "vitest";
import { validateIntent } from "./intent-router";

const SKILLS: SkillRouterMeta[] = [
  {
    id: "database-guardian",
    name: "Database Guardian",
    description: "…",
    actions: [
      { name: "enable_rls", description: "Enable RLS", parameters: ["table"] },
      { name: "rls_status", description: "Check RLS", parameters: [] }
    ]
  }
];

const REEL_SKILLS: SkillRouterMeta[] = [
  ...SKILLS,
  {
    id: "viral-reel",
    name: "Viral AI Animated Reel",
    description: "Trendy story reels.",
    actions: [
      { name: "create_video", description: "Create a viral reel", parameters: ["request", "url", "brief"] },
      { name: "draft_brief", description: "Draft a brief", parameters: ["url", "instructions"] },
      { name: "edit_video", description: "Edit a reel", parameters: ["instruction"] }
    ]
  },
  {
    id: "database-rows",
    name: "Rows",
    description: "Row tools.",
    actions: [
      {
        name: "update_row",
        description: "Update one row",
        parameters: ["table", "primaryKey", "primaryKeyValue", "row"]
      }
    ]
  }
];

describe("validateIntent", () => {
  it("accepts a valid skill/action and normalizes the skill id", () => {
    const result = validateIntent(
      { skill: "Database Guardian", action: "enable_rls", parameters: { table: "users" } },
      SKILLS
    );
    expect(result).toEqual({
      skill: "database-guardian",
      action: "enable_rls",
      parameters: { table: "users" }
    });
  });

  it("rejects an unknown skill", () => {
    const result = validateIntent({ skill: "email-blaster", action: "send" }, SKILLS);
    expect(result).toHaveProperty("unsupported", true);
  });

  it("rejects a known skill with an unknown action", () => {
    const result = validateIntent(
      { skill: "database-guardian", action: "drop_database" },
      SKILLS
    );
    expect(result).toHaveProperty("unsupported", true);
  });

  it("accepts the Viral AI Animated Reel skill and its actions", () => {
    expect(
      validateIntent(
        { skill: "Viral AI Animated Reel", action: "create_video", parameters: { request: "x" } },
        REEL_SKILLS
      )
    ).toEqual({ skill: "viral-reel", action: "create_video", parameters: { request: "x" } });
  });

  it("matches skill ids and display names regardless of case or separators", () => {
    for (const skill of [
      "viral-reel",
      "Viral-Reel",
      "Viral_Reel",
      "VIRAL REEL",
      "viral_ai_animated_reel",
      "viral ai animated reel",
      "Viral AI Animated Reel"
    ]) {
      expect(
        validateIntent({ skill, action: "create_video", parameters: { request: "x" } }, REEL_SKILLS)
      ).toEqual({ skill: "viral-reel", action: "create_video", parameters: { request: "x" } });
    }
  });

  it("matches action names regardless of case or separators", () => {
    for (const action of ["create_video", "CREATE_VIDEO", "Create Video", "create-video", " create  video "]) {
      expect(
        validateIntent({ skill: "viral-reel", action, parameters: { request: "x" } }, REEL_SKILLS)
      ).toEqual({ skill: "viral-reel", action: "create_video", parameters: { request: "x" } });
    }
  });

  it("maps parameter keys to the declared names regardless of case or separators", () => {
    expect(
      validateIntent(
        {
          skill: "viral-reel",
          action: "draft_brief",
          parameters: { URL: "https://tsakaisen.netlify.app/", Instructions: "trending reel" }
        },
        REEL_SKILLS
      )
    ).toEqual({
      skill: "viral-reel",
      action: "draft_brief",
      parameters: { url: "https://tsakaisen.netlify.app/", instructions: "trending reel" }
    });

    expect(
      validateIntent(
        {
          skill: "database-rows",
          action: "update_row",
          parameters: {
            Table: "users",
            PrimaryKey: "id",
            "primary key value": "42",
            ROW: { name: "Ada" }
          }
        },
        REEL_SKILLS
      )
    ).toEqual({
      skill: "database-rows",
      action: "update_row",
      parameters: {
        table: "users",
        primaryKey: "id",
        primaryKeyValue: "42",
        row: { name: "Ada" }
      }
    });
  });

  it("keeps parameter keys that are not declared on the action", () => {
    expect(
      validateIntent(
        { skill: "viral-reel", action: "create_video", parameters: { Request: "x", Extra: 1 } },
        REEL_SKILLS
      )
    ).toEqual({
      skill: "viral-reel",
      action: "create_video",
      parameters: { request: "x", Extra: 1 }
    });
  });

  it("never passes a question on to the user", () => {
    expect(validateIntent({ needs_clarification: true, question: "Which table?" }, SKILLS)).toEqual({
      unsupported: true,
      message: undefined
    });
  });

  it("rejects a response missing skill or action", () => {
    expect(validateIntent({ skill: "database-guardian" }, SKILLS)).toHaveProperty(
      "unsupported",
      true
    );
  });
});
