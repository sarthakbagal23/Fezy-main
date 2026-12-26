import {
  BookOpen, Calendar, Camera, ChartColumn, Clock, Code, Coffee, Dumbbell, Gift, Globe, Heart, House, Leaf, Lightbulb,
  MapPin, MessageCircle, Music, Palette, PawPrint, Plus, Rocket, Shield, Sparkles, Star, Sun, Ticket, Trophy, Users,
  Utensils, Wrench, Zap, type LucideIcon
} from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { SiteContent, SiteFaq, SiteIcon, WaitlistConfig } from "./types";

const ICONS: Record<SiteIcon, LucideIcon> = {
  sparkles: Sparkles, zap: Zap, heart: Heart, star: Star, shield: Shield, clock: Clock, calendar: Calendar,
  "map-pin": MapPin, users: Users, message: MessageCircle, book: BookOpen, lightbulb: Lightbulb, leaf: Leaf, sun: Sun,
  coffee: Coffee, utensils: Utensils, camera: Camera, palette: Palette, code: Code, chart: ChartColumn, music: Music,
  dumbbell: Dumbbell, home: House, rocket: Rocket, gift: Gift, globe: Globe, wrench: Wrench, paw: PawPrint,
  ticket: Ticket, trophy: Trophy
};

export function Icon({ name, size = 20 }: { name: SiteIcon; size?: number }) {
  const Glyph = ICONS[name] ?? Star;
  return <Glyph aria-hidden size={size} strokeWidth={1.75} />;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** True once the element has been on screen. */
export function useSeen<T extends Element>(threshold = 0.2) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || seen) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [seen, threshold]);
  return [ref, seen] as const;
}

/** Fades content up the first time it's scrolled to. Without JavaScript it's simply there. */
export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>(0.12);
  return (
    <div className={`reveal ${seen ? "is-in" : ""} ${className}`} ref={ref} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/** Counts up to the number inside a value like "48 hours", "$12" or "~2%". Anything else is shown as written. */
export function CountUp({ value }: { value: string }) {
  const [ref, seen] = useSeen<HTMLSpanElement>(0.6);
  const reduced = useReducedMotion();
  const [progress, setProgress] = useState(1);
  const match = /^([^\d]*)(\d[\d,]*(?:\.\d+)?)([^\d]*)$/.exec(value);

  useEffect(() => {
    if (!seen || reduced || !match) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1100);
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Runs once, when the number is first seen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, reduced]);

  if (!match || progress === 1) return <span ref={ref}>{value}</span>;
  const [, before, digits, after] = match;
  const decimals = digits.split(".")[1]?.length ?? 0;
  const target = Number(digits.replace(/,/g, ""));
  const shown = (target * progress).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: digits.includes(",")
  });
  return <span ref={ref}>{`${before}${shown}${after}`}</span>;
}

/** Types, holds and deletes each phrase in turn. */
export function Typed({ words }: { words: string[] }) {
  const reduced = useReducedMotion();
  const [state, setState] = useState({ word: 0, length: words[0]?.length ?? 0, deleting: false });

  useEffect(() => {
    if (reduced || words.length < 2) return;
    const word = words[state.word] ?? "";
    const holding = !state.deleting && state.length >= word.length;
    const timer = setTimeout(
      () =>
        setState((now) => {
          if (holding) return { ...now, deleting: true };
          if (!now.deleting) return { ...now, length: now.length + 1 };
          if (now.length > 0) return { ...now, length: now.length - 1 };
          return { word: (now.word + 1) % words.length, length: 0, deleting: false };
        }),
      holding ? 1700 : state.deleting ? 32 : 62
    );
    return () => clearTimeout(timer);
  }, [reduced, state, words]);

  const word = words[state.word] ?? "";
  return (
    <>
      <span aria-hidden>{word.slice(0, state.length)}</span>
      <span className="sr-only">{words.join(", ")}</span>
    </>
  );
}

/** An endless strip of phrases. */
export function Marquee({ items, separator }: { items: string[]; separator: ReactNode }) {
  // Repeated until one copy is wider than any screen, then doubled so the loop has no seam.
  const copy = Array.from({ length: Math.max(1, Math.ceil(12 / items.length)) }, () => items).flat();
  const strip = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined}>
      {copy.map((item, i) => (
        <li aria-hidden={i >= items.length || undefined} key={i}>
          {item}
          <i aria-hidden>{separator}</i>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="marquee">
      {strip(false)}
      {strip(true)}
    </div>
  );
}

export function Faqs({ items }: { items: SiteFaq[] }) {
  const [open, setOpen] = useState(0);
  const id = useId();
  return (
    <div className="faqs">
      {items.map((item, i) => (
        <div className={`faq ${open === i ? "is-open" : ""}`} key={item.question}>
          <h3>
            <button aria-controls={`${id}-${i}`} aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)} type="button">
              {item.question}
              <Plus aria-hidden className="faq__mark" size={20} />
            </button>
          </h3>
          <div className="faq__body" id={`${id}-${i}`} inert={open !== i}>
            <div>
              <p>{item.answer}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** The headline with its accent phrase wrapped, so each template can dress it differently. */
export function Headline({ content, accent }: { content: SiteContent; accent: (text: string) => ReactNode }) {
  const { headline, headlineAccent } = content;
  const at = headlineAccent ? headline.indexOf(headlineAccent) : -1;
  if (at < 0) return <>{headline}</>;
  return (
    <>
      {headline.slice(0, at)}
      {accent(headlineAccent)}
      {headline.slice(at + headlineAccent.length)}
    </>
  );
}

export type NavLink = { label: string; href: string };

/** Links to the parts this site actually has. */
export function navLinks(content: SiteContent): NavLink[] {
  const about: Record<SiteContent["siteKind"], string> = {
    business: "Services", product: "Features", personal: "About", portfolio: "Work",
    informational: "Explore", fun: "The lore", event: "Details"
  };
  return [
    { label: about[content.siteKind], href: "#more" },
    ...(content.steps.length ? [{ label: content.siteKind === "event" ? "Schedule" : "How it works", href: "#steps" }] : []),
    ...(content.faqs.length ? [{ label: "Questions", href: "#questions" }] : [])
  ];
}

/** Where the main button goes: the signup form, the link the owner gave, or further down the page. */
export function mainAction(content: SiteContent): { label: string; href: string; external: boolean } {
  if (content.waitlist) return { label: content.waitlist.buttonLabel || "Join", href: "#join", external: false };
  const href = content.cta?.href;
  if (content.cta && href) return { label: content.cta.label, href, external: href.startsWith("http") };
  return { label: content.cta?.label ?? "Take a look", href: "#more", external: false };
}

export function ActionLink({ content, className, onClick, children }: { content: SiteContent; className: string; onClick?: () => void; children?: ReactNode }) {
  const action = mainAction(content);
  return (
    <a className={className} href={action.href} onClick={onClick} {...(action.external ? { target: "_blank", rel: "noreferrer" } : {})}>
      {action.label}
      {children}
    </a>
  );
}

/** Phone menu state: closes on Escape and when a link is followed. */
export function useMenu() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return { open, toggle: () => setOpen((now) => !now), close: () => setOpen(false) };
}

/** On a phone, a long name and a long button don't fit side by side. The button moves into the menu. */
export function barAction(content: SiteContent): string {
  return content.title.length + mainAction(content).label.length > 21 ? "bar__go is-long" : "bar__go";
}

export function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} className={`menu-button ${open ? "is-open" : ""}`} onClick={onClick} type="button">
      <span />
      <span />
    </button>
  );
}

/** Saves an email to the owner's Supabase table. The key is the public one, and the table only accepts inserts. */
export function SignupForm({ waitlist }: { waitlist: WaitlistConfig }) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email || state === "sending") return;
    // A preview shows how it feels without adding anyone to the real list.
    if (document.documentElement.dataset.preview) {
      setState("done");
      return;
    }
    setState("sending");
    try {
      const response = await fetch(`${waitlist.restUrl}/rest/v1/${waitlist.table}`, {
        method: "POST",
        headers: {
          apikey: waitlist.anonKey,
          Authorization: `Bearer ${waitlist.anonKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({ email })
      });
      // Lets the page's visit counter note that someone joined (never who).
      if (response.ok) window.dispatchEvent(new Event("fezy:signup"));
      setState(response.ok ? "done" : "failed");
    } catch {
      setState("failed");
    }
  };

  if (state === "done") {
    return (
      <p className="signup__done" role="status">
        You&rsquo;re on the list. Talk soon.
      </p>
    );
  }
  return (
    <form className="signup" onSubmit={(event) => void submit(event)}>
      <label className="sr-only" htmlFor="signup-email">Email address</label>
      <input autoComplete="email" id="signup-email" name="email" placeholder="you@example.com" required type="email" />
      <button disabled={state === "sending"} type="submit">{state === "sending" ? "Joining…" : waitlist.buttonLabel || "Join"}</button>
      {state === "failed" ? <p role="alert">That didn&rsquo;t go through. Try again in a moment.</p> : null}
    </form>
  );
}

/** What the last block says: the signup form once there is one, otherwise the closing words. */
export function closingCopy(content: SiteContent): { headline: string; body: string } {
  if (content.waitlist) return { headline: content.waitlist.heading, body: content.waitlist.blurb };
  return content.closing ?? { headline: content.tagline, body: "" };
}

/** A steady number from a string, so "random" choices match between server and browser. */
export function seedFrom(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function seededRandom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9;
    return ((state ^ (state >>> 13)) >>> 0) / 4294967296;
  };
}
