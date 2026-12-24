import type { SiteContent, SiteTemplateId } from "./site.js";

const FONTS: Record<SiteTemplateId, string> = {
  studio: "family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Instrument+Sans:wght@400..700",
  launch: "family=Geist:wght@400..700",
  parade: "family=Archivo:wdth,wght@62..125,100..900&family=Caveat:wght@700",
  sky: "family=Geist:wght@400..700&family=Instrument+Serif:ital@0;1"
};

const BACKDROPS: Record<SiteTemplateId, string> = { studio: "#fbfaf6", launch: "#08090c", parade: "#000000", sky: "#fbfcfe" };

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** JSON that can't close the script tag it sits in. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** The site's initial on a dark tile, drawn inline so there's no file to lose. */
function favicon(title: string): string {
  const initial = escapeHtml((title.match(/[\p{L}\p{N}]/u)?.[0] ?? "•").toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#111"/><text x="32" y="45" font-family="system-ui,sans-serif" font-size="38" font-weight="700" text-anchor="middle" fill="#fff">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Everything that belongs in <head> whichever way the page is built. */
export function siteHead(content: SiteContent, templateId: SiteTemplateId): string {
  const title = escapeHtml(content.tagline ? `${content.title}: ${content.tagline}` : content.title);
  const description = escapeHtml(content.intro || content.tagline);
  return [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    '<meta property="og:type" content="website">',
    '<meta name="twitter:card" content="summary">',
    `<meta name="theme-color" content="${BACKDROPS[templateId]}">`,
    `<link rel="icon" href="${favicon(content.title)}">`,
    '<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${FONTS[templateId]}&amp;display=swap">`
  ].join("\n    ");
}

export type SiteDocumentInput = {
  content: SiteContent;
  templateId: SiteTemplateId;
  /** The compiled site code: its addresses, or the code itself for a frame that can't fetch anything. */
  assets: { js: string; css: string; inline?: boolean };
  /** Server-rendered page. Empty in a preview, where the browser draws it. */
  markup?: string;
  preview?: boolean;
};

/** A complete page around the compiled React site. */
export function siteDocument({ content, templateId, assets, markup = "", preview = false }: SiteDocumentInput): string {
  return `<!doctype html>
<html lang="en"${preview ? ' data-preview="true"' : ""} style="background:${BACKDROPS[templateId]}">
  <head>
    ${siteHead(content, templateId)}
    ${assets.inline ? `<style>${assets.css.replace(/<\/style/gi, "<\\/style")}</style>` : `<link rel="stylesheet" href="${escapeHtml(assets.css)}">`}
    <script>document.documentElement.classList.add("js")</script>
    <script type="application/json" id="site-data">${scriptJson({ content, templateId })}</script>
    ${assets.inline ? `<script type="module">${assets.js.replace(/<\/script/gi, "<\\/script")}</script>` : `<script defer src="${escapeHtml(assets.js)}"></script>`}${preview ? "" : '\n    <script defer src="/_vercel/insights/script.js"></script>'}
  </head>
  <body>
    <div id="root">${markup}</div>
  </body>
</html>
`;
}
