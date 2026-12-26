/**
 * What a site says.
 *
 * The model writes words and makes a few choices from fixed lists (template,
 * accent, icons). It never writes markup, and it never asks a question: when a
 * request leaves something out it decides, and reports what it decided so the
 * user can swap it. Facts are the exception. A number on a business page has to
 * come from the user, or it isn't shown.
 */

import {
  SITE_ACCENTS,
  SITE_ICONS,
  SITE_KINDS,
  SITE_TEMPLATE_IDS,
  type SiteAccent,
  type SiteContent,
  type SiteFact,
  type SiteFaq,
  type SiteIcon,
  type SiteKind,
  type SiteSection,
  type SiteStep,
  type SiteTemplateId,
  type WaitlistConfig
} from "@muse/shared";
import { brandBlock, brandWords } from "./brand-note.js";
import { madeUpNote } from "./made-up.js";
import { completeJson, type ChatMessage, type JsonSchema } from "./groq.js";

export type { SiteContent, WaitlistConfig };

export type SiteOutcome = {
  content: SiteContent;
  templateId: SiteTemplateId;
  /** One line for the chat saying what was made or changed. */
  intro: string;
  notes: string[];
};

const LIMITS = {
  title: 32, tagline: 90, eyebrow: 60, headline: 64, intro: 260, phrase: 30, phrases: 6, heading: 44,
  sectionTitle: 34, sectionBody: 220, point: 64, points: 3, minSections: 3, maxSections: 6,
  steps: 4, stepBody: 150, facts: 4, factValue: 14, factLabel: 40, faqs: 6, question: 90, answer: 320,
  button: 24, note: 60, closing: 64, footer: 70
} as const;
const L = LIMITS;

/* ── Schema ─────────────────────────────────────────────────────────────── */

const text = { type: "string" } as const;
const maybe = { type: ["string", "null"] } as const;

function object(properties: Record<string, unknown>) {
  return { type: "object", additionalProperties: false, properties, required: Object.keys(properties) };
}
function list(items: unknown, maxItems: number) {
  return { type: "array", maxItems, items };
}

const SITE_SCHEMA: JsonSchema = {
  name: "site",
  strict: true,
  schema: object({
    siteKind: { type: "string", enum: SITE_KINDS },
    template: { type: "string", enum: SITE_TEMPLATE_IDS },
    accent: { type: "string", enum: SITE_ACCENTS },
    title: text,
    tagline: text,
    eyebrow: text,
    headline: text,
    headlineAccent: text,
    intro: text,
    rotating: list(text, L.phrases),
    sectionsTitle: text,
    sections: list(object({ title: text, body: text, icon: text, points: list(text, L.points) }), L.maxSections),
    stepsTitle: text,
    steps: list(object({ title: text, body: text }), L.steps),
    facts: list(object({ value: text, label: text }), L.facts),
    faqs: list(object({ question: text, answer: text }), L.faqs),
    buttonLabel: maybe,
    buttonNote: maybe,
    contact: maybe,
    closingHeadline: text,
    closingBody: text,
    footerNote: text,
    reply: text,
    madeUp: list(text, 4)
  })
};

/* ── Prompt ─────────────────────────────────────────────────────────────── */

const SYSTEM_PROMPT = `You write the words for a one-page website. Designers have already built the page; you decide what it says.

SUBJECT
- Write about the exact subject the user names. It can be a business, an app, a person, a school project, a joke, a science topic or an event. Never swap it for something more sensible: "a website about 6-7" is about the 6-7 meme, not a company.
- Never ask a question. Never leave a blank or a placeholder. If something is missing (a name, an angle, an audience), decide it, make it specific and believable, and list it in madeUp in a few plain words each ("the name Crumb & Co", "the Saturday class"). Never list something the user told you. A bare "build me a landing page" gets a confident, specific idea of your own.
- Use every detail the user gave, exactly.
- If the subject is real (a meme, a science topic, a place, a well-known person), only say what you actually know. Never make up its history, dates or origin. Unsure? Write about what it's like instead. For a joke or meme, play with it; don't explain where, when or on which app it began.
- Never invent things that could mislead a real visitor: customer counts, ratings, reviews, quotes, awards, prices, discounts, free trials, guarantees, certifications, insurance, opening hours, addresses, neighbourhoods, phone numbers, emails, clients or partners. A real owner has to be able to publish this today without correcting a claim. facts holds numbers the user gave you, or for an explainer, well established real ones. Otherwise facts is [].

VOICE
- Sound like a person who knows this subject well talking to someone they like. Plain words, concrete nouns, active verbs.
- Say what a thing does or what happens, not how good it is. "We text you a photo from every walk" beats "Exceptional care for your pet".
- Every sentence must be one that could only be on THIS site. If it would fit any business, rewrite it.
- Prefer the small true detail everyone in this subject recognises (the lead by the door, the third alarm, the last slice) over a benefit.
- Be a little funny when the subject allows it.
- Never use: reliable, trusted, professional, busy pet parents, tailored, hassle-free, vibrant, dedicated, elevate, unlock, seamless, effortless, empower, transform, revolutionize, cutting-edge, next-level, game-changer, one-stop, solutions, passionate, "look no further", "we've got you covered", "take X to the next level", "not just X, but Y", "where X meets Y".
- Sentence case everywhere. No emoji, no markdown, no exclamation marks, no em dashes.

EXAMPLE of the difference, for a mobile bike repair van:
- headline. Weak: "Reliable bike repair you can trust". Good: "We fix your bike while you're at work".
- intro. Weak: "We provide professional repair services for busy cyclists." Good: "Leave it locked outside the office. We turn up with a van full of parts, sort the gears, and text you when it's ready to ride home."
- section. Weak: "Quality repairs / Our certified mechanics use top parts." Good: "Gears that click / If it skips when you stand up on a hill, it's usually the cable. That's a ten minute fix."
- faq. Weak: "What are your prices?" Good: "Do I need to be there? / No. Tell us where it's locked and what it's doing wrong."

And for a joke site about the 6-7 meme: "A lyric became a sound, the sound became a hand gesture, and now nobody needs the song." Faq: "What does it mean? / Nothing. That's why it fits everywhere."

FIELDS (stay under every limit; count characters)
- title: the name, up to ${L.title}. tagline: one plain sentence saying what it is, up to ${L.tagline}.
- eyebrow: up to ${L.eyebrow}. A concrete fact that sets the scene ("Dog walking in east Atlanta"). Never a slogan.
- headline: 3-8 words, up to ${L.headline}. The most interesting true thing you can say. Not the name, not "Welcome to".
- headlineAccent: 1-3 words copied exactly from headline that carry its punch.
- intro: 1-2 sentences, up to ${L.intro}: what it is, who it's for, why they'd care.
- rotating: 4-6 complete short phrases of 2-4 words, up to ${L.phrase} characters each, that work on their own after "${"{title}"}:". Real examples of what this covers, not adjectives.
- sectionsTitle: up to ${L.heading}, specific to this subject. Never "Our features", "What we offer" or "Why choose us".
- sections: 3-6. title 1-4 words. body 1-2 sentences, up to ${L.sectionBody}. points: 2-3 details, up to ${L.point} each, that add something the body doesn't say. icon: one of ${SITE_ICONS.join(", ")}.
- steps: 3-4 when there's a real order (how it works, a schedule, a process), otherwise []. stepsTitle up to ${L.heading} ("" when no steps).
- faqs: 3-5 questions a real visitor would type, answered straight in 1-3 sentences. Pick ones you can answer from the subject itself; skip prices, payment, hours, coverage and policies unless the user gave them. For a joke site, play them straight-faced.
- buttonLabel: a verb and an object, up to ${L.button} ("Book a walk"). null for explainers and joke sites. buttonNote: null unless the user gave a fact that helps someone click.
- contact: the link, email or phone number the user gave for the button, copied exactly. null if they gave none.
- closingHeadline up to ${L.closing}, closingBody one sentence. footerNote: a small human sign-off, no copyright line.
- reply: one short friendly sentence telling the user what you made or changed. Never a question.

LOOK
- template: "studio" (light, big type) for businesses, portfolios and people. "launch" (dark, glowing) for apps and products. "parade" (black, loud, playful) for jokes, memes, hobbies, kids and parties. "sky" (airy, serif) for explainers, wellness and events. If the user describes a look, follow that.
- accent: the colour that suits the subject (${SITE_ACCENTS.join(", ")}). If the user names a colour, use the closest. Think about what the subject looks like: plants green, bakeries amber, dogs orange, night-time violet. Blue only for water, sky or when asked.`;

const EDIT_PROMPT = `You are changing a site that already exists. You get its current content and what the user wants.
- Do what they asked, fully, everywhere it applies (a new name changes every mention). Leave everything else exactly as it is, word for word.
- A look request changes template or accent: "dark" is launch or parade, "light" is studio or sky.
- If they ask for something the page can't show (photos, a shop, a map), do the closest thing words can do and say so in reply.
- madeUp lists only what you made up in this change.`;

/* ── Shaping ────────────────────────────────────────────────────────────── */

const CONTROL = /[\u0000-\u001f\u007f]+/g;

/** Plain, single-line, trimmed text. Cut at a word when it runs long. */
function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const plain = value
    .replace(CONTROL, " ")
    .replace(/[*_`#]{2,}|^[-•]\s+/g, "")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/\s*\u2014\s*/g, ", ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:]+/, "")
    .trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max + 1);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "));
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).replace(/[\s,;:.-]+$/, "");
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function items(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}
function oneOf<T extends string>(options: readonly T[], value: unknown): T | null {
  const wanted = typeof value === "string" ? value.trim().toLowerCase() : "";
  return options.find((option) => option === wanted) ?? null;
}
/** Drops entries that repeat an earlier one: titles double as React keys and as search results. */
function distinct<T>(entries: T[], key: (entry: T) => string): T[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const id = key(entry).toLowerCase();
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Turns what someone typed into something a button can open. Null for anything that isn't a link, email or phone. */
export function contactHref(value: unknown): string | null {
  const raw = typeof value === "string" ? value.trim().replace(/[\u2010-\u2015]/g, "-") : "";
  if (!raw || raw.length > 300 || /[\s<>"']/.test(raw.replace(/^(\+?[\d\s().-]+)$/, ""))) return null;
  if (/^(mailto|tel):/i.test(raw)) return raw;
  if (/^[^\s@/]+@[^\s@/]+\.[a-z]{2,}$/i.test(raw)) return `mailto:${raw}`;
  if (/^\+?[\d\s().-]{7,20}$/.test(raw)) return `tel:${raw.replace(/[^\d+]/g, "")}`;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

const ACCENT_FOR: Record<SiteKind, SiteAccent> = {
  business: "orange", product: "violet", personal: "blue", portfolio: "rose", informational: "blue", fun: "amber", event: "rose"
};
const TEMPLATE_FOR: Record<SiteKind, SiteTemplateId> = {
  business: "studio", product: "launch", personal: "studio", portfolio: "studio", informational: "sky", fun: "parade", event: "sky"
};
/** Sites made before the React templates. Their closest match, so they still open and update. */
const OLD_TEMPLATES: Record<string, SiteTemplateId> = { signature: "launch", minimal: "studio", bold: "parade", editorial: "sky" };

/** The template to use: one that was asked for by name, else the one that suits this kind of site. */
export function resolveTemplate(content: SiteContent, wanted?: unknown): SiteTemplateId {
  const asked = typeof wanted === "string" ? wanted.trim().toLowerCase() : "";
  return oneOf(SITE_TEMPLATE_IDS, asked) ?? OLD_TEMPLATES[asked] ?? TEMPLATE_FOR[content.siteKind];
}

/** Explainers and jokes have nothing to sell, so a button on one is invented salesmanship. */
const NO_BUTTON: readonly SiteKind[] = ["informational", "fun"];

function waitlistFrom(value: unknown): WaitlistConfig | undefined {
  const raw = record(value);
  const restUrl = typeof raw.restUrl === "string" ? raw.restUrl : "";
  const anonKey = typeof raw.anonKey === "string" ? raw.anonKey : "";
  const table = typeof raw.table === "string" ? raw.table : "";
  if (!/^https:\/\//.test(restUrl) || !anonKey || !/^[a-z_][a-z0-9_]*$/i.test(table)) return undefined;
  return {
    restUrl,
    anonKey,
    table,
    heading: clean(raw.heading, L.closing) || "Join the waitlist",
    blurb: clean(raw.blurb, 160),
    buttonLabel: clean(raw.buttonLabel, L.button) || "Join"
  };
}

/**
 * Makes any content safe to draw: the model's, a saved site's, or one from
 * before the React templates. Returns null when there's nothing to build from.
 */
export function parseContent(value: unknown): SiteContent | null {
  const raw = record(value);
  const siteKind = oneOf(SITE_KINDS, raw.siteKind) ?? "informational";

  const sections: SiteSection[] = distinct(
    items(raw.sections)
      .map((item) => ({
        title: clean(item.title, L.sectionTitle),
        body: clean(item.body, L.sectionBody),
        icon: oneOf(SITE_ICONS, item.icon) ?? ("star" as SiteIcon),
        points: distinct(
          (Array.isArray(item.points) ? item.points : []).map((point) => clean(point, L.point)).filter(Boolean),
          (point) => point
        ).slice(0, L.points)
      }))
      .filter((section) => section.title && section.body),
    (section) => section.title
  ).slice(0, L.maxSections);
  if (sections.length === 0) return null;

  const tagline = clean(raw.tagline, L.tagline);
  const title = clean(raw.title, L.title) || sections[0].title;
  const headline = clean(raw.headline, L.headline) || tagline || title;
  const accentPhrase = clean(raw.headlineAccent, L.headline).replace(/[.,!?]+$/, "");
  // Match whatever case the headline really uses, or the split can't find it.
  const at = accentPhrase ? headline.toLowerCase().indexOf(accentPhrase.toLowerCase()) : -1;

  const steps: SiteStep[] = distinct(
    items(raw.steps).map((item) => ({ title: clean(item.title, L.sectionTitle), body: clean(item.body, L.stepBody) })).filter((step) => step.title && step.body),
    (step) => step.title
  ).slice(0, L.steps);
  const facts: SiteFact[] = distinct(
    items(raw.facts).map((item) => ({ value: clean(item.value, 40), label: clean(item.label, L.factLabel) })).filter((fact) => fact.value && fact.label && fact.value.length <= L.factValue + 6),
    (fact) => fact.label
  ).slice(0, L.facts);
  const faqs: SiteFaq[] = distinct(
    items(raw.faqs).map((item) => ({ question: clean(item.question, L.question), answer: clean(item.answer, L.answer) })).filter((faq) => faq.question && faq.answer),
    (faq) => faq.question
  ).slice(0, L.faqs);

  // The model answers flat (buttonLabel, contact); saved content is nested.
  const button = record(raw.cta);
  const label = clean(raw.buttonLabel ?? button.label, L.button);
  const note = clean(raw.buttonNote ?? button.note, L.note);
  const href = contactHref(raw.contact ?? button.href);
  const cta = label && (href || !NO_BUTTON.includes(siteKind)) ? { label, ...(note ? { note } : {}), ...(href ? { href } : {}) } : undefined;

  const closing = record(raw.closing);
  const closingHeadline = clean(raw.closingHeadline ?? closing.headline, L.closing);
  const waitlist = waitlistFrom(raw.waitlist);

  return {
    siteKind,
    title,
    tagline: tagline || headline,
    eyebrow: clean(raw.eyebrow, L.eyebrow),
    headline,
    headlineAccent: at >= 0 ? headline.slice(at, at + accentPhrase.length) : "",
    intro: clean(raw.intro, L.intro),
    rotating: distinct(
      (Array.isArray(raw.rotating) ? raw.rotating : [])
        .map((phrase) => clean(phrase, 80).replace(/\.$/, ""))
        // Half a phrase is worse than one fewer.
        .filter((phrase) => phrase && phrase.length <= L.phrase + 10),
      (phrase) => phrase
    ).slice(0, L.phrases),
    sectionsTitle: clean(raw.sectionsTitle, L.heading) || `About ${title}`,
    sections,
    stepsTitle: steps.length ? clean(raw.stepsTitle, L.heading) || "How it works" : "",
    steps,
    facts,
    faqs,
    ...(cta ? { cta } : {}),
    ...(closingHeadline ? { closing: { headline: closingHeadline, body: clean(raw.closingBody ?? closing.body, 180) } } : {}),
    // The page prints its own copyright line, with the right year.
    footerNote: clean(typeof raw.footerNote === "string" ? raw.footerNote.replace(/(?:©|copyright)\s*(?:\d{4})?\s*/gi, "") : "", L.footer) || title,
    accent: oneOf(SITE_ACCENTS, raw.accent) ?? ACCENT_FOR[siteKind],
    ...(waitlist ? { waitlist } : {})
  };
}

/* ── Honesty ────────────────────────────────────────────────────────────── */

const digits = (value: string): string[] => value.match(/\d[\d,.]*/g)?.map((number) => number.replace(/[,.]+$/, "").replace(/,/g, "")) ?? [];

/**
 * Drops what the user never said and a visitor might rely on: made-up figures
 * on anything but an explainer, and a button link that came from nowhere.
 */
export function keepHonest(content: SiteContent, source: string): SiteContent {
  const known = new Set(digits(source));
  const facts =
    content.siteKind === "informational"
      ? content.facts
      : content.facts.filter((fact) => {
          const numbers = digits(fact.value);
          return numbers.length > 0 && numbers.every((number) => known.has(number));
        });

  let cta = content.cta;
  if (cta?.href) {
    const bare = cta.href.replace(/^(mailto:|tel:|https?:\/\/)/i, "").replace(/\/$/, "").toLowerCase();
    const said = source.toLowerCase();
    // The model may add a country code. The last ten digits are the number.
    const found = cta.href.startsWith("tel:") ? said.replace(/\D/g, "").includes(bare.replace(/\D/g, "").slice(-10)) : said.includes(bare);
    if (!found) {
      const { href: _made, ...rest } = cta;
      cta = rest;
    }
  }
  if (cta?.note && /free|credit card|cancel|guarantee|refund|no fee|minutes?\b/i.test(cta.note) && !source.toLowerCase().includes(cta.note.toLowerCase())) {
    const { note: _promise, ...rest } = cta;
    cta = rest;
  }
  return { ...content, facts, ...(cta ? { cta } : {}) };
}

const PLACEHOLDER = /\[[^\]]{1,40}\]|\blorem ipsum\b|\byour (?:company|brand|business|product) name\b|\bTBD\b/i;
const CLICHE =
  /\b(?:elevat(?:e|es|ing)|unlock(?:s|ing)?|seamless(?:ly)?|effortless(?:ly)?|empower(?:s|ing)?|revolutioni[sz]\w*|cutting-edge|next-level|game-?changer|one-stop|look no further|got you covered)\b/i;

const CONTACT =
  /\b\d{1,5}\s+(?:[A-Z][\w']*\s+){1,3}(?:street|st|lane|ln|road|rd|avenue|ave|drive|dr|boulevard|blvd|way|court|ct|place)\b|[\w.+-]+@[\w-]+\.[a-z]{2,}|\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/gi;

/** Addresses, emails and phone numbers the user never gave. Someone could turn up at one. */
function inventedContacts(copy: string, source: string): string[] {
  const said = source.toLowerCase();
  return (copy.match(CONTACT) ?? []).filter((contact) => !said.includes(contact.toLowerCase()));
}

/** Every piece of text in a value, however deep. */
function words(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(words) : [];
}

/** What's wrong with a draft, in words the model can act on. */
export function findProblems(content: SiteContent | null, source = ""): string[] {
  if (!content) return [`Write ${L.minSections} to ${L.maxSections} sections, each with a title and a body.`];
  const problems: string[] = [];
  if (content.sections.length < L.minSections) problems.push(`Write at least ${L.minSections} sections (you have ${content.sections.length}).`);
  if (content.headline.toLowerCase() === content.title.toLowerCase()) problems.push("The headline only repeats the name. Say something.");
  const copy = words({ ...content, waitlist: undefined }).join("\n");
  const blank = copy.match(PLACEHOLDER);
  if (blank) problems.push(`"${blank[0]}" is a placeholder. Make up something specific instead.`);
  const invented = inventedContacts(copy, source);
  if (invented.length) problems.push(`You made up "${invented[0]}". Take it out and say how to find out instead.`);
  const cliche = copy.match(CLICHE);
  if (cliche) problems.push(`Rewrite the line that uses "${cliche[0]}" in plain words.`);
  return problems;
}

/* ── Writing ────────────────────────────────────────────────────────────── */

const GIVEN_CONTACT = /https?:\/\/[^\s,)]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\+?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/;

/** The user gave a way to reach them and the model didn't attach it to the button. */
function connectButton(content: SiteContent, request: string): SiteContent {
  if (!content.cta || content.cta.href) return content;
  const href = contactHref(request.match(GIVEN_CONTACT)?.[0].replace(/[.!?]+$/, ""));
  return href ? { ...content, cta: { ...content.cta, href } } : content;
}

async function write(messages: ChatMessage[], groqApiKey: string, source: string, request: string): Promise<{ raw: Record<string, unknown>; content: SiteContent }> {
  const ask = (extra: ChatMessage[], temperature: number, maxWait: number) =>
    completeJson({ messages: [...messages, ...extra], schema: SITE_SCHEMA, groqApiKey, temperature, maxTokens: 2400, maxWait, lenient: true, what: "that site" });

  // A site and then a change to it can land in the same rate-limited minute. The
  // first draft waits its turn; a second try is only a bonus, so it doesn't.
  let raw = await ask([], 0.8, 35_000);
  let content = parseContent(raw);
  const problems = findProblems(content, source);
  if (problems.length > 0) {
    const second = await ask([{ role: "user", content: `Your last draft had problems. Avoid them:\n- ${problems.join("\n- ")}` }], 0.5, 3_000).catch(() => null);
    const rewritten = second && parseContent(second);
    if (second && rewritten && findProblems(rewritten, source).length < problems.length) {
      raw = second;
      content = rewritten;
    }
  }
  if (!content) throw new Error("I couldn't write that site just now. Try again in a moment.");
  return { raw, content: connectButton(keepHonest(content, source), request) };
}

/** Something made up and then taken out again isn't worth mentioning. */
function stillThere(item: string, content: SiteContent): boolean {
  const copy = words(content).join(" ").toLowerCase();
  return digits(item).every((number) => copy.replace(/,/g, "").includes(number));
}

function outcome(raw: Record<string, unknown>, content: SiteContent, templateId: SiteTemplateId, fallback: string, source: string): SiteOutcome {
  const notes: string[] = [];
  const kept = (Array.isArray(raw.madeUp) ? raw.madeUp : []).filter((item) => typeof item === "string" && stillThere(item, content));
  const madeUp = madeUpNote(kept, source, content.title);
  if (madeUp) notes.push(madeUp);
  if (content.cta && !content.cta.href && !content.waitlist) {
    notes.push(`“${content.cta.label}” scrolls down the page for now. Send me a link, email or phone number and I'll connect it.`);
  }
  const reply = clean(raw.reply, 200);
  return { content, templateId, intro: reply && !reply.endsWith("?") ? reply : fallback, notes };
}

export async function generateSite(
  idea: string,
  groqApiKey: string,
  wantedTemplate?: unknown,
  brandNotes?: string
): Promise<SiteOutcome> {
  // A link in the brief may be to something else, so only the tone carries over.
  const toneOnly = /https?:\/\//i.test(idea);
  const brand = brandBlock(brandNotes, toneOnly);
  const { raw, content } = await write(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: brand ? `${idea}\n\n${brand}` : idea }
    ],
    groqApiKey,
    idea,
    idea
  );
  const said = brand ? `${idea}\n${brandWords(brandNotes, toneOnly)}` : idea;
  return outcome(raw, content, resolveTemplate(content, wantedTemplate || raw.template), `Here's your site for ${content.title}.`, said);
}

export async function editSite(
  current: SiteContent,
  currentTemplate: SiteTemplateId,
  instruction: string,
  groqApiKey: string
): Promise<SiteOutcome> {
  const { waitlist, cta, closing, ...rest } = current;
  const shown = {
    ...rest,
    template: currentTemplate,
    buttonLabel: cta?.label ?? null,
    buttonNote: cta?.note ?? null,
    contact: cta?.href ?? null,
    closingHeadline: closing?.headline ?? "",
    closingBody: closing?.body ?? ""
  };
  const { raw, content } = await write(
    [
      { role: "system", content: `${SYSTEM_PROMPT}\n\n${EDIT_PROMPT}` },
      { role: "user", content: `CURRENT CONTENT:\n${JSON.stringify(shown)}\n\nTHE USER WANTS:\n${instruction}` }
    ],
    groqApiKey,
    `${JSON.stringify(shown)}\n${instruction}`,
    instruction
  );
  const edited = { ...content, ...(waitlist ? { waitlist } : {}) };
  return outcome(raw, edited, resolveTemplate(edited, raw.template), "Updated.", instruction);
}
