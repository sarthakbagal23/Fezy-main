import { afterEach, describe, expect, it } from "vitest";
import { isAuthorizedCronRequest } from "./guardian";

function request(auth?: string): Request {
  return new Request("https://usemuse.dev/api/cron/guardian", {
    headers: auth ? { authorization: auth } : {}
  });
}

const ORIGINAL = process.env.CRON_SECRET;

afterEach(() => {
  if (ORIGINAL === undefined) {
    delete process.env.CRON_SECRET;
  } else {
    process.env.CRON_SECRET = ORIGINAL;
  }
});

describe("isAuthorizedCronRequest", () => {
  it("rejects everything when CRON_SECRET is not configured", () => {
    delete process.env.CRON_SECRET;
    expect(isAuthorizedCronRequest(request("Bearer anything"))).toBe(false);
    expect(isAuthorizedCronRequest(request())).toBe(false);
  });

  it("rejects a missing or malformed Authorization header", () => {
    process.env.CRON_SECRET = "s3cret-token";
    expect(isAuthorizedCronRequest(request())).toBe(false);
    expect(isAuthorizedCronRequest(request("s3cret-token"))).toBe(false); // no Bearer prefix
    expect(isAuthorizedCronRequest(request("Basic s3cret-token"))).toBe(false);
  });

  it("rejects a wrong token, including same-length ones", () => {
    process.env.CRON_SECRET = "s3cret-token";
    expect(isAuthorizedCronRequest(request("Bearer wrong-token!"))).toBe(false);
    expect(isAuthorizedCronRequest(request("Bearer s3cret-tokeN"))).toBe(false);
    expect(isAuthorizedCronRequest(request("Bearer short"))).toBe(false);
  });

  it("accepts the exact configured token", () => {
    process.env.CRON_SECRET = "s3cret-token";
    expect(isAuthorizedCronRequest(request("Bearer s3cret-token"))).toBe(true);
  });
});
