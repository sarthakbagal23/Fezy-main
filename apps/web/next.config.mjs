/** @type {import('next').NextConfig} */

// Baseline security headers for every route. A strict nonce-based CSP needs a
// dynamic rendering rollout, so it is intentionally not applied here yet.
const securityHeaders = [
  // Force HTTPS for two years once a browser has seen the site over TLS.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Never MIME-sniff responses.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // The app is never legitimately framed — blocks clickjacking.
  { key: "X-Frame-Options", value: "DENY" },
  // Don't leak full URLs (which carry OAuth state/workspace ids) cross-origin.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Microphone stays available to same-origin (VoiceInput); the rest is off.
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" }
];

const nextConfig = {
  // Compile workspace-package TypeScript source directly instead of
  // requiring a pre-built dist/ — fixes Vercel monorepo builds.
  transpilePackages: ["@muse/shared", "@muse/skills"],

  // The live motion preview route reads the supplied film templates at
  // runtime. Keep those files in a serverless deployment's traced bundle.
  outputFileTracingIncludes: {
    "/motion-preview/[template]": ["./reel/**/*", "./pop/**/*", "./cine/cine/**/*", "./lore/**/*"],
    "/motion-preview/[template]/[...file]": ["./reel/**/*", "./pop/**/*", "./cine/cine/**/*", "./lore/**/*"]
  },

  // Pages that were renamed; old links and notifications still land.
  async redirects() {
    return [
      { source: "/dashboard/guardian", destination: "/dashboard/updates", permanent: true },
      { source: "/dashboard/skills/motion-marketing", destination: "/dashboard/skills/launch-video", permanent: true }
    ];
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders
      },
      {
        // The app-wide frame deny policy is right for pages, but the animated
        // result preview is deliberately embedded by the authenticated app.
        source: "/motion-preview/:path*",
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }]
      }
    ];
  }
};

export default nextConfig;
