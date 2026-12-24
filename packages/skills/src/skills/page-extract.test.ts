import { describe, expect, it } from "vitest";
import { assertFetchableUrl, isPublicAddress } from "../safe-fetch.js";
import { extractPage, imageInfo, screenCandidate } from "./page-extract.js";

const HTML = `<!doctype html>
<html><head>
  <title>Fallback title</title>
  <meta property="og:title" content="HackWeek 2026 &amp; Friends">
  <meta name="description" content="A 48 hour hackathon in Atlanta.">
  <meta property="og:image" content="/images/hero.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="1200">
  <meta name="theme-color" content="#f50">
  <link rel="icon" href="/brand.png">
  <script>window.secret = "ignore me"</script>
  <style>.x { color: red }</style>
</head><body>
  <nav><a href="/">Home</a><a href="/about">About</a></nav>
  <h1>Build for 48 hours</h1>
  <p>120 builders joined last year.&nbsp;Register by Nov 1.</p>
  <img src="/img/favicon-32.png" alt="">
  <img src="/img/team.jpg" srcset="/img/team-400.jpg 400w, /img/team-1600.jpg 1600w" alt="The team">
  <img src="https://cdn.example.com/silicon-valley.jpg" width="1600" height="900">
  <img src="/img/small.jpg" width="300" height="200">
</body></html>`;

describe("extractPage", () => {
  const page = extractPage(HTML, "https://hack.example.com/event");

  it("prefers og metadata and decodes entities", () => {
    expect(page.title).toBe("HackWeek 2026 & Friends");
    expect(page.description).toBe("A 48 hour hackathon in Atlanta.");
  });

  it("keeps content text and drops scripts, styles and nav", () => {
    expect(page.text).toContain("120 builders joined last year.");
    expect(page.text).toContain("Register by Nov 1.");
    expect(page.text).not.toContain("ignore me");
    expect(page.text).not.toContain("color: red");
    expect(page.text).not.toContain("About");
    expect(page.headings).toEqual(["Build for 48 hours"]);
  });

  it("normalizes the declared brand colour", () => {
    expect(page.brandColors).toEqual(["#FF5500"]);
  });

  it("resolves image URLs, og first, and picks the widest srcset entry", () => {
    expect(page.imageCandidates[0]).toMatchObject({
      url: "https://hack.example.com/images/hero.jpg",
      source: "og",
      declaredWidth: 1200
    });
    expect(page.imageCandidates.map((c) => c.url)).toContain("https://hack.example.com/img/team-1600.jpg");
  });

  it("keeps likely logo files apart from marketing images", () => {
    expect(page.logoCandidates).toContainEqual({ url: "https://hack.example.com/brand.png", source: "page" });
  });
});

describe("screenCandidate", () => {
  it("skips icons, trackers, cookie banners and small images", () => {
    expect(screenCandidate({ url: "https://a.com/img/favicon-32.png", source: "page" })).toBe("icon or logo");
    expect(screenCandidate({ url: "https://a.com/brand/logo.png", source: "page" })).toBe("icon or logo");
    expect(screenCandidate({ url: "https://a.com/icons.svg", source: "page" })).toBe("icon or vector graphic");
    expect(screenCandidate({ url: "https://www.facebook.com/tr?id=1", source: "page" })).toBe("tracking pixel");
    expect(screenCandidate({ url: "https://a.com/x.png", source: "page", alt: "Cookie consent" })).toBe("cookie banner");
    expect(screenCandidate({ url: "https://a.com/x.jpg", source: "page", declaredWidth: 300, declaredHeight: 200 })).toBe(
      "too small (300×200)"
    );
  });

  it("doesn't mistake words that contain 'icon' for icons", () => {
    expect(screenCandidate({ url: "https://cdn.example.com/silicon-valley.jpg", source: "page" })).toBeNull();
  });
});

describe("imageInfo", () => {
  it("reads PNG dimensions", () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(1080, 16);
    png.writeUInt32BE(1350, 20);
    expect(imageInfo(png)).toEqual({ format: "png", width: 1080, height: 1350 });
  });

  it("walks JPEG segments to the frame header", () => {
    const jpeg = Buffer.from([
      0xff, 0xd8, // SOI
      0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0, 2 bytes payload
      0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x20, 0x04, 0xb0, 0x03 // SOF0: 800 tall, 1200 wide
    ]);
    expect(imageInfo(jpeg)).toEqual({ format: "jpeg", width: 1200, height: 800 });
  });

  it("identifies formats the renderer can't draw", () => {
    const gif = Buffer.from("GIF89a\x10\x00\x20\x00", "binary");
    expect(imageInfo(gif)).toEqual({ format: "gif", width: 16, height: 32 });
  });

  it("returns null for non-images", () => {
    expect(imageInfo(Buffer.from("<html>"))).toBeNull();
  });
});

describe("isPublicAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.5.4",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "::",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "64:ff9b::a9fe:a9fe",
    "2002:a9fe:a9fe::1"
  ])("rejects %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });

  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });
});

describe("assertFetchableUrl", () => {
  it.each([
    "file:///etc/passwd",
    "ftp://example.com/",
    "http://user:pass@example.com/",
    "http://example.com:8080/",
    "http://localhost/",
    "http://127.0.0.1/",
    "http://[::1]/",
    "http://metadata.google.internal/"
  ])("rejects %s", (url) => {
    expect(() => assertFetchableUrl(url)).toThrow();
  });

  it("accepts an ordinary https link", () => {
    expect(assertFetchableUrl("https://example.com/event").hostname).toBe("example.com");
  });
});
