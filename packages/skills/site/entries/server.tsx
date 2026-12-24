import { renderToString } from "react-dom/server";
import type { SiteContent, SiteTemplateId } from "../src/types";
import { Site } from "./all";

export function renderMarkup(content: SiteContent, templateId: SiteTemplateId): string {
  return renderToString(<Site content={content} templateId={templateId} />);
}
