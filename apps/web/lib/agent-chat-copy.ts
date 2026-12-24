import type { IntentResult } from "@muse/shared";

/**
 * These are deliberately local, rather than model-generated. They keep Fez's
 * first reply quick and varied without spending a completion on conversational
 * filler. They are only shown after the action router confirms Fez can carry
 * out the request.
 */
export const PRESET_ACKNOWLEDGEMENTS = [
  "Say less.",
  "Alr, lemme see what I can do.",
  "Fire idea, on it.",
  "Bet, I gotchu.",
  "Ooh, let me see what I can do.",
  "This is gonna be fire trust me.",
  "Sure, gimme a sec.",
  "Yoo lemme cook.",
  "Sounds great, working on it rn.",
  "Oh yea, lemme do it rq.",
  "Yessir, already on it."
] as const;

/**
 * Said when someone signs off on a plan or draft Fez just showed them. They're a
 * separate list because "lemme see what I can do" is the wrong answer to "yes".
 */
export const CONFIRMATION_ACKNOWLEDGEMENTS = [
  "Awesome, working on making it now.",
  "Bet, making it now.",
  "Perfect, on it.",
  "Love it. Making it rn.",
  "Let's go, putting it together now.",
  "Great, starting on it now.",
  "Yessir, it's in the works.",
  "Sweet, gimme a sec to make it.",
  "Cool, locking that in and making it.",
  "Say no more, making it now."
] as const;

function pickFrom(list: readonly string[], previous: string | null | undefined, randomValue: number): string {
  const choices = list.filter((message) => message !== previous);
  const normalized = Math.min(Math.max(randomValue, 0), 0.999999);
  return choices[Math.floor(normalized * choices.length)] ?? list[0];
}

/**
 * Chooses a preset acknowledgement without repeating the last one. Supplying
 * a random value makes the behavior easy to test while keeping the UI simple.
 */
export function pickPresetAcknowledgement(previous?: string | null, randomValue = Math.random()): string {
  return pickFrom(PRESET_ACKNOWLEDGEMENTS, previous, randomValue);
}

/** The same, for "yes, make it". */
export function pickConfirmation(previous?: string | null, randomValue = Math.random()): string {
  return pickFrom(CONFIRMATION_ACKNOWLEDGEMENTS, previous, randomValue);
}

const GO_WORDS =
  "ok(?:ay)?|k|yes+|ye+a+h*|ya+h*|yep|yup|yessir|sure(?: thing)?|bet|cool|nice|great|awesome|perfect|amazing|excellent|fire|dope|sick|clean|lit|lgtm|love (?:it|this|that)|like (?:it|this|that)|(?:it |that |this )?(?:sounds?|looks?) (?:so |really |super |pretty )?(?:good|great|right|perfect|amazing|nice|awesome|fire|clean|dope|solid)|(?:(?:it'?s|that'?s|this is|all) )?(?:good|fine|solid|correct|approved?)|good to go|go live|(?:put|take|make) (?:it|this|that) (?:up|online|live)|go(?: ahead| for it)?|proceed|continue|do (?:it|that|this)|(?:make|build|create|launch|ship|deploy|publish|send|run|post|render) (?:it|that|this|the (?:video|reel|site|carousel))(?: live| online)?|launch|ship|deploy|publish|let'?s (?:go|do it|get it|make it)|i'?m (?:good|down|happy)(?: with (?:it|that|this))?|confirm(?:ed)?";
const POLITE_WORDS = "it's|that's|this is|please|pls|plz|now|rn|thanks|thank you|ty|bro|bruh|man|dude|fez|fezy|then|and|so|just|to me|for me|lets go";
const APPROVAL = new RegExp(`^(?:(?:${GO_WORDS}|${POLITE_WORDS})(?:\\s+|$))+$`, "i");
const HAS_GO_WORD = new RegExp(`(?:^|\\s)(?:${GO_WORDS})(?:\\s|$)`, "i");
const DECLINE =
  /^(?:no+|nah+|nope|cancel(?: (?:it|that))?|never\s?mind|nvm|stop|don'?t(?: do (?:it|that))?|not (?:now|yet)|skip (?:it|that)|forget (?:it|that))(?: (?:thanks|thank you|please|bro|man))?$/i;

/** Letters, spaces and straight apostrophes: "Looks good!! 🔥" and "looks good" read the same. */
function plainWords(text: string): string {
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when a message only says "go ahead". "Looks good but make it blue" is a change, not a yes. */
export function isApproval(text: string): boolean {
  const words = plainWords(text);
  return words.length > 0 && words.length <= 60 && APPROVAL.test(words) && HAS_GO_WORD.test(words);
}

const PUBLISH =
  /\b(?:launch|ship|deploy|publish|post|go live|(?:put|take|make) (?:it|this|that) (?:up|online|live))\b/i;

/** True for "launch it" and friends: a go-ahead that names going online. */
export function isPublishRequest(text: string): boolean {
  return PUBLISH.test(plainWords(text)) && isApproval(text);
}

const EXPLICIT_YES =
  /^(?:yes+|yep|yup|yeah|yessir|confirm(?:ed)?|approved?|do it|go ahead|go for it|run it|delete (?:it|them|all|everything)|i'?m sure)(?: (?:yes|please|pls|do it|go ahead|delete (?:it|them)|i'?m sure))*$/i;

/** The only kind of yes that counts for something that can't be undone. */
export function isExplicitYes(text: string): boolean {
  return EXPLICIT_YES.test(plainWords(text));
}

/** True when a message only says "no". */
export function isDecline(text: string): boolean {
  return DECLINE.test(plainWords(text));
}

type IntentCopy = {
  request: string;
  running: string;
  cancelled: string;
};

const INTENT_COPY: Record<string, IntentCopy> = {
  "database-guardian:rls_status": {
    request: "Want me to check your database security?",
    running: "Checking your database security now.",
    cancelled: "No problem — I won’t check it right now."
  },
  "database-guardian:enable_rls": {
    request: "Want me to turn on row-level security?",
    running: "Turning on row-level security now.",
    cancelled: "No problem — I won’t change those security settings."
  },
  "database-guardian:get_schema": {
    request: "Want me to look at that table’s structure?",
    running: "Looking at the table structure now.",
    cancelled: "No problem — I won’t open the table structure."
  },
  "database-guardian:get_rows": {
    request: "Want me to pull those records?",
    running: "Pulling those records now.",
    cancelled: "No problem — I won’t pull those records."
  },
  "database-guardian:count_rows": {
    request: "Want me to count those records?",
    running: "Counting those records now.",
    cancelled: "No problem — I won’t count them right now."
  },
  "database-guardian:find_rows": {
    request: "Want me to search those records?",
    running: "Searching those records now.",
    cancelled: "No problem — I won’t search them right now."
  },
  "database-guardian:insert_row": {
    request: "Want me to add that record?",
    running: "Adding that record now.",
    cancelled: "No problem — I won’t add that record."
  },
  "database-guardian:delete_row": {
    request: "Want me to delete that record?",
    running: "Deleting that record now.",
    cancelled: "No problem — I won’t delete it."
  },
  "database-guardian:delete_all_rows": {
    request: "Want me to clear those records?",
    running: "Clearing those records now.",
    cancelled: "No problem — I won’t clear those records."
  },
  "codebase-patcher:get_commits": {
    request: "Want me to check the latest commits?",
    running: "Checking the latest commits now.",
    cancelled: "No problem — I won’t check the commits right now."
  },
  "codebase-patcher:get_file_tree": {
    request: "Want me to look through the repo files?",
    running: "Looking through the repo files now.",
    cancelled: "No problem — I won’t look through the repo right now."
  },
  "codebase-patcher:get_file_content": {
    request: "Want me to open that file?",
    running: "Opening that file now.",
    cancelled: "No problem — I won’t open that file."
  },
  "codebase-patcher:commit_file": {
    request: "Want me to update the code?",
    running: "Updating the code now.",
    cancelled: "No problem — I won’t change the code."
  },
  "codebase-patcher:get_deploy_status": {
    request: "Want me to check the deployment?",
    running: "Checking the deployment now.",
    cancelled: "No problem — I won’t check the deployment right now."
  },
  "codebase-patcher:trigger_redeploy": {
    request: "Want me to redeploy it?",
    running: "Starting the redeploy now.",
    cancelled: "No problem — I won’t redeploy it."
  },
  "site-launcher:preview_site": {
    request: "Want me to put together a preview?",
    running: "Putting together a preview now.",
    cancelled: "No problem — I won’t make a preview right now."
  },
  "site-launcher:edit_site": {
    request: "Want me to make that change to the site?",
    running: "Updating the site now.",
    cancelled: "No problem — I’ll leave the site as it is."
  },
  "site-launcher:update_site": {
    request: "Want me to put this version of the site online?",
    running: "Updating the live site now.",
    cancelled: "No problem — I’ll leave the live site as it is."
  },
  "site-launcher:create_site": {
    request: "Want me to build the site and put it online?",
    running: "Building and launching the site now.",
    cancelled: "No problem — I won’t launch the site."
  },
  "site-launcher:add_waitlist": {
    request: "Want me to add the waitlist?",
    running: "Adding the waitlist now.",
    cancelled: "No problem — I won’t add the waitlist."
  },
  "site-launcher:get_waitlist_signups": {
    request: "Want me to check the latest signups?",
    running: "Checking the latest signups now.",
    cancelled: "No problem — I won’t check the signups right now."
  },
  "calendar-scout:summarize_week": {
    request: "Want me to check your week?",
    running: "Checking your week now.",
    cancelled: "No problem — I won’t check your week right now."
  },
  "calendar-scout:get_day": {
    request: "Want me to check that day?",
    running: "Checking that day now.",
    cancelled: "No problem — I won’t check that day right now."
  },
  "calendar-scout:find_events": {
    request: "Want me to look for that event?",
    running: "Looking for that event now.",
    cancelled: "No problem — I won’t look for it right now."
  },
  "carousel-maker:draft_brief": {
    request: "Want me to read that page and draft a brief?",
    running: "Reading the page now.",
    cancelled: "No problem — I won’t read it right now."
  },
  "carousel-maker:create_carousel": {
    request: "Want me to write the carousel?",
    running: "Writing the slides now.",
    cancelled: "No problem — I won’t make the carousel right now."
  },
  "carousel-maker:edit_carousel": {
    request: "Want me to make that change to the carousel?",
    running: "Updating the carousel now.",
    cancelled: "No problem — I’ll leave the carousel as it is."
  },
  "launch-video:draft_brief": {
    request: "Want me to read that page and draft the video brief?",
    running: "Reading the page now.",
    cancelled: "No problem — I won’t read it right now."
  },
  "launch-video:create_video": {
    request: "Want me to make the launch video?",
    running: "Making the launch video now.",
    cancelled: "No problem — I won’t make the video right now."
  },
  "launch-video:edit_video": {
    request: "Want me to update the launch video?",
    running: "Updating the launch video now.",
    cancelled: "No problem — I’ll leave the video as it is."
  },
  "viral-reel:draft_brief": {
    request: "Want me to read that page and draft a viral reel brief?",
    running: "Reading the page now.",
    cancelled: "No problem — I won’t read it right now."
  },
  "viral-reel:create_video": {
    request: "Want me to make the viral reel?",
    running: "Making the viral reel now.",
    cancelled: "No problem — I won’t make the viral reel right now."
  },
  "viral-reel:edit_video": {
    request: "Want me to update the viral reel?",
    running: "Updating the viral reel now.",
    cancelled: "No problem — I’ll leave the viral reel as it is."
  }
};

const FALLBACK_INTENT_COPY: IntentCopy = {
  request: "Want me to take care of it?",
  running: "Working on that now.",
  cancelled: "No problem — I won’t make that change."
};

/** Maps typed internal actions to concise, human-readable chat language. */
export function intentCopy(intent: IntentResult): IntentCopy {
  return INTENT_COPY[`${intent.skill}:${intent.action}`] ?? FALLBACK_INTENT_COPY;
}

/** Keeps model/provider details out of ordinary conversational fallbacks. */
export const UNSUPPORTED_REQUEST_COPY =
  "I don’t have a move for that yet. Try asking for a carousel, a launch video, a viral reel, clips from a stream, a site, or something about your database.";
