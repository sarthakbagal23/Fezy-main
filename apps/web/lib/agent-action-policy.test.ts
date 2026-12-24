import { describe, expect, it } from "vitest";
import { requiresApproval } from "./agent-action-policy";

describe("requiresApproval", () => {
  it("runs generated content without an approval prompt", () => {
    expect(
      requiresApproval({ skill: "carousel-maker", action: "create_carousel", parameters: {} })
    ).toBe(false);
    expect(
      requiresApproval({ skill: "launch-video", action: "create_video", parameters: {} })
    ).toBe(false);
    expect(
      requiresApproval({ skill: "viral-reel", action: "create_video", parameters: {} })
    ).toBe(false);
  });

  it("previews and edits a site without asking, but asks before putting one online", () => {
    expect(requiresApproval({ skill: "site-launcher", action: "preview_site", parameters: {} })).toBe(false);
    expect(requiresApproval({ skill: "site-launcher", action: "edit_site", parameters: {} })).toBe(false);
    expect(requiresApproval({ skill: "site-launcher", action: "create_site", parameters: {} })).toBe(true);
  });

  it("preserves approval for other ordinary chat actions", () => {
    expect(
      requiresApproval({ skill: "codebase-patcher", action: "get_commits", parameters: {} })
    ).toBe(true);
  });

  it("retains approval for irreversible actions", () => {
    expect(
      requiresApproval({ skill: "database-guardian", action: "delete_all_rows", parameters: {} })
    ).toBe(true);
  });
});
