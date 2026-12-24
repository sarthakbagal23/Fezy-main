import type { SiteContent, SiteTemplateId } from "../src/types";
import { Launch } from "../src/templates/launch";
import { Parade } from "../src/templates/parade";
import { Sky } from "../src/templates/sky";
import { Studio } from "../src/templates/studio";
import "../src/base.css";

export const TEMPLATES = { studio: Studio, launch: Launch, parade: Parade, sky: Sky };

export function Site({ content, templateId }: { content: SiteContent; templateId: SiteTemplateId }) {
  const Template = TEMPLATES[templateId] ?? Studio;
  return <Template content={content} />;
}
