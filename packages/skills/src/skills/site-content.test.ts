import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE_TEMPLATE_IDS, siteDocument, type SiteContent } from "@muse/shared";
import { contactHref, editSite, findProblems, generateSite, keepHonest, parseContent, resolveTemplate } from "./site-content.js";
import { assertAnonKey, deployFiles, projectFiles, SITE_FILE } from "./site-project.js";
import { siteLauncher } from "./site-launcher.js";

const DRAFT = {
  siteKind: "business",
  template: "studio",
  accent: "orange",
  title: "Peachtree Paws",
  tagline: "Dog walking in east Atlanta",
  eyebrow: "Dog walking in east Atlanta",
  headline: "Your dog's favourite hour of the day",
  headlineAccent: "favourite hour",
  intro: "Daily walks around your neighbourhood, with a photo from every one.",
  rotating: ["Morning walks", "Puppy visits", "Trail days", "Muddy paws"],
  sectionsTitle: "Out the door, rain or shine",
  sections: [
    { title: "Daily walks", body: "Thirty or sixty minutes around your block.", icon: "paw", points: ["Same walker every time", "Photo after each walk"] },
    { title: "Drop-in visits", body: "Food, water and a quick play while you're out.", icon: "home", points: [] },
    { title: "Trail days", body: "A long Saturday in the woods.", icon: "leaf", points: [] }
  ],
  stepsTitle: "How it starts",
  steps: [{ title: "Say hello", body: "We meet you and the dog." }],
  facts: [{ value: "500+", label: "Happy dogs" }],
  faqs: [{ question: "What if it rains?", answer: "We go anyway." }],
  buttonLabel: "Book a walk",
  buttonNote: null,
  contact: null,
  closingHeadline: "Leash by the door?",
  closingBody: "Tell us about your dog.",
  footerNote: "Serving Atlanta",
  reply: "Here's a site for your walks.",
  madeUp: ["the name Peachtree Paws"]
};
const parsed = (extra: object = {}): SiteContent => parseContent({ ...DRAFT, ...extra }) as SiteContent;
const reply = (body: unknown): Response =>
  new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }] }), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe("parseContent", () => {
  it("survives a round trip through the saved file unchanged", () => {
    const content = parsed({ contact: "hi@paws.co" });
    expect(parseContent(JSON.parse(JSON.stringify(content)))).toEqual(content);
  });

  it("reads sites from before the React templates", () => {
    const old = parseContent({
      siteKind: "informational", title: "Photosynthesis", tagline: "How light becomes food", intro: "Plants eat light.",
      sections: [{ title: "Capturing light", body: "Chlorophyll absorbs it." }], cta: { label: "Get started" }, footerNote: "Light"
    }) as SiteContent;
    expect(old.headline).toBe("How light becomes food");
    expect(old.cta).toBeUndefined();
    expect(resolveTemplate(old, "editorial")).toBe("sky");
    expect(resolveTemplate(old, undefined)).toBe("sky");
  });

  it("keeps the accent phrase only when it's really in the headline", () => {
    expect(parsed({ headlineAccent: "FAVOURITE hour." }).headlineAccent).toBe("favourite hour");
    expect(parsed({ headlineAccent: "happy tails" }).headlineAccent).toBe("");
  });

  it("drops repeats, junk choices and overlong text", () => {
    const content = parsed({
      accent: "javascript:alert(1)",
      sections: [DRAFT.sections[0], DRAFT.sections[0], { title: "Long", body: "word ".repeat(200), icon: "nope", points: [] }]
    });
    expect(content.accent).toBe("orange");
    expect(content.sections.map((section) => section.title)).toEqual(["Daily walks", "Long"]);
    expect(content.sections[1].body.length).toBeLessThanOrEqual(220);
    expect(content.sections[1].icon).toBe("star");
    expect(parseContent({ title: "Nothing" })).toBeNull();
  });
});

describe("contactHref", () => {
  it("only makes links, emails and phone numbers clickable", () => {
    expect(contactHref("hi@paws.co")).toBe("mailto:hi@paws.co");
    expect(contactHref("(404) 555-0134")).toBe("tel:4045550134");
    expect(contactHref("paws.co/book")).toBe("https://paws.co/book");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "call me", "", null]) expect(contactHref(bad)).toBeNull();
  });
});

describe("honesty", () => {
  it("drops figures and links the user never gave", () => {
    const made = keepHonest(parsed({ contact: "https://paws.example.com" }), "a dog walking site");
    expect(made.facts).toEqual([]);
    expect(made.cta).toEqual({ label: "Book a walk" });
    const given = keepHonest(parsed({ contact: "404-555-0134" }), "we've walked 500 dogs, call 404-555-0134");
    expect(given.facts).toHaveLength(1);
    expect(given.cta?.href).toBe("tel:4045550134");
  });
});

describe("findProblems", () => {
  it("catches an address or email the user never gave", () => {
    const party = parsed({ intro: "Meet us at 123 Oak Lane on Saturday." });
    expect(findProblems(party, "a party page").join()).toContain("123 Oak Lane");
    expect(findProblems(party, "a party at 123 Oak Lane")).toEqual([]);
    expect(findProblems(parsed({ closingBody: "Write to info@paws.co" }), "dogs").join()).toContain("info@paws.co");
  });
});

describe("generateSite", () => {
  it("never asks, and says what it made up", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply(DRAFT)));
    const site = await generateSite("make me a site", "key");
    expect(site.templateId).toBe("studio");
    expect(site.intro.endsWith("?")).toBe(false);
    expect(site.notes[0]).toBe("I made up the name Peachtree Paws. Tell me the real details and I'll swap them in.");
    expect(site.notes[1]).toContain("Book a walk");
  });

  it("connects the button to a contact the model left off", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply(DRAFT)));
    expect((await generateSite("dog walking, call 404-555-0134.", "key")).content.cta?.href).toBe("tel:4045550134");
    expect((await generateSite("dog walking, email hi@paws.co.", "key")).content.cta?.href).toBe("mailto:hi@paws.co");
  });

  it("rewrites a draft with a placeholder in it", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply({ ...DRAFT, headline: "Welcome to [NAME]" })).mockResolvedValueOnce(reply(DRAFT));
    vi.stubGlobal("fetch", fetchMock);
    const site = await generateSite("dog walking", "key");
    expect(site.content.headline).toBe(DRAFT.headline);
    expect(findProblems(site.content)).toEqual([]);
  });

  it("uses a complete answer the API turned down over one icon", async () => {
    const answer = { ...DRAFT, sections: DRAFT.sections.map((section) => ({ ...section, icon: "molecule" })) };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { code: "json_validate_failed", failed_generation: JSON.stringify(answer) } }), { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);
    const site = await generateSite("dog walking", "key");
    expect(site.content.sections[0].icon).toBe("star");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the waitlist through an edit without showing it to the model", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => reply({ ...DRAFT, template: "launch" }));
    vi.stubGlobal("fetch", fetchMock);
    const waitlist = { restUrl: "https://x.supabase.co", anonKey: "sb_publishable_abc", table: "waitlist", heading: "Join", blurb: "", buttonLabel: "Join" };
    const site = await editSite({ ...parsed(), waitlist }, "studio", "make it dark", "key");
    expect(site.templateId).toBe("launch");
    expect(site.content.waitlist).toEqual(waitlist);
    expect(String(fetchMock.mock.calls[0][1].body)).not.toContain("sb_publishable_abc");
  });
});

describe("the published site", () => {
  it.each(SITE_TEMPLATE_IDS)("draws every word in the %s template", (templateId) => {
    const content = parsed();
    const html = deployFiles(content, templateId)[0].content;
    expect(html).toContain('<div id="root"><div class=');
    const page = html.slice(html.indexOf('id="root"')).replace(/&#x27;/g, "'").replace(/<!-- -->/g, "");
    for (const line of [content.intro, content.closing?.headline, content.footerNote, ...content.sections.flatMap((s) => [s.title, s.body]), content.faqs[0].answer]) {
      expect(page).toContain(line);
    }
  });

  it("can't be broken out of by the words on it", () => {
    const attack = `</script><img src=x onerror=alert(1)>`;
    const content = parsed({ title: attack.slice(0, 30), intro: attack });
    for (const html of [deployFiles(content, "sky")[0].content, siteDocument({ content, templateId: "sky", assets: { js: "/a", css: "/b" }, preview: true })]) {
      expect(html).not.toContain("<img src=x");
      expect(html.match(/<\/script>/g)?.length).toBe(html.match(/<script/g)?.length);
    }
  });

  it("is a complete project with only the chosen design in it", () => {
    const files = new Map(projectFiles({ idea: "dog walking", content: parsed(), templateId: "parade" }).map((file) => [file.path, file.content]));
    for (const path of ["package.json", "index.html", "vite.config.ts", "src/main.tsx", "src/ui.tsx", "src/types.ts", SITE_FILE]) {
      expect(files.get(path), path).toBeTruthy();
    }
    expect([...files.keys()].filter((path) => path.startsWith("src/templates/"))).toEqual(["src/templates/parade.tsx", "src/templates/parade.css"]);
    expect(parseContent(JSON.parse(files.get(SITE_FILE) as string).content)).toEqual(parsed());
  });

  it("refuses to publish a private key", () => {
    const jwt = (role: string) => `h.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.s`;
    expect(() => assertAnonKey(jwt("anon"))).not.toThrow();
    expect(() => assertAnonKey(jwt("service_role"))).toThrow(/service_role/);
    expect(() => assertAnonKey("sb_secret_x")).toThrow();
    const waitlist = { restUrl: "https://x.supabase.co", anonKey: jwt("service_role"), table: "waitlist", heading: "Join", blurb: "", buttonLabel: "Join" };
    expect(() => deployFiles({ ...parsed(), waitlist }, "studio")).toThrow();
    expect(() => projectFiles({ idea: "x", content: { ...parsed(), waitlist }, templateId: "studio" })).toThrow();
  });
});

describe("siteLauncher", () => {
  const site = { idea: "dog walking", content: parsed(), templateId: "studio" as const };

  /** Enough of GitHub and Vercel to publish against. */
  function fakeServices(saved?: object) {
    const calls: { method: string; url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input instanceof Request ? input.url : input);
      const method = init.method ?? "GET";
      const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      calls.push({ method, url, body });
      const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
      if (url.includes("api.vercel.com")) return json({ id: "dpl", url: "paws.vercel.app", projectId: "prj" });
      if (url.endsWith("/user/repos")) return json({ name: body.name, owner: { login: "me" } }, 201);
      if (url.includes("/contents/")) {
        return saved && decodeURIComponent(url).includes(SITE_FILE)
          ? json({ type: "file", content: Buffer.from(JSON.stringify(saved)).toString("base64") })
          : json({ message: "Not Found" }, 404);
      }
      if (url.includes("/git/ref")) return json({ object: { sha: "a" } });
      if (url.includes("/git/commits/")) return json({ tree: { sha: "t" } });
      if (url.includes("/git/")) return json({ sha: "b" }, 201);
      return json({ default_branch: "main" });
    }));
    return calls;
  }

  it("publishes exactly the site that was approved, in one commit", async () => {
    const calls = fakeServices();
    const result = await siteLauncher.execute("create_site", site, { accessToken: "gh", vercelToken: "v", groqApiKey: "k" });
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ kind: "site-live", repo: "me/peachtree-paws", siteUrl: "https://paws.vercel.app", vercelProjectId: "prj", deployed: true });
    expect((result.data as { site: unknown }).site).toEqual({ ...site, repo: "me/peachtree-paws" });
    expect(calls.filter((call) => call.method === "POST" && call.url.includes("/git/commits"))).toHaveLength(1);
    expect(calls.some((call) => call.url.includes("groq"))).toBe(false);
    const deployed = calls.find((call) => call.url.includes("vercel"))?.body.files as { file: string }[];
    expect(deployed.map((file) => file.file)).toEqual(["index.html", "assets/site.js", "assets/site.css"]);
  });

  it("updates a live site without losing its waitlist or leaving the old design behind", async () => {
    const waitlist = { restUrl: "https://x.supabase.co", anonKey: "sb_publishable_abc", table: "waitlist", heading: "Join", blurb: "", buttonLabel: "Join" };
    const calls = fakeServices({ ...site, content: { ...site.content, waitlist } });
    const result = await siteLauncher.execute("update_site", { ...site, templateId: "launch", repo: "me/paws" }, { accessToken: "gh", vercelToken: "v" });
    expect(result.data).toMatchObject({ kind: "site-live", templateId: "launch", repo: "me/paws" });
    expect((result.data as { site: { content: SiteContent } }).site.content.waitlist).toEqual(waitlist);
    const tree = calls.find((call) => call.url.endsWith("/git/trees"))?.body.tree as { path: string; sha?: null }[];
    expect(tree.filter((entry) => entry.sha === null).map((entry) => entry.path)).toEqual(["src/templates/studio.tsx", "src/templates/studio.css"]);
  });

  it("won't overwrite a repository it didn't make", async () => {
    const calls = fakeServices();
    const result = await siteLauncher.execute("update_site", { ...site, repo: "me/other" }, { accessToken: "gh", vercelToken: "v" });
    expect(result.success).toBe(false);
    expect(calls.some((call) => call.method !== "GET")).toBe(false);
  });
});
