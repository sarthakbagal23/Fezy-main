/**
 * Spots "how many signups?" so it can be answered straight from the database:
 * no model, no daily allowance. Deliberately strict. Anything it isn't sure of
 * goes to the router as before.
 */
import type { WorkspaceStats, Windowed } from "./site-stats";

const METRIC =
  "(?:(?:new )?(?:sign ?ups?|waitlist (?:sign ?ups?|entries)|waitlists?)|(?:page )?views|page ?views|visitors|visits|(?:link )?clicks)";
const WHEN =
  "(?: (?:so far|today|tonight|yet|lately|recently|now|right now|rn|this week|this month|in total|total|since yesterday|since last week|in the (?:last|past) (?:24 hours|day|week|7 days)))*";
const WHOSE =
  "(?: (?:do i have|have i got|do we have|have we got|did i get|did we get|have i had|are there|on (?:my|the|our) (?:site|page|website|landing page|waitlist)|for (?:my|the|our) (?:site|page|website|landing page)))*";
const SITE = "(?:(?:my|the|our) )?(?:site|page|website|landing page|waitlist|numbers|stats|analytics|traffic|sign ?ups)";

const PATTERNS = [
  `how many ${METRIC}${WHOSE}${WHEN}${WHOSE}`,
  `how many people (?:have )?(?:signed up|joined(?: (?:my|the|our) waitlist)?|visited(?: (?:my|the|our) (?:site|page|website))?|clicked)${WHEN}`,
  `(?:did|has) (?:anyone|anybody|someone) (?:signed up|sign up|joined|join|visited|visit|clicked|click)${WHEN}`,
  `any (?:new )?${METRIC}${WHEN}`,
  `how much traffic (?:do i have|did i get|have i had|am i getting|is my (?:site|page) getting)${WHEN}`,
  `(?:how is|hows|how are) ${SITE}(?: (?:doing|going|looking|performing))?${WHEN}`,
  `(?:(?:show|check|give|get|tell)(?: me)? |what are |whats )?(?:my |our )?(?:stats|numbers|analytics|traffic)${WHEN}`,
  `(?:whats )?(?:my |our )?sign ?up count${WHEN}`
].map((pattern) => new RegExp(`^${pattern}$`));

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/-/g, " ")
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:(?:hey|hi|yo|ok|okay|so|and|fez|fezy|pls|please) )+/, "")
    .replace(/(?: (?:pls|please|fez|fezy|bro|lol))+$/, "");
}

export function isStatsQuestion(text: string): boolean {
  if (text.length > 120) return false;
  const plain = normalize(text);
  return PATTERNS.some((pattern) => pattern.test(plain));
}

/** "up from 9", against the seven days before. */
export function weekChange({ last7d, prev7d }: Windowed): string {
  if (last7d === prev7d) return "same as the week before";
  return `${last7d > prev7d ? "up" : "down"} from ${prev7d.toLocaleString("en-US")}`;
}

function count(value: number, noun: string): string {
  return `${value.toLocaleString("en-US")} ${noun}${value === 1 ? "" : "s"}`;
}

/** The reply in words. Only ever says what was actually counted. */
export function summarizeStats({ signups, views, clicks }: WorkspaceStats): string {
  const parts: string[] = [];
  if (signups) parts.push(`${count(signups.total, "signup")} in total, ${signups.last7d} in the last 7 days (${weekChange(signups)})`);
  if (views) parts.push(`${count(views.last7d, "page view")} in the last 7 days (${weekChange(views)})`);
  if (clicks) parts.push(`${count(clicks.last7d, "link click")}`);
  return parts.length ? `${parts.join(". ")}.` : "I don't have any numbers for you yet.";
}
