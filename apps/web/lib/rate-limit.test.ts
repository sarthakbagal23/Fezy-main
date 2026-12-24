import { afterEach, describe, expect, it } from "vitest";
import { hasUnlimitedAgentUsage } from "./rate-limit";

const originalAllowlist = process.env.FEZY_UNLIMITED_USAGE_EMAILS;

afterEach(() => {
  if (originalAllowlist === undefined) {
    delete process.env.FEZY_UNLIMITED_USAGE_EMAILS;
  } else {
    process.env.FEZY_UNLIMITED_USAGE_EMAILS = originalAllowlist;
  }
});

describe("hasUnlimitedAgentUsage", () => {
  it("matches only normalized, exact allowlisted email addresses", () => {
    process.env.FEZY_UNLIMITED_USAGE_EMAILS = "writetofaiz7@gmail.com, founder@example.com";

    expect(hasUnlimitedAgentUsage("WriteToFaiz7@gmail.com")).toBe(true);
    expect(hasUnlimitedAgentUsage("writetofaiz7@gmail.com.evil.example")).toBe(false);
    expect(hasUnlimitedAgentUsage("other@example.com")).toBe(false);
  });

  it("does not grant access when the server allowlist is unset", () => {
    delete process.env.FEZY_UNLIMITED_USAGE_EMAILS;

    expect(hasUnlimitedAgentUsage("writetofaiz7@gmail.com")).toBe(false);
  });
});
