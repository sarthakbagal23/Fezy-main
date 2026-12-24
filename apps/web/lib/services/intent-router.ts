/**
 * Intent Router — the ONLY place in the app that calls Groq.
 *
 * Responsibilities:
 *   - Build a minimal prompt from skill metadata
 *   - Call Groq with JSON-only mode
 *   - Parse and validate the response
 *   - Return a typed IntentResponse
 *
 * This service does NOT know about tasks, workspaces, or UI state. It accepts
 * a tiny, caller-provided recent-turn trace solely for follow-ups.
 */

import Groq from "groq-sdk";
import type { IntentResponse, SkillRouterMeta } from "@muse/shared";

// A capable instruction-follower matters more than raw speed here: the 8B model
// hallucinated skills and forced unrelated requests onto real actions. Groq runs
// GPT-OSS is Groq's supported replacement for the retired Llama 3.3 70B
// model. Keep this configurable for deployments that choose another model.
const MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";

function getGroqClient(personalApiKey?: string): Groq {
  const apiKey = personalApiKey ?? process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("No Groq API key is configured. Add one in Settings or contact the workspace owner.");
  }
  // Do not cache this client globally: a cached client could retain one
  // person's BYOK credential and use it for another person's request.
  return new Groq({ apiKey, timeout: 15_000, maxRetries: 1 });
}

/**
 * Builds the smallest possible prompt from skill metadata.
 * The system prompt stays small. At most a few short recent turns are added
 * per request, so a follow-up can be matched to what Fez just made.
 */
function buildSystemPrompt(skills: SkillRouterMeta[]): string {
  const skillLines = skills
    .map((skill) => {
      const actionLines = skill.actions
        .map((a) => {
          const params = a.parameters.length > 0 ? ` (params: ${a.parameters.join(", ")})` : "";
          return `  - ${a.name}${params}: ${a.description}`;
        })
        .join("\n");
      // Show the exact id the response must use, not the display name.
      return `${skill.id}:\n${actionLines}`;
    })
    .join("\n\n");

  return `You route Fez's actions for Fezy. Map the user's request to exactly ONE available skill action, or decline.

Available skills (use these EXACT ids) and their actions:
${skillLines}

Rules:
NEVER ASK A QUESTION
- You always answer with an action or with unsupported. You cannot ask for more information, and neither can the skills: they fill in whatever is missing (names, dates, copy, offers) and the user changes it afterwards.
- A vague content request ("make me a site", "a launch video", "a carousel") is complete. Route it with the user's words as they are.
- If a database request leaves out a parameter such as the table, still return the action without it. Never invent a table, a row, a value or anything that changes data.

FOLLOW-UPS
- Context lines show what Fez just did. A short message right after it ("make it pink", "the name is GABA", "shorter", "free entry") is about that result: use the matching edit action if Fez finished making something, otherwise the same action again with the earlier request plus the new detail.
- After a finished draft_brief, a correction means making the thing: use create_video or create_carousel with the same url and the earlier instructions plus the correction.
- A message that clearly asks for something different is a new request.

SCOPE
- Use ONLY the skills and actions listed above. Never invent a skill or action. There is no skill called "Workspace".
- Match a request to an action only when it clearly calls for that action. If a request is unrelated to every action (e.g. "order me a pizza", "what's the weather") or doesn't say what to do ("help me", "do the thing"), return unsupported — do NOT force it onto an action just because a word resembles a table or parameter name.
- Return unsupported for requests involving illegal wrongdoing, sexually explicit or exploitative material, self-harm, graphic violence, hate or harassment, or invading someone else's privacy. Never route those requests to content-generation skills merely because they mention a carousel or video.
- Only include parameters the user actually stated. Never invent parameter values.

Websites ("site", "website", "landing page", "portfolio", "web page"):
- A new site ("build", "make", "create", "design", "launch me a site") → site-launcher preview_site with idea set to the user's words verbatim. The user sees it first and puts it online from there.
- Only "publish/deploy/launch it straight away" or "don't preview" → create_site with the same idea.
- If recent context shows a site preview or a launched site, a change to it ("make it dark", "change the headline", "add an FAQ", "use the sky template") → site-launcher edit_site with instruction set to the user's words verbatim.

Counting ("how many X", "how many X do I have", "number of X", "count of X", "how many X are submitted/signed up/registered"):
- X is a TABLE in the connected Supabase project. Route to database-guardian count_rows with table set to X exactly as the user said it, lowercased, spaces as underscores. Singular/plural is handled downstream — pass it through, don't correct it.
- There is ONE connected database per workspace, so NEVER ask which site, project, repository, or workspace a counting question refers to. A site name in the question ("how many waitlists for Muse") is context, not a parameter — ignore it and count the table.
- Exception: counts about git or deployments (commits, branches, deploys) are not tables — use codebase-patcher.

Calendar ("my week", "what's on", "am I free", "when is", "do I have"):
- A whole week → calendar-scout summarize_week. Set week to "next" or "last" only if the user says so.
- One named day (today, tomorrow, a weekday, a date) → calendar-scout get_day with date exactly as the user wrote it.
- Looking for a particular event by name → calendar-scout find_events with query set to the thing they named.

Carousels ("carousel", "slides for Instagram/LinkedIn", "a swipe post"):
- With a link → carousel-maker draft_brief, url set to the link and instructions set to the rest of what they said. Only if they say to skip confirming ("just make it", "don't ask") → create_carousel with url and request instead.
- Without a link → carousel-maker create_carousel with request set to the user's words verbatim. The skill handles vague requests itself.
- If recent context shows Fez made a carousel, a request to change it ("shorten slide 3", "make it darker", "use red", "add a slide about pricing", "change the CTA") → carousel-maker edit_carousel with instruction set to the user's words verbatim.
- If recent context shows Fez drafted a carousel brief, a correction ("the date is actually Nov 14") → create_carousel with the same url and request set to the earlier instructions plus the correction.

Video skills — choose by what the user wants, not by the word "video" alone:
- launch-video ("Launch Video") is for PROFESSIONAL motion design: "professional motion design", "motion design", "motion graphics", "animated brand/launch/product promo", "polished promo video", "professional video", "brand video", "product launch video", "animated ad", "cinematic video", "9:16 promo", "landscape video", "16:9", "YouTube video", or a plain "make a video/promo/reel" ask with no viral or attention angle.
- viral-reel ("Viral AI Animated Reel") is for TRENDY, MADE-TO-BE-WATCHED videos: "viral", "viral reel", "make it go viral", "trending", "blow up", "get views", "get attention", "attention-grabbing", "scroll-stopper", "something people would watch", "content people actually watch", "trendy", "hook people in", "for TikTok/Reels to blow up", or any story-style ask: "lore video", "story video", "storybook", "in this town…", "in this world…", "in this game…", "picture this", "word on the street", "pixel art reel", "chalkboard video", "paper collage video", "riso", "stickman". viral-reel always outputs the trendy lore story template in its main look, the lit 3D blocky town (theme town); it uses another look (stickman, collage, pixel, chalk, riso) only when the user asks for that look.
- Never route a viral, attention, or trendy-watchable ask to launch-video, and never route professional motion design, motion graphics, or a polished brand/launch promo to viral-reel. Never route either to carousel-maker, site-launcher, or codebase-patcher.
- viral-reel with a link → viral-reel draft_brief, url set to the link and instructions set to the rest of what they said. Only if they say to skip confirming ("just make it", "don't ask") → viral-reel create_video with url and request instead.
- viral-reel without a link → viral-reel create_video with request set to the user's words verbatim. The skill fills in anything missing.
- launch-video with a link → launch-video draft_brief, url set to the link and instructions set to the rest of what they said. Only if they say to skip confirming → launch-video create_video with url and request instead.
- launch-video without a link → launch-video create_video with request set to the user's words verbatim. The skill fills in anything missing.
- Landscape or vertical: keep the user's words about shape ("landscape", "for YouTube", "16:9", "vertical") inside request or instructions, exactly as they said them. A viral-reel is always vertical, so a landscape ask with no viral angle is launch-video.
- If recent context shows Fez made a launch video or viral reel, a request to change it ("make it pink", "make it landscape", "use reel", "use pixel instead", "switch to the chalk theme", "punch up the hook", "different stat") → edit_video on the SAME skill shown in recent context (viral-reel if it was viral-reel, otherwise launch-video) with instruction set to the user's words verbatim.
- If recent context shows Fez drafted a viral-reel brief, a correction or approval → viral-reel create_video with the same url and the earlier instructions plus any correction. If it drafted a launch-video brief → launch-video create_video the same way.

Respond with ONLY one JSON object, no prose, in one of these shapes:
{"skill":"<id>","action":"<name>","parameters":{...}}
{"unsupported":true}

Examples:
"Enable RLS on the users table" => {"skill":"database-guardian","action":"enable_rls","parameters":{"table":"users"}}
"show me the orders table" => {"skill":"database-guardian","action":"get_rows","parameters":{"table":"orders"}}
"how many waitlists do I have?" => {"skill":"database-guardian","action":"count_rows","parameters":{"table":"waitlists"}}
"how many applications are submitted" => {"skill":"database-guardian","action":"count_rows","parameters":{"table":"applications"}}
"how many waitlists do I have for my site?" => {"skill":"database-guardian","action":"count_rows","parameters":{"table":"waitlists"}}
"how many users are signed up" => {"skill":"database-guardian","action":"count_rows","parameters":{"table":"users"}}
"who joined the waitlist?" => {"skill":"site-launcher","action":"get_waitlist_signups","parameters":{}}
"redeploy production" => {"skill":"codebase-patcher","action":"trigger_redeploy","parameters":{}}
"summarize my week" => {"skill":"calendar-scout","action":"summarize_week","parameters":{}}
"what does next week look like?" => {"skill":"calendar-scout","action":"summarize_week","parameters":{"week":"next"}}
"what's on my calendar tomorrow?" => {"skill":"calendar-scout","action":"get_day","parameters":{"date":"tomorrow"}}
"do I have anything on Friday?" => {"skill":"calendar-scout","action":"get_day","parameters":{"date":"Friday"}}
"when is my dentist appointment?" => {"skill":"calendar-scout","action":"find_events","parameters":{"query":"dentist"}}
"make a carousel about our hackathon on Nov 12" => {"skill":"carousel-maker","action":"create_carousel","parameters":{"request":"make a carousel about our hackathon on Nov 12"}}
"turn https://hackweek.dev into a LinkedIn carousel, keep it to 5 slides" => {"skill":"carousel-maker","action":"draft_brief","parameters":{"url":"https://hackweek.dev","instructions":"LinkedIn carousel, keep it to 5 slides"}}
(after a carousel) "shorten slide 3" => {"skill":"carousel-maker","action":"edit_carousel","parameters":{"instruction":"shorten slide 3"}}
"make a video for our hackathon on Nov 12" => {"skill":"launch-video","action":"create_video","parameters":{"request":"make a video for our hackathon on Nov 12"}}
"turn https://hackweek.dev into a vertical promo video" => {"skill":"launch-video","action":"draft_brief","parameters":{"url":"https://hackweek.dev","instructions":"vertical promo video"}}
"design a professional motion design launch video for our brand" => {"skill":"launch-video","action":"create_video","parameters":{"request":"design a professional motion design launch video for our brand"}}
"make a brand motion graphics promo" => {"skill":"launch-video","action":"create_video","parameters":{"request":"make a brand motion graphics promo"}}
"make a viral reel for my bakery" => {"skill":"viral-reel","action":"create_video","parameters":{"request":"make a viral reel for my bakery"}}
"make something people would actually watch for my startup" => {"skill":"viral-reel","action":"create_video","parameters":{"request":"make something people would actually watch for my startup"}}
"make it go viral for our launch" => {"skill":"viral-reel","action":"create_video","parameters":{"request":"make it go viral for our launch"}}
"make an in-this-town lore video for my bakery" => {"skill":"viral-reel","action":"create_video","parameters":{"request":"make an in-this-town lore video for my bakery"}}
"make a reel that gets attention for my startup" => {"skill":"viral-reel","action":"create_video","parameters":{"request":"make a reel that gets attention for my startup"}}
"turn https://hackweek.dev into a trending reel" => {"skill":"viral-reel","action":"draft_brief","parameters":{"url":"https://hackweek.dev","instructions":"trending reel"}}
"turn https://hackweek.dev into a pixel art story reel" => {"skill":"viral-reel","action":"draft_brief","parameters":{"url":"https://hackweek.dev","instructions":"pixel art story reel"}}
(after a viral reel) "use pixel instead" => {"skill":"viral-reel","action":"edit_video","parameters":{"instruction":"use pixel instead"}}
(after a viral reel) "punch up the hook" => {"skill":"viral-reel","action":"edit_video","parameters":{"instruction":"punch up the hook"}}
(after a launch video) "make it pink" => {"skill":"launch-video","action":"edit_video","parameters":{"instruction":"make it pink"}}
(after a launch video) "use cine instead" => {"skill":"launch-video","action":"edit_video","parameters":{"instruction":"use cine instead"}}
"order me a pizza" => {"unsupported":true}
"do the thing" => {"unsupported":true}
"build me a landing page" => {"skill":"site-launcher","action":"preview_site","parameters":{"idea":"build me a landing page"}}
"make a website for my dog walking business" => {"skill":"site-launcher","action":"preview_site","parameters":{"idea":"make a website for my dog walking business"}}
(after a site preview) "make it dark and more playful" => {"skill":"site-launcher","action":"edit_site","parameters":{"instruction":"make it dark and more playful"}}
"make a landscape launch video for our app" => {"skill":"launch-video","action":"create_video","parameters":{"request":"make a landscape launch video for our app"}}
(after a launch video) "make it landscape" => {"skill":"launch-video","action":"edit_video","parameters":{"instruction":"make it landscape"}}`;
}

/** Lowercase slug: spaces, underscores, and hyphens all count as one hyphen. */
function slug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Lowercase action name: spaces and hyphens count as underscores. */
function normalizeActionName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

/** Compares parameter keys ignoring case and separators (PrimaryKey == primary_key). */
function parameterKey(value: string): string {
  return value.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

/** Maps model-written parameter keys to the action's declared names; keeps unknown keys. */
function canonicalParameters(
  raw: Record<string, unknown>,
  declared: readonly string[]
): Record<string, unknown> {
  if (declared.length === 0) return raw;
  const byKey = new Map(declared.map((name) => [parameterKey(name), name]));
  const canonical: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    canonical[byKey.get(parameterKey(key)) ?? key] = value;
  }
  return canonical;
}

/**
 * Validates that a parsed JSON object is a recognisable IntentResponse.
 * Rejects anything that doesn't match known skills/actions.
 */
export function validateIntent(
  parsed: unknown,
  skills: SkillRouterMeta[]
): IntentResponse {
  if (typeof parsed !== "object" || parsed === null) {
    return { unsupported: true, message: "Model returned non-object response." };
  }

  const obj = parsed as Record<string, unknown>;

  // Unsupported. A model that asks a question anyway gets the same answer: the
  // chat suggests what Fez can do, so nobody ends up in a loop of questions.
  if (obj.unsupported === true || obj.needs_clarification === true) {
    return {
      unsupported: true,
      message: typeof obj.message === "string" ? obj.message : undefined
    };
  }

  // Intent result — validate skill and action exist
  const skillId = typeof obj.skill === "string" ? obj.skill : null;
  const action = typeof obj.action === "string" ? obj.action : null;

  if (!skillId || !action) {
    return { unsupported: true, message: "Model response was missing skill or action." };
  }

  // Normalize: model may return display names, different casing, or underscores.
  const wantedSkill = slug(skillId);
  const matchedSkill = skills.find(
    (s) =>
      s.id === skillId ||
      slug(s.id) === wantedSkill ||
      slug(s.name) === wantedSkill
  );

  if (!matchedSkill) {
    return { unsupported: true, message: `Skill "${skillId}" is not available.` };
  }

  const wantedAction = normalizeActionName(action);
  const matchedAction = matchedSkill.actions.find(
    (a) => normalizeActionName(a.name) === wantedAction
  );

  if (!matchedAction) {
    return {
      unsupported: true,
      message: `Action "${action}" is not available on ${matchedSkill.name}.`
    };
  }

  const rawParameters =
    typeof obj.parameters === "object" && obj.parameters !== null && !Array.isArray(obj.parameters)
      ? (obj.parameters as Record<string, unknown>)
      : {};
  const parameters = canonicalParameters(rawParameters, matchedAction.parameters ?? []);

  return {
    skill: matchedSkill.id,
    action: matchedAction.name,
    parameters
  };
}

/**
 * Resolves a natural language request into a typed IntentResponse.
 *
 * @param userRequest   - The raw text the user typed
 * @param workspaceName - Active workspace name (context only, not sent as state)
 * @param availableSkills - Skill metadata from getSkillRouterMetadata()
 */
export async function resolveIntent(
  userRequest: string,
  workspaceName: string,
  availableSkills: SkillRouterMeta[],
  recentContext: readonly string[] = [],
  options: { apiKey?: string } = {}
): Promise<IntentResponse> {
  if (!userRequest.trim()) {
    return { unsupported: true, message: "Empty request." };
  }

  if (availableSkills.length === 0) {
    return { unsupported: true, message: "No skills are available." };
  }

  const groq = getGroqClient(options.apiKey);

  // This is deliberately bounded: it supports an immediate
  // follow-up without becoming an unbounded, costly chat transcript.
  const context = recentContext
    .filter((entry) => typeof entry === "string" && entry.trim())
    .slice(-4)
    .map((entry) => entry.trim().slice(0, 500));

  // Keep a single user turn. GPT-OSS on Groq can occasionally produce an
  // empty generation in JSON mode when given adjacent user messages, which
  // Groq correctly rejects before returning a completion.
  const routedRequest =
    context.length > 0
      ? `Recent conversation context (reference only; use it only to resolve a direct follow-up):\n${context.join(
          "\n"
        )}\n\nCurrent user request: ${userRequest.trim()}`
      : userRequest.trim();

  const complete = (content: string) =>
    groq.chat.completions.create({
      model: MODEL,
      messages: [
        { role: "system", content: buildSystemPrompt(availableSkills) },
        { role: "user", content }
      ],
      response_format: { type: "json_object" },
      // Routing is classification, not a reasoning task. GPT-OSS defaults to
      // medium effort; low avoids spending this small completion budget before
      // it emits the required JSON object.
      reasoning_effort: "low",
      temperature: 0, // deterministic — no creativity needed
      max_tokens: 400 // room for a long request repeated word for word
    });

  let completion;
  try {
    completion = await complete(routedRequest);
  } catch (error) {
    // Never convert a transient JSON-mode rejection into a 500 for the chat.
    // Retry the known-good one-turn form once; this keeps ordinary requests
    // working even if a provider rejects a particular contextual prompt.
    if (context.length > 0) {
      try {
        completion = await complete(userRequest.trim());
      } catch {
        return {
          unsupported: true,
          message: "I couldn't interpret that follow-up. Please try it once more."
        };
      }
    } else {
      throw error;
    }
  }

  const raw = completion.choices[0]?.message?.content ?? "{}";

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { unsupported: true, message: "Model returned invalid JSON." };
  }

  return validateIntent(parsed, availableSkills);
}
