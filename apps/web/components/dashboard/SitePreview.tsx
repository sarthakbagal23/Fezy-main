"use client";

import { SITE_TEMPLATES, siteDocument, type SiteDraft, type SiteTemplateId } from "@muse/shared";
import { ExternalLink, Monitor, Rocket, Smartphone } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../ui/Button";

type Device = "desktop" | "mobile";

/** Viewport the page is drawn at, then scaled down to fit the chat. */
const VIEWPORT: Record<Device, { width: number; height: number }> = {
  desktop: { width: 1280, height: 860 },
  mobile: { width: 390, height: 780 }
};

type Runtime = { js: string; css: string };
let runtime: Promise<Runtime> | null = null;

/**
 * The compiled site code, fetched once. It goes inside each preview because a
 * sandboxed frame has no origin, and some browsers won't let it request ours.
 */
function loadRuntime(): Promise<Runtime> {
  const read = async (file: string): Promise<string> => {
    const response = await fetch(`/site-runtime/${file}`);
    if (!response.ok) throw new Error(`${file} returned ${response.status}`);
    return response.text();
  };
  runtime ??= Promise.all([read("site.js"), read("site.css")]).then(([js, css]) => ({ js, css }));
  // A failed load shouldn't stick: the next try starts over.
  runtime.catch(() => {
    runtime = null;
  });
  return runtime;
}

/**
 * Opens the draft full size in a new tab. The tab holds a sandboxed frame
 * rather than the page itself: a blob made here shares this origin, and
 * generated pages don't get to run as the dashboard.
 */
function openFullSize(html: string, title: string): void {
  const attribute = (value: string): string => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${attribute(title)}</title><style>html,body{margin:0;height:100%}iframe{display:block;width:100%;height:100%;border:0}</style><iframe sandbox="allow-scripts" title="${attribute(title)}" srcdoc="${attribute(html)}"></iframe>`;
  const url = URL.createObjectURL(new Blob([page], { type: "text/html" }));
  window.open(url, "_blank", "noopener");
  // Give the tab time to load before releasing the address.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The working site in the chat: scroll it, click it, try it in each design. */
export function SiteDraftView({
  site,
  message,
  notes,
  onPublish
}: {
  site: SiteDraft;
  /** What was made or changed, in a sentence. */
  message?: string;
  notes: string[];
  onPublish?: (site: SiteDraft) => void;
}): JSX.Element {
  // Results only render in the browser, after a reply, so `window` is there.
  const [device, setDevice] = useState<Device>(() => (window.innerWidth < 640 ? "mobile" : "desktop"));
  const [templateId, setTemplateId] = useState<SiteTemplateId>(site.templateId);
  const [space, setSpace] = useState(0);
  const shellRef = useRef<HTMLDivElement>(null);
  const { width, height } = VIEWPORT[device];
  const scale = space ? Math.min(1, space / width) : 0;
  const { title } = site.content;

  const [code, setCode] = useState<Runtime | null>(null);
  const [failed, setFailed] = useState(false);
  const html = useMemo(
    () => (code ? siteDocument({ content: site.content, templateId, assets: { ...code, inline: true }, preview: true }) : ""),
    [code, site, templateId]
  );

  const load = useCallback(() => {
    setFailed(false);
    loadRuntime().then(setCode, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return undefined;
    const observer = new ResizeObserver(() => setSpace(shell.clientWidth));
    observer.observe(shell);
    setSpace(shell.clientWidth);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="chat-result">
        {message ? <p className="site-preview__message">{message}</p> : null}
        <div className="site-preview">
          <div className="site-preview__bar">
            <span aria-hidden="true" className="site-preview__dots">
              <i /><i /><i />
            </span>
            <span className="site-preview__url">{site.repo ? `${title}, not live yet` : `${title}, draft`}</span>
            <span className="site-preview__tools">
              {(["desktop", "mobile"] as const).map((name) => (
                <button
                  aria-label={name === "desktop" ? "Show on a computer" : "Show on a phone"}
                  aria-pressed={device === name}
                  className={`site-preview__tool${device === name ? " is-active" : ""}`}
                  key={name}
                  onClick={() => setDevice(name)}
                  type="button"
                >
                  {name === "desktop" ? <Monitor size={14} /> : <Smartphone size={14} />}
                </button>
              ))}
            </span>
          </div>

          <div aria-label="Design" className="tmpl-picker" role="group">
            {SITE_TEMPLATES.map((template) => (
              <button
                aria-pressed={template.id === templateId}
                className={`tmpl-picker__item${template.id === templateId ? " is-active" : ""}`}
                key={template.id}
                onClick={() => setTemplateId(template.id)}
                title={template.description}
                type="button"
              >
                {template.name}
              </button>
            ))}
          </div>

          <div className="site-preview__shell" ref={shellRef} style={{ aspectRatio: `${width} / ${height}`, maxHeight: height }}>
            {html ? (
              <iframe
                className="site-preview__frame"
                key={`${templateId}-${device}`}
                sandbox="allow-scripts"
                srcDoc={html}
                style={{
                  width,
                  height,
                  left: Math.max(0, (space - width * scale) / 2),
                  transform: `scale(${scale})`,
                  transformOrigin: "top left"
                }}
                title={`${title} preview`}
              />
            ) : (
              <div className="site-preview__waiting" role="status">
                {failed ? <Button size="sm" variant="secondary" onClick={load}>Load the preview again</Button> : "Opening the preview…"}
              </div>
            )}
          </div>
        </div>

        <div className="chat-result__cta">
          {onPublish ? (
            <Button size="sm" onClick={() => onPublish({ ...site, templateId })}>
              <Rocket size={13} /> {site.repo ? "Update the live site" : "Launch it"}
            </Button>
          ) : null}
          <Button disabled={!html} size="sm" variant="secondary" onClick={() => openFullSize(html, title)}>
            <ExternalLink size={13} /> Open full size
          </Button>
          <span className="chat-result__note">
            {site.repo ? (
              <>Updates <code>{site.repo}</code> and the live site.</>
            ) : (
              "Launching saves the React code to your GitHub and puts it live on Vercel."
            )}
          </span>
        </div>

        {notes.length ? (
          <ul className="carousel-notes">
            {notes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        ) : null}
      </div>
      <div className="imessage-bubble imessage-bubble--assistant imessage-followup-bubble">
        Tell me what to change, or say &ldquo;launch it&rdquo; when you want it online 🚀
      </div>
    </>
  );
}
