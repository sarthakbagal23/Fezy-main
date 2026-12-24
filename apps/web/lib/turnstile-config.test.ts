import { afterEach, describe, expect, it, vi } from "vitest";
import { isTurnstileEnabled } from "./turnstile-config";
import { verifyTurnstile } from "./turnstile";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isTurnstileEnabled", () => {
  it("can explicitly disable Turnstile in production even when configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_ENABLED", "false");

    expect(isTurnstileEnabled()).toBe(false);
    await expect(
      verifyTurnstile(new Request("https://muse.example/api/auth/signup"), null, "signup")
    ).resolves.toBe(true);
  });

  it("can explicitly enable Turnstile outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_ENABLED", "true");

    expect(isTurnstileEnabled()).toBe(true);
  });

  it("defaults to enabled in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");

    expect(isTurnstileEnabled()).toBe(true);
  });

  it("defaults to enabled locally when a site key is configured", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");

    expect(isTurnstileEnabled()).toBe(true);
  });

  it("defaults to disabled locally without a site key", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");

    expect(isTurnstileEnabled()).toBe(false);
  });
});

describe("verifyTurnstile hostname", () => {
  function stubSiteverify(hostname: string): void {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ success: true, action: "signup", hostname }), { status: 200 })
      )
    );
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const token = "x".repeat(40);

  it("accepts a token solved on localhost in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_ENABLED", "true");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://usemuse.dev");
    stubSiteverify("localhost");

    await expect(
      verifyTurnstile(new Request("http://localhost:3000/api/auth/signup"), token, "signup")
    ).resolves.toBe(true);
  });

  it("rejects a token solved on localhost in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_ENABLED", "true");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://usemuse.dev");
    stubSiteverify("localhost");

    await expect(
      verifyTurnstile(new Request("https://usemuse.dev/api/auth/signup"), token, "signup")
    ).resolves.toBe(false);
  });
});
