/**
 * The files behind a site: a React project for the user's repository, and the
 * same project already compiled for Vercel. They come from one set of
 * components, so what's in the repo is what's online.
 */

import { siteDocument, siteHead, type SiteContent, type SiteDraft, type SiteTemplateId } from "@muse/shared";
import { SITE_CSS, SITE_JS, SITE_SOURCES } from "../generated/site-assets.js";
import { renderMarkup } from "../generated/site-server.js";

export type ProjectFile = { path: string; content: string };

/** The one file that says what the site is. The page reads it, and so does Fezy when it makes a change. */
export const SITE_FILE = "src/site.json";
/** Where it lived in sites made before the React templates. */
export const OLD_SITE_FILE = "muse.site.json";

/**
 * Guards against ever writing a privileged Supabase key into a public page.
 * Legacy keys are JWTs with a role claim; new ones are prefixed.
 */
export function assertAnonKey(key: string): void {
  if (!key) throw new Error("A Supabase anon key is required to show the waitlist form.");
  if (key.startsWith("sb_secret_")) throw new Error("Refusing to put a Supabase secret key in a public page.");

  const segments = key.split(".");
  if (segments.length !== 3) return;
  let role: unknown;
  try {
    role = (JSON.parse(Buffer.from(segments[1], "base64url").toString("utf8")) as { role?: unknown }).role;
  } catch {
    return; // Not a JWT after all.
  }
  if (role && role !== "anon") throw new Error(`Refusing to put a Supabase "${String(role)}" key in a public page.`);
}

/** Where a published site reports its visits. Both values are public: they're in the page. */
export type TrackingConfig = { endpoint: string; key: string };

export const TRACKING_KEY_PATTERN = /^[a-f0-9]{24}$/;

const TRACKER_PATH = "track.js";
const TRACKER_TAG = `<script defer src="/${TRACKER_PATH}"></script>`;

/**
 * The script that counts visits. No cookies and nothing about who the visitor
 * is: just what happened, and which tagged link or site brought them.
 */
export function trackerScript({ endpoint, key }: TrackingConfig): string {
  return `// Counts page views, link clicks and signups for this site and reports them to Fezy.
// No cookies, nothing that identifies the visitor. Delete the tag that loads this file to turn it off.
(function () {
  var endpoint = ${JSON.stringify(endpoint)};
  var key = ${JSON.stringify(key)};
  var host = location.hostname;
  if (!host || host === "localhost" || host === "127.0.0.1") return;

  function tag(value) {
    var clean = String(value || "").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40);
    return clean || null;
  }
  function referrer() {
    try {
      var from = new URL(document.referrer).hostname.replace(/^(www|l|lm|m|out)\\./, "");
      if (!from || from === host) return null;
      var names = { "t.co": "x", "x.com": "x", "lnkd.in": "linkedin", "linkedin.com": "linkedin", "instagram.com": "instagram", "facebook.com": "facebook", "youtube.com": "youtube", "tiktok.com": "tiktok", "reddit.com": "reddit", "google.com": "google" };
      return tag(names[from] || from);
    } catch (error) {
      return null;
    }
  }

  var params = new URLSearchParams(location.search);
  var source = tag(params.get("ref") || params.get("utm_source"));
  try {
    source = source || sessionStorage.getItem("fezy:ref") || referrer();
    if (source) sessionStorage.setItem("fezy:ref", source);
  } catch (error) {
    source = source || referrer();
  }

  function send(kind, target) {
    try {
      fetch(endpoint, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        keepalive: true,
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ key: key, kind: kind, source: source, target: target })
      }).catch(function () {});
    } catch (error) {}
  }

  function clicked(event) {
    var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    var href = link && link.getAttribute("href");
    if (!href || href.charAt(0) === "#") return;
    var url;
    try {
      url = new URL(href, location.href);
    } catch (error) {
      return;
    }
    // Addresses and numbers aren't kept, and neither is anything after "?".
    if (url.protocol === "mailto:") send("click", "email");
    else if (url.protocol === "tel:") send("click", "phone");
    else if (url.protocol === "http:" || url.protocol === "https:") send("click", url.origin + url.pathname);
  }

  send("view");
  document.addEventListener("click", clicked);
  document.addEventListener("auxclick", function (event) {
    if (event.button === 1) clicked(event);
  });
  window.addEventListener("fezy:signup", function () {
    send("signup");
  });
})();
`;
}

const COMPONENTS: Record<SiteTemplateId, string> = { studio: "Studio", launch: "Launch", parade: "Parade", sky: "Sky" };

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** README text can't smuggle in headings, links or HTML from the site's words. */
function markdownText(value: string): string {
  return value.replace(/[\\`*_[\]<>#|]/g, "\\$&").replace(/\s+/g, " ").trim();
}

function packageName(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "site";
}

/** A Vite project the user can clone, run and edit. */
export function projectFiles({ idea, content, templateId, tracking }: SiteDraft & { tracking?: TrackingConfig }): ProjectFile[] {
  if (content.waitlist) assertAnonKey(content.waitlist.anonKey);
  const component = COMPONENTS[templateId];
  const template = [`src/templates/${templateId}.tsx`, `src/templates/${templateId}.css`];

  return [
    {
      path: "package.json",
      content: json({
        name: packageName(content.title),
        private: true,
        version: "1.0.0",
        type: "module",
        scripts: { dev: "vite", build: "tsc && vite build", preview: "vite preview" },
        dependencies: { "lucide-react": "^0.468.0", react: "^19.2.3", "react-dom": "^19.2.3" },
        devDependencies: {
          "@types/react": "^19.2.0",
          "@types/react-dom": "^19.2.0",
          "@vitejs/plugin-react": "^5.0.0",
          typescript: "^5.5.4",
          vite: "^7.0.0"
        }
      })
    },
    {
      path: "index.html",
      content: `<!doctype html>
<html lang="en">
  <head>
    ${siteHead(content, templateId)}
    <script>document.documentElement.classList.add("js")</script>${tracking ? `\n    ${TRACKER_TAG}` : ""}
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`
    },
    { path: "vite.config.ts", content: `import react from "@vitejs/plugin-react";\nimport { defineConfig } from "vite";\n\nexport default defineConfig({ plugins: [react()] });\n` },
    {
      path: "tsconfig.json",
      content: json({
        compilerOptions: {
          target: "ES2022", lib: ["ES2022", "DOM", "DOM.Iterable"], module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx",
          strict: true, noEmit: true, skipLibCheck: true, resolveJsonModule: true, types: ["vite/client"]
        },
        include: ["src"]
      })
    },
    { path: "vercel.json", content: json({ framework: "vite" }) },
    { path: ".gitignore", content: "node_modules\ndist\n.vercel\n" },
    {
      path: "README.md",
      content: `# ${markdownText(content.title)}

${markdownText(content.tagline)}

A React site built with Vite.

\`\`\`bash
npm install
npm run dev
\`\`\`

- \`${SITE_FILE}\` holds every word on the page. Change it and the page follows.
- \`src/templates/${templateId}.tsx\` and \`.css\` are the design.

${tracking ? `\nThe published page counts views, link clicks and signups (\`public/${TRACKER_PATH}\`, no cookies). Remove its script tag from \`index.html\` to turn that off.\n` : ""}
Made with Fezy from: "${markdownText(idea).slice(0, 300)}"
`
    },
    { path: SITE_FILE, content: json({ idea, templateId, content, ...(tracking ? { tracking } : {}) }) },
    ...(tracking ? [{ path: `public/${TRACKER_PATH}`, content: trackerScript(tracking) }] : []),
    {
      path: "src/main.tsx",
      content: `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./base.css";
import site from "./site.json";
import { ${component} } from "./templates/${templateId}";
import type { SiteContent } from "./types";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <${component} content={site.content as SiteContent} />
  </StrictMode>
);
`
    },
    ...["src/types.ts", "src/ui.tsx", "src/base.css", ...template].map((path) => ({ path, content: SITE_SOURCES[path] }))
  ];
}

/** The finished page, already drawn as HTML so it shows before any script runs. */
export function deployFiles(content: SiteContent, templateId: SiteTemplateId, tracking?: TrackingConfig): ProjectFile[] {
  if (content.waitlist) assertAnonKey(content.waitlist.anonKey);
  const page = siteDocument({
    content,
    templateId,
    assets: { js: "/assets/site.js", css: "/assets/site.css" },
    markup: renderMarkup(content, templateId)
  });
  return [
    {
      path: "index.html",
      content: tracking ? page.replace("</head>", () => `  ${TRACKER_TAG}\n  </head>`) : page
    },
    ...(tracking ? [{ path: TRACKER_PATH, content: trackerScript(tracking) }] : []),
    { path: "assets/site.js", content: SITE_JS },
    { path: "assets/site.css", content: SITE_CSS }
  ];
}
