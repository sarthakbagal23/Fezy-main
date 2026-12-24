import { createRoot, hydrateRoot } from "react-dom/client";
import type { SiteContent, SiteTemplateId } from "../src/types";
import { Site } from "./all";

const root = document.getElementById("root");
const data = document.getElementById("site-data")?.textContent;

if (root && data) {
  const { content, templateId } = JSON.parse(data) as { content: SiteContent; templateId: SiteTemplateId };
  const site = <Site content={content} templateId={templateId} />;
  if (root.hasChildNodes()) hydrateRoot(root, site);
  else createRoot(root).render(site);

  // A preview has no address of its own, so following "#more" would load the
  // page it's embedded in, and an outside link would replace the preview.
  if (document.documentElement.dataset.preview) {
    document.addEventListener("click", (event) => {
      const link = (event.target as Element).closest("a");
      const href = link?.getAttribute("href");
      if (!href) return;
      event.preventDefault();
      if (href.startsWith("#")) document.getElementById(href.slice(1))?.scrollIntoView({ behavior: "smooth" });
    });
  }
}
