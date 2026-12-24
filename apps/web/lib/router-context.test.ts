import { describe, expect, it } from "vitest";
import { recentRouterContext, type RouterMessage } from "./router-context";

const user = (text: string): RouterMessage => ({ role: "user", kind: "text", text });
const fez = (text: string): RouterMessage => ({ role: "assistant", kind: "text", text });
const action = (parameters: Record<string, unknown>, status: RouterMessage["status"] = "done"): RouterMessage => ({
  role: "assistant",
  kind: "intent",
  intent: { skill: "viral-reel", action: "create_video", parameters },
  status
});

describe("recentRouterContext", () => {
  it("names the action a follow-up is about", () => {
    const context = recentRouterContext([
      user("make a viral reel for my bakery"),
      { role: "assistant", kind: "acknowledgement", text: "Say less." },
      action({ request: "make a viral reel for my bakery" })
    ]);
    expect(context).toEqual([
      "User: make a viral reel for my bakery",
      'Fez finished viral-reel/create_video with {"request":"make a viral reel for my bakery"}.'
    ]);
  });

  it("keeps the latest action in view through small talk", () => {
    const context = recentRouterContext([
      action({ request: "a reel" }),
      user("one"), fez("two"), user("three"), fez("four"), user("five")
    ]);
    expect(context).toHaveLength(4);
    expect(context[0]).toContain("viral-reel/create_video");
    expect(context[3]).toBe("User: five");
  });

  it("leaves attached content out and caps every entry", () => {
    const context = recentRouterContext([
      user("x".repeat(2000)),
      action({ request: "y".repeat(2000), brief: { hook: "secret" }, motion: { videos: [] } })
    ]);
    for (const entry of context) expect(entry.length).toBeLessThanOrEqual(500);
    expect(context.join(" ")).not.toContain("secret");
  });
});
