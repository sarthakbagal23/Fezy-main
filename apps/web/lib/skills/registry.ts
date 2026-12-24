import {
  BookOpen,
  CalendarDays,
  Database,
  Film,
  Flame,
  GalleryHorizontal,
  GitBranch,
  Lightbulb,
  Radar,
  Rocket,
  Scissors,
  Sparkles
} from "lucide-react";
import { RENAMED_SKILLS, type SkillRouterMeta } from "@muse/shared";
import type { SkillDefinition } from "./types";

const databaseGuardian: SkillDefinition = {
  id: "database-guardian",
  name: "Database Watcher",
  description: "Review schema, policies, and database safety checks from your phone.",
  icon: Database,
  permissions: ["supabase"],
  actions: [
    "rls_status",
    "enable_rls",
    "get_schema",
    "get_rows",
    "count_rows",
    "find_rows",
    "delete_row",
    "delete_all_rows",
    "insert_row"
  ],
  status: "available",
  category: "database",
  actionMeta: [
    {
      name: "rls_status",
      description: "Check row-level security status on all tables",
      parameters: [],
      examples: ["Check RLS status", "Is RLS enabled?", "Show RLS for all tables"]
    },
    {
      name: "enable_rls",
      description: "Enable row-level security on a specific table",
      parameters: ["table"],
      examples: ["Enable RLS on users", "Turn on RLS for the orders table", "Enable row-level security on profiles"]
    },
    {
      name: "get_schema",
      description:
        "Describe a table's STRUCTURE only — its column names and data types. Use this ONLY when the user asks about columns, fields, or structure, never when they want the actual data.",
      parameters: ["table"],
      examples: [
        "What columns does users have?",
        "Show the schema for orders",
        "Describe the structure of the applications table"
      ]
    },
    {
      name: "get_rows",
      description:
        "Browse the DATA in a table — list its rows/records. Use when the user wants to see, list, read, or get the contents of a table. Do NOT use this to search for a particular value or check whether something exists — that is find_rows.",
      parameters: ["table", "limit"],
      examples: [
        "Show me all applications",
        "Get all the rows from users",
        "List the entries in orders",
        "Show the contents of the waitlist table",
        "View the first 10 rows of profiles"
      ]
    },
    {
      name: "count_rows",
      description:
        "Count the rows in a table and report the number. Use for EVERY \"how many X\" / \"number of X\" / \"count of X\" question about stored data (waitlists, applications, users, signups, orders). `table` is the noun the user used, passed through as they said it — near-miss and singular/plural names are resolved against the project's real tables. Never ask which site, project, or repository the question is about: there is one connected database.",
      parameters: ["table"],
      examples: [
        "How many waitlists do I have?",
        "How many applications are submitted?",
        "How many rows are in users?",
        "Count the entries in the signups table",
        "What's the number of orders?"
      ]
    },
    {
      name: "find_rows",
      description:
        "Search a table for a specific value and report whether it exists. Use whenever the user asks if/whether something is in a table, or says find, search, look up, check for, or \"does X exist\". Set column only if the user names one — otherwise leave it out and every text column is searched.",
      parameters: ["table", "value", "column", "exact"],
      examples: [
        "Find if this email exists in the waitlist table: name@example.com",
        "Is name@example.com in the waitlist?",
        "Search the applications table for Souren",
        "Look up order 1234 in orders",
        "Check if the users table has anyone named Alice"
      ]
    },
    {
      name: "delete_row",
      description:
        "Delete ONE specific row, identified by a column and its value. Requires primaryKey (the column name, usually \"id\") and primaryKeyValue. Use only when the user identifies a single record.",
      parameters: ["table", "primaryKey", "primaryKeyValue"],
      destructive: true,
      examples: [
        "Delete the row in users where id is 123",
        "Remove the record from orders with id 456",
        "Delete the user whose email is test@example.com"
      ]
    },
    {
      name: "delete_all_rows",
      description:
        "Delete EVERY row in a table, or every row matching one column value. Use whenever the user says all/every/everything (e.g. \"delete all applications\", \"clear the table\", \"remove everything from X\"). Set column and value only if they specified a filter.",
      parameters: ["table", "column", "value"],
      destructive: true,
      examples: [
        "Delete all entries from the applications table",
        "Clear the waitlist table",
        "Remove everything from applications",
        "Delete all orders where status is cancelled"
      ]
    },
    {
      name: "insert_row",
      description:
        "Insert a new row into a table. The `row` parameter is an object of column names to values.",
      parameters: ["table", "row"],
      examples: [
        "Insert a row into users with name Alice",
        "Add a record to products with title Widget and price 10"
      ]
    }
  ],
  examples: [
    "Enable RLS on users",
    "Delete the test user",
    "Show me the users table",
    "Check RLS status",
    "Get schema"
  ]
};

const codebasePatcher: SkillDefinition = {
  id: "codebase-patcher",
  name: "Codebase Patcher",
  description: "Edit repositories, commit changes, and trigger deployments remotely.",
  icon: GitBranch,
  permissions: ["github", "vercel"],
  actions: [
    "get_commits",
    "get_file_tree",
    "get_file_content",
    "commit_file",
    "get_deploy_status",
    "trigger_redeploy"
  ],
  status: "available",
  category: "development",
  visualView: { href: "/dashboard/codebase", label: "View repo visually" },
  actionMeta: [
    {
      name: "get_commits",
      description:
        "View recent git commits. The repository defaults to the connected one; only set `repo` (as \"owner/repo\") if the user names a different repository.",
      parameters: ["repo"],
      examples: ["Show recent commits", "What was last committed?", "Show git history"]
    },
    {
      name: "get_file_tree",
      description:
        "Browse the repository's files and folders. Set `recursive` to true when the user wants every file, not just the top level.",
      parameters: ["repo", "recursive"],
      examples: ["Show the file tree", "List all files in the repo", "Browse the repository"]
    },
    {
      name: "get_file_content",
      description: "Read the contents of a specific file in the repository.",
      parameters: ["path", "repo"],
      examples: ["Read app/page.tsx", "Show me the content of README.md", "Open src/index.ts"]
    },
    {
      name: "commit_file",
      description:
        "Write a file and commit it. `content` must be the FULL new contents of the file. Creates the file if it doesn't exist.",
      parameters: ["path", "content", "message", "repo"],
      examples: [
        "Update README.md to say Hello and commit it",
        "Create a file notes.txt containing 'hello world'",
        "Commit changes to src/config.ts"
      ]
    },
    {
      name: "get_deploy_status",
      description: "Check the current deployment status on Vercel",
      parameters: [],
      examples: ["Check deployment status", "Is production deployed?", "Show deploy status"]
    },
    {
      name: "trigger_redeploy",
      description: "Trigger a new deployment on Vercel",
      parameters: ["environment"],
      examples: ["Redeploy production", "Deploy to production", "Trigger a redeploy", "Push latest changes"]
    }
  ],
  examples: [
    "Redeploy production",
    "Show recent commits",
    "Edit app/page.tsx and change the hero title",
    "Check deployment status",
    "Push my latest changes"
  ]
};

const siteLauncher: SkillDefinition = {
  id: "site-launcher",
  name: "Site Launcher",
  description:
    "Turn any idea into a real React site: four animated templates, your own GitHub repo, live on Vercel, with an optional waitlist.",
  icon: Rocket,
  permissions: ["github", "vercel"],
  actions: ["preview_site", "edit_site", "create_site", "add_waitlist", "get_waitlist_signups"],
  status: "beta",
  category: "productivity",
  actionMeta: [
    {
      name: "preview_site",
      description:
        "Design a site for any subject and show it in the chat, in every template, WITHOUT publishing anything. The subject can be a business, a product, a person, a topic, an event, or just something fun. Use this for every new site, whatever verb the user picks (make, build, create, design, launch). Set templateId only if the user names a style: studio, launch, parade, or sky.",
      parameters: ["idea", "templateId"],
      examples: [
        "Build me a landing page for a dog walking service in Atlanta",
        "Make a site about 6-7",
        "Draft a site explaining how photosynthesis works",
        "Create a personal portfolio site for a computer science student"
      ]
    },
    {
      name: "edit_site",
      description:
        "Change the site Fezy just previewed or launched in this chat: its words, sections, colours or template. `instruction` is the user's words verbatim; the current site is attached automatically. Shows an updated preview; nothing goes online until the user says so.",
      parameters: ["instruction"],
      examples: ["Make it dark", "Rewrite the headline", "Add a section about pricing", "Use the sky template", "Make the button say Book a table"]
    },
    {
      name: "create_site",
      description:
        "Create a GitHub repository and put a site online without previewing it first. This creates real resources: use it only when the user says to publish or deploy straight away, or to skip the preview.",
      parameters: ["idea", "templateId", "repoName", "private"],
      examples: [
        "Deploy a landing page for my bakery straight away, no preview",
        "Skip the preview and publish a site about 6-7"
      ]
    },
    {
      name: "add_waitlist",
      description:
        "Add a working email waitlist to a site Fezy already created. Creates the table in the connected Supabase project with insert-only public access, adds the form, and redeploys.",
      parameters: ["repo", "table"],
      destructive: true,
      examples: [
        "Add a waitlist to my site",
        "Add an email signup form to the site",
        "Put a waitlist on my-landing-page"
      ]
    },
    {
      name: "get_waitlist_signups",
      description:
        "List the most recent waitlist signups — who joined, with a total. Reads the waitlist table in the connected Supabase project; it needs no site or repository, so never ask which one. For a plain count of any table, prefer database-guardian count_rows.",
      parameters: ["table", "limit"],
      examples: [
        "Show me the latest waitlist signups",
        "Who joined the waitlist?",
        "List the waitlist emails"
      ]
    }
  ],
  examples: [
    "Build a landing page for a dog grooming app",
    "Preview a site for an AI recipe planner",
    "Make a site for a habit tracker called Streak"
  ]
};

const calendarScout: SkillDefinition = {
  id: "calendar-scout",
  name: "Calendar Scout",
  description:
    "Read your Google Calendar — summarise the week, check a day, find an event — and spot the entries Fezy can do for you.",
  icon: CalendarDays,
  permissions: ["google-calendar"],
  actions: ["summarize_week", "get_day", "find_events"],
  status: "beta",
  category: "productivity",
  actionMeta: [
    {
      name: "summarize_week",
      description:
        "Summarise the calendar for a whole week, day by day. `week` is \"this\" (default), \"next\", or \"last\" — set it only when the user says so. Use for any \"my week\" / \"this week\" / \"next week\" question.",
      parameters: ["week"],
      examples: ["Summarize my week", "What does next week look like?", "What's on this week?"]
    },
    {
      name: "get_day",
      description:
        "List the events on ONE specific day. `date` is passed through exactly as the user said it — \"today\", \"tomorrow\", \"Friday\", \"next Monday\", \"Sep 12\", \"9/12\" — and resolved downstream in the calendar's time zone. Defaults to today when no day is named.",
      parameters: ["date"],
      examples: [
        "What's on my calendar tomorrow?",
        "Do I have anything on Friday?",
        "What am I doing on September 12?"
      ]
    },
    {
      name: "find_events",
      description:
        "Search upcoming events by a word or phrase — \"when is my dentist appointment\", \"find the investor call\". `query` is the thing they're looking for; `days` (default 30) only if they name a horizon.",
      parameters: ["query", "days"],
      examples: ["When is my dentist appointment?", "Find the investor call", "Do I have a flight coming up?"]
    }
  ],
  examples: [
    "Summarize my week",
    "What's on my calendar tomorrow?",
    "When is my dentist appointment?"
  ]
};

const carouselMaker: SkillDefinition = {
  id: "carousel-maker",
  name: "Carousel Maker",
  description:
    "Turn a request or a link into a ready-to-post Instagram / LinkedIn carousel — punchy copy, templates, PNG slides.",
  icon: GalleryHorizontal,
  permissions: [],
  actions: ["draft_brief", "create_carousel", "edit_carousel"],
  status: "beta",
  category: "content",
  actionMeta: [
    {
      name: "draft_brief",
      description:
        "Read a web page the user linked and show what Fezy understood (what it is, key points, facts, images) for a quick OK BEFORE writing the carousel. Use for any carousel request that includes a link, unless the user says to skip confirming. `url` is the link; `instructions` is the rest of what they said (angle, tone, slide count).",
      parameters: ["url", "instructions"],
      examples: [
        "Make a carousel from https://hackweek.dev",
        "Turn this page into a LinkedIn carousel: https://example.com/launch"
      ]
    },
    {
      name: "create_carousel",
      description:
        "Write a social media carousel (Instagram / LinkedIn style slides). `request` is the user's words verbatim. Add `url` when they gave a link and said to go ahead without confirming, or are answering a brief. Set `slides` (3-10), `template` (bold-dark, clean-light, color-block) or `accentColor` only if the user says so.",
      parameters: ["request", "url", "slides", "template", "accentColor"],
      examples: [
        "Make a carousel about our hackathon on Nov 12",
        "Create a 5-slide LinkedIn carousel on why we switched to Postgres",
        "Make an Instagram carousel from https://example.com, don't ask, just make it"
      ]
    },
    {
      name: "edit_carousel",
      description:
        "Change the carousel Fezy just made in this chat — \"shorten slide 3\", \"make it darker\", \"use red\", \"add a slide about pricing\", \"change the CTA\". `instruction` is the user's words verbatim. The current carousel is attached automatically; never ask which one.",
      parameters: ["instruction"],
      examples: ["Shorten slide 3", "Make it darker", "Add a slide about pricing", "Change the CTA to Book a demo"]
    }
  ],
  examples: [
    "Make a carousel about our hackathon on Nov 12",
    "Turn https://example.com into a LinkedIn carousel",
    "Make it darker"
  ]
};

const launchVideo: SkillDefinition = {
  id: "launch-video",
  name: "Launch Video",
  description:
    "Turn a request or a link into a finished launch video with motion design, music and your words. Vertical for Reels and TikTok, or landscape for YouTube, your site and presentations.",
  icon: Film,
  permissions: [],
  actions: ["draft_brief", "create_video", "edit_video"],
  status: "beta",
  category: "content",
  actionMeta: [
    {
      name: "draft_brief",
      description:
        "Read a linked page and show the planned hook, benefits, stat and style for a quick OK before making the video. Use for a launch-video request with a link unless the user says to skip confirmation.",
      parameters: ["url", "instructions"],
      examples: [
        "Make a video from https://hackweek.dev",
        "Turn this launch page into a landscape video: https://example.com/launch"
      ]
    },
    {
      name: "create_video",
      description:
        "Create a launch video, vertical 9:16 by default or landscape 16:9 when the user asks (reel, pop and cine templates). " +
        "Use this for professional motion design, motion graphics, polished brand, launch, and promo videos. When the user wants something viral, trending, or made to grab attention, use viral-reel instead. " +
        "The lore template uses its main look, the lit 3D blocky town, by default (\"In this town…\"). " +
        "Five alternate looks exist only for when the user asks for one: stickman (film-lit 3D night set with flat stickman characters, \"In this world…\"), " +
        "collage (torn-paper documentary collage, \"Here's the thing…\"), pixel (16-bit pixel quest, \"In this game…\"), chalk (chalkboard doodle, \"Picture this…\"), riso (risograph zine print, \"Word on the street…\"). " +
        "`request` is the user's words verbatim. Add `url` only when a user supplied a link and said to skip confirmation, or when turning an approved brief into a video. Set `brief` only from the previous approved brief.",
      parameters: ["request", "url", "brief"],
      examples: [
        "Make a vertical video for our hackathon on Nov 12",
        "Make a landscape launch video for YouTube",
        "Create a pop promo video for our waitlist",
        "Design a professional motion design launch video for our brand",
        "Make a brand motion graphics promo for our product",
        "Make a reel from https://example.com, don't ask, just make it",
        "Make an 'In this town' lore video for my bakery",
        "Make a pixel art story reel for our game launch"
      ]
    },
    {
      name: "edit_video",
      description:
        "Change the launch video Fezy just made in this chat — for example, \"make it landscape\", " +
        "\"use reel instead\", \"use the pixel theme\", \"switch to lore\", \"make it pink\", \"punch up the hook\", or \"use a different stat\". `instruction` is the user's words verbatim; the current video is attached automatically.",
      parameters: ["instruction"],
      examples: ["Make it landscape", "Make the hook punchier", "Use the reel template", "Use the lore template with the chalk theme", "Make it pink", "Use the other stat"]
    }
  ],
  examples: [
    "Make a launch video for our new app",
    "Turn https://example.com into a landscape launch video",
    "Create a polished vertical promo for Reels",
    "Make the hook punchier"
  ]
};

const viralReel: SkillDefinition = {
  id: "viral-reel",
  name: "Viral AI Animated Reel",
  description:
    "Turn a request or a link into a trendy, made-to-be-watched 9:16 animated story reel — a scroll-stopping hook, punchy captions, and its lit 3D blocky town look, with five alternate looks when you ask.",
  icon: Flame,
  permissions: [],
  actions: ["draft_brief", "create_video", "edit_video"],
  status: "beta",
  category: "content",
  actionMeta: [
    {
      name: "draft_brief",
      description:
        "Read a linked page and show the proposed viral-reel story: hook, what it is, benefits, stat, theme, and available assets for a quick OK before creating the reel. Use when the user wants a viral, trending, or attention-grabbing reel from a link unless they say to skip confirmation.",
      parameters: ["url", "instructions"],
      examples: [
        "Make a viral reel from https://example.com",
        "Turn our launch page into something people would watch: https://example.com/launch"
      ]
    },
    {
      name: "create_video",
      description:
        "Create a ready-to-render 9:16 Viral AI Animated Reel for a request that should grab attention: viral, trending, \"people would watch this\", \"blow up\", \"get views\", scroll-stopping, or story-style reels. " +
        "Always uses the trendy lore story template in its main look, the lit 3D blocky town (theme town, \"In this town…\"). " +
        "It switches to an alternate look only when the user asks for that look: stickman (film-lit 3D night set with flat stickman characters, \"In this world…\"), " +
        "collage (torn-paper documentary collage, \"Here's the thing…\"), pixel (16-bit pixel quest, \"In this game…\"), chalk (chalkboard doodle, \"Picture this…\"), riso (risograph zine print, \"Word on the street…\"). " +
        "Use this instead of launch-video when the user asks for something viral, trendy, or made to get attention. Do not use it for professional motion design, motion graphics, or polished brand/launch promos — those stay on launch-video. " +
        "`request` is the user's words verbatim. Add `url` only when a user supplied a link and said to skip confirmation, or when turning an approved brief into a reel. Set `brief` only from the previous approved brief.",
      parameters: ["request", "url", "brief"],
      examples: [
        "Make something people would actually watch for our bakery",
        "Make a viral animated reel for our launch on Nov 12",
        "Turn https://example.com into a trending TikTok reel, don't ask, just make it",
        "Make a reel that gets attention for my startup",
        "Make a pixel art reel for our game launch"
      ]
    },
    {
      name: "edit_video",
      description:
        "Change the viral reel Fezy just made in this chat — for example, \"use the town theme\", \"use the pixel theme\", \"punch up the hook\", \"make it funnier\", or \"use a different stat\". `instruction` is the user's words verbatim; the current reel is attached automatically.",
      parameters: ["instruction"],
      examples: ["Use the town theme", "Punch up the hook", "Make it funnier", "Use a different stat"]
    }
  ],
  examples: [
    "Make a viral animated reel for my startup",
    "Make something people would watch for our bakery",
    "Turn https://example.com into a trending reel",
    "Make it go viral for our launch"
  ]
};

const streamClipper: SkillDefinition = {
  id: "stream-clipper",
  name: "Clipping",
  description:
    "Drop in a recorded stream, podcast or long video and Fezy finds the best moments and cuts them into captioned 9:16 clips.",
  icon: Scissors,
  permissions: [],
  actions: ["clip_video", "clip_range"],
  status: "beta",
  category: "content",
  actionMeta: [
    {
      name: "clip_video",
      description:
        "Find the best moments in a recorded stream, VOD, podcast or long video and cut them into short captioned vertical clips (TikTok / Shorts / Reels). The user drops the video file into the chat right after, so never ask them for it. Use for any \"clip my stream\", \"make shorts from this video\", \"find the highlights\", \"clip the funny parts\" — also when they paste a YouTube or Twitch link. Set `count` only if they say how many clips, `length` (seconds) only if they say how long, `focus` to what they want clipped, in their words (\"funny moments\", \"the product demo\"), if they say, and `style` to the layout in their words if they name one (\"facecam on top\", \"gameplay underneath\", \"full screen\").",
      parameters: ["count", "length", "focus", "style"],
      examples: [
        "Clip my stream",
        "Make 8 shorts from my podcast",
        "Find the funniest moments in this VOD",
        "Clip the best parts of https://www.twitch.tv/videos/123456789",
        "Make 30 second clips of the product demo",
        "Clip my stream with my facecam on top"
      ]
    },
    {
      name: "clip_range",
      description:
        "Cut ONE clip from exact timestamps the user gives (\"clip 1:23:45 to 1:24:20\"). `start` and `end` are passed through exactly as written; `title` only if they give one. The user drops the video file afterwards.",
      parameters: ["start", "end", "title"],
      examples: ["Clip 1:23:45 to 1:24:20", "Cut from 12:30 to 13:05 and call it He actually did it"]
    }
  ],
  examples: ["Clip my stream", "Find the funniest moments in my VOD", "Clip 1:23:45 to 1:24:20"]
};

const projectPulse: SkillDefinition = {
  id: "project-pulse",
  name: "Project Pulse",
  description: "Track project health, deadlines, and momentum across your workspace.",
  icon: Radar,
  permissions: [],
  actions: [],
  status: "coming-soon",
  category: "productivity"
};

const contentAutopilot: SkillDefinition = {
  id: "content-autopilot",
  name: "Content Autopilot",
  description: "Draft, schedule, and publish content workflows from anywhere.",
  icon: Sparkles,
  permissions: [],
  actions: [],
  status: "coming-soon",
  category: "content"
};

const assignmentSos: SkillDefinition = {
  id: "assignment-sos",
  name: "Assignment SOS",
  description: "Get unstuck on assignments with guided research and writing support.",
  icon: BookOpen,
  permissions: [],
  actions: [],
  status: "coming-soon",
  category: "education"
};

const INSTALLED_SKILLS: SkillDefinition[] = [
  databaseGuardian,
  siteLauncher,
  carouselMaker,
  launchVideo,
  viralReel,
  streamClipper
];

/**
 * Built and still working, but taken out of the product for now to keep it
 * simple: not listed, not routable from chat. Move one back into
 * INSTALLED_SKILLS to bring it back.
 */
const PARKED_SKILLS: SkillDefinition[] = [codebasePatcher, calendarScout];

const COMING_SOON_SKILLS: SkillDefinition[] = [
  projectPulse,
  contentAutopilot,
  assignmentSos
];

const SKILL_REGISTRY: SkillDefinition[] = [...INSTALLED_SKILLS, ...COMING_SOON_SKILLS];

const skillMap = new Map(SKILL_REGISTRY.map((skill) => [skill.id, skill]));

export function getSkillRegistry(): SkillDefinition[] {
  return SKILL_REGISTRY;
}

export function getInstalledSkills(): SkillDefinition[] {
  return INSTALLED_SKILLS;
}

/** Skills taken out of the product for now (see PARKED_SKILLS). */
export function getParkedSkills(): SkillDefinition[] {
  return PARKED_SKILLS;
}

export function getComingSoonSkills(): SkillDefinition[] {
  return COMING_SOON_SKILLS;
}

export function getAllCatalogSkills(): SkillDefinition[] {
  return SKILL_REGISTRY;
}

export function getSkillById(skillId: string): SkillDefinition | undefined {
  return skillMap.get(RENAMED_SKILLS[skillId] ?? skillId);
}

export function getSkillMetadata(skillId: string): SkillDefinition | undefined {
  return getSkillById(skillId);
}

/**
 * Returns router-ready metadata for all installed skills.
 * The Intent Router uses this to build its prompt automatically —
 * adding a new skill here automatically teaches the AI what it can do.
 */
export function getSkillRouterMetadata(): SkillRouterMeta[] {
  return INSTALLED_SKILLS.filter((skill) => skill.actionMeta && skill.actionMeta.length > 0).map(
    (skill) => ({
      id: skill.id,
      name: skill.name,
      description: skill.description,
      actions: skill.actionMeta ?? []
    })
  );
}

export {
  assignmentSos,
  calendarScout,
  carouselMaker,
  codebasePatcher,
  contentAutopilot,
  databaseGuardian,
  projectPulse,
  siteLauncher,
  launchVideo,
  viralReel,
  streamClipper
};
