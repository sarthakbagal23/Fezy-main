import { describe, expect, it } from "vitest";
import {
  latestLiveRepo,
  latestSite,
  openQuestion,
  restoreThread,
  type ChatMessage,
  type IntentMessage
} from "./chat-thread";

const done = (skill: string, action: string, data: unknown, extra: Partial<IntentMessage> = {}): IntentMessage => ({
  id: `${skill}-${action}`,
  role: "assistant",
  kind: "intent",
  intent: { skill, action, parameters: {} },
  status: "done",
  result: { success: true, data },
  ...extra
});
const say = (text: string): ChatMessage => ({ id: text, role: "user", kind: "text", text });
const site = { idea: "a bakery", content: { title: "Crumb" }, templateId: "studio" };

describe("openQuestion", () => {
  it("finds the draft a yes is about", () => {
    const brief = done("viral-reel", "draft_brief", { kind: "motion-brief", url: "https://a.co", brief: { hook: "x" } });
    expect(openQuestion([say("reel"), brief])).toMatchObject({ kind: "video-brief", skill: "viral-reel", instructions: "" });
    expect(openQuestion([done("site-launcher", "preview_site", { kind: "site-preview", site })])).toMatchObject({ kind: "site" });
  });

  it("doesn't reach back past newer work", () => {
    const brief = done("carousel-maker", "draft_brief", { kind: "carousel-brief", url: "https://a.co", brief: {} });
    expect(openQuestion([brief, done("carousel-maker", "create_carousel", { kind: "carousel", carousel: {} })])).toBeNull();
    expect(openQuestion([brief, done("carousel-maker", "create_carousel", {}, { status: "running" })])).toBeNull();
  });

  it("treats a waiting approval as the question", () => {
    const waiting = done("database-guardian", "delete_row", undefined, { status: "pending" });
    expect(openQuestion([waiting])).toMatchObject({ kind: "approval" });
  });
});

describe("sites in the thread", () => {
  it("knows the newest version and whether it's online", () => {
    const live = done("site-launcher", "create_site", { site: { ...site, repo: "me/crumb" } });
    expect(latestLiveRepo([done("site-launcher", "preview_site", { kind: "site-preview", site })])).toBeNull();
    expect(latestLiveRepo([live])).toBe("me/crumb");
    expect(latestSite([live, say("hi")])?.repo).toBe("me/crumb");
  });
});

describe("restoreThread", () => {
  it("fails what was running and renames old skills", () => {
    const [old, running] = restoreThread([
      done("motion-marketing", "create_video", { kind: "motion" }),
      done("viral-reel", "create_video", undefined, { status: "running" })
    ]) as IntentMessage[];
    expect(old.intent.skill).toBe("launch-video");
    expect(running.status).toBe("failed");
    expect(restoreThread("junk")).toEqual([]);
  });
});
