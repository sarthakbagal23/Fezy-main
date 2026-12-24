import { AlertTriangle, CalendarDays, Check, GalleryHorizontal, GitCommitHorizontal, Lock, ShieldCheck, X } from "lucide-react";

export type SkillGraphicVariant = "guardian" | "patcher" | "launcher" | "calendar" | "carousel";

const TABLES = [
  { name: "public.users", exposed: true },
  { name: "public.orders", exposed: false },
  { name: "public.profiles", exposed: false },
  { name: "public.sessions", exposed: false },
] as const;

const COMMITS = [
  { sha: "a1c4f2", message: "fix: null guard on session" },
  { sha: "9e21b8", message: "chore: bump deps" },
  { sha: "4d0a71", message: "feat: rate limit webhooks" },
] as const;

/** Row Level Security audit — one table left open, the rest locked down. */
function GuardianFigure(): JSX.Element {
  return (
    <div className="lp-fig lp-fig--guardian">
      <div className="lp-fig__bar">
        <span className="lp-fig__bar-title">Tables</span>
        <span className="lp-fig__flag">
          <AlertTriangle size={9} strokeWidth={2.5} />
          1 exposed
        </span>
      </div>

      <ul className="lp-fig__rows">
        {TABLES.map((table) => (
          <li className="lp-fig__row" data-alert={table.exposed} key={table.name}>
            <span className="lp-fig__row-name">{table.name}</span>
            {table.exposed ? (
              <span className="lp-fig__tag lp-fig__tag--bad">
                <span className="lp-fig__pulse" />
                RLS off
              </span>
            ) : (
              <span className="lp-fig__tag lp-fig__tag--good">
                <Lock size={8} strokeWidth={2.75} />
                Secured
              </span>
            )}
          </li>
        ))}
      </ul>

      <div className="lp-fig__foot">
        <ShieldCheck size={10} strokeWidth={2.25} />
        Enable RLS on public.users
      </div>
    </div>
  );
}

/** A failed deploy, the commits behind it, and the recovery. */
function PatcherFigure(): JSX.Element {
  return (
    <div className="lp-fig lp-fig--patcher">
      <div className="lp-fig__bar">
        <span className="lp-fig__bar-title">Fezy-web</span>
        <span className="lp-fig__branch">main</span>
      </div>

      <div className="lp-fig__status">
        <span className="lp-fig__status-icon lp-fig__status-icon--bad">
          <X size={8} strokeWidth={3.25} />
        </span>
        Deploy failed
        <span className="lp-fig__status-note">build error</span>
      </div>

      <ul className="lp-fig__rows">
        {COMMITS.map((commit) => (
          <li className="lp-fig__row" key={commit.sha}>
            <GitCommitHorizontal size={11} strokeWidth={2} />
            <span className="lp-fig__sha">{commit.sha}</span>
            <span className="lp-fig__row-name">{commit.message}</span>
          </li>
        ))}
      </ul>

      <div className="lp-fig__foot lp-fig__foot--good">
        <Check size={10} strokeWidth={3} />
        Redeployed · 42s
      </div>
    </div>
  );
}

/** The generated page, previewed in browser chrome before it goes live. */
function LauncherFigure(): JSX.Element {
  return (
    <div className="lp-fig lp-fig--launcher">
      <div className="lp-fig__chrome">
        <span className="lp-fig__chrome-dots">
          <i /><i /><i />
        </span>
        <span className="lp-fig__chrome-url">nova-ai.vercel.app</span>
        <span className="lp-fig__live">
          <span className="lp-fig__pulse lp-fig__pulse--good" />
          Live
        </span>
      </div>

      <div className="lp-fig__page">
        <div className="lp-fig__page-nav">
          <span className="lp-fig__page-logo" />
          <span className="lp-fig__page-links">
            <i /><i /><i />
          </span>
          <span className="lp-fig__page-cta" />
        </div>

        <div className="lp-fig__page-hero">
          <span className="lp-fig__page-h1" />
          <span className="lp-fig__page-h1 lp-fig__page-h1--short" />
          <span className="lp-fig__page-sub" />
          <span className="lp-fig__page-btn">Get started</span>
        </div>

        <div className="lp-fig__page-cards">
          <span /><span /><span />
        </div>
      </div>
    </div>
  );
}

const EVENTS = [
  { time: "9:00 AM",  title: "Team standup",        color: "#6366f1" },
  { time: "11:30 AM", title: "Design review",        color: "#0ea5e9" },
  { time: "2:00 PM",  title: "1:1 with Alex",        color: "#10b981" },
  { time: "4:30 PM",  title: "Sprint planning",      color: "#f59e0b" },
] as const;

/** Google Calendar agenda — today's events at a glance. */
function CalendarFigure(): JSX.Element {
  return (
    <div className="lp-fig lp-fig--calendar">
      <div className="lp-fig__bar">
        <span className="lp-fig__bar-title" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <CalendarDays size={9} strokeWidth={2.5} />
          Today
        </span>
        <span className="lp-fig__branch">4 events</span>
      </div>

      <ul className="lp-fig__rows lp-fig__rows--calendar">
        {EVENTS.map((event) => (
          <li className="lp-fig__row lp-fig__row--event" key={event.title}>
            <span className="lp-fig__event-dot" style={{ background: event.color }} />
            <span className="lp-fig__event-time">{event.time}</span>
            <span className="lp-fig__row-name">{event.title}</span>
          </li>
        ))}
      </ul>

      <div className="lp-fig__foot">
        <Check size={10} strokeWidth={3} />
        Summarised by Fezy
      </div>
    </div>
  );
}

const SLIDES = [
  { label: "Hook", preview: "Why 90% of devs ship broken RLS" },
  { label: "Problem", preview: "You move fast. Security doesn't." },
  { label: "Solution", preview: "Fezy watches. You ship." },
  { label: "CTA", preview: "Fix it from your phone in one tap." },
] as const;

/** Marketing carousel — slides generated from a URL in one message. */
function CarouselFigure(): JSX.Element {
  return (
    <div className="lp-fig lp-fig--carousel">
      <div className="lp-fig__bar">
        <span className="lp-fig__bar-title" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <GalleryHorizontal size={9} strokeWidth={2.5} />
          Carousel
        </span>
        <span className="lp-fig__branch">4 slides</span>
      </div>

      <ul className="lp-fig__rows lp-fig__rows--carousel">
        {SLIDES.map((slide, i) => (
          <li className="lp-fig__row lp-fig__row--slide" key={slide.label}>
            <span className="lp-fig__slide-num">{i + 1}</span>
            <div className="lp-fig__slide-body">
              <span className="lp-fig__slide-label">{slide.label}</span>
              <span className="lp-fig__slide-preview">{slide.preview}</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="lp-fig__foot lp-fig__foot--good">
        <Check size={10} strokeWidth={3} />
        Ready to export
      </div>
    </div>
  );
}

export function SkillGraphic({ variant }: { variant: SkillGraphicVariant }): JSX.Element {
  if (variant === "guardian") return <GuardianFigure />;
  if (variant === "patcher") return <PatcherFigure />;
  if (variant === "calendar") return <CalendarFigure />;
  if (variant === "carousel") return <CarouselFigure />;
  return <LauncherFigure />;
}
