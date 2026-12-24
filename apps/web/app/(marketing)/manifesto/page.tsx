import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Manifesto — Fezy",
  description:
    "Why Fezy exists: marketing shouldn't need an agency, a design tool and a free weekend. Fezy is the marketing buddy you text — it builds the pages, carousels and reels so you can get back to the thing you're selling.",
  alternates: { canonical: "/manifesto" },
};

export default function ManifestoPage(): JSX.Element {
  return (
    <div className="lp">
      {/* Nav */}
      <header className="lp-nav">
        <Link className="lp-wordmark" href="/">
          <Image src="/logo.png" alt="Fezy" width={30} height={30} priority />
          Fezy
        </Link>
        <nav className="lp-nav__links" aria-label="Marketing navigation">
          <Link href="/login">Log in</Link>
          <Link className="lp-nav__cta lp-nav__cta--purple" href="/signup">Get started</Link>
        </nav>
      </header>

      {/* Hero image — centred, mid-size, rounded */}
      <div className="suggest-hero-wrap">
        <div className="suggest-hero-image suggest-hero-image--manifesto">
          <Image
            src="/Fezy-manifesto.png"
            alt="Fezy manifesto"
            fill
            priority
            style={{ objectFit: "cover", objectPosition: "center" }}
          />
        </div>
      </div>

      {/* Content */}
      <div className="lp-prose-page">
        <div className="lp-prose-page__inner">
          <div className="lp-prose-page__header">
            <p className="lp-label">Why Fezy exists</p>
            <h1 className="lp-prose-page__title">Manifesto</h1>
          </div>

          <div className="lp-prose lp-prose--manifesto">
            <p className="lp-prose__lead">
              Everything you ship runs around the clock. Your code, your database, your
              deployments — live at all hours, breaking at any of them. And yet the moment
              you step away from your desk, you lose the ability to act on any of it.
            </p>

            <p>
              That is a strange limitation to accept in 2026.
            </p>

            <p>
              Most solutions to this problem are wrong. Remote desktop is clunky and
              requires a stable connection. SSH is powerful but hostile to anyone not already
              living in a terminal. Cloud-based editors move your work off your machine
              entirely. VPNs are a maintenance burden. None of them feel like the right
              answer because none of them were designed with the problem in mind — they were
              repurposed.
            </p>

            <h2>The real problem</h2>
            <p>
              The real problem is not access. It is control. Developers do not need a
              mirror of their screen on their phone. They need to take specific, deliberate
              actions on their projects from wherever they happen to be.
            </p>
            <p>
              Check if a deployment went through. Enable RLS on a table before going to sleep.
              Push a one-line fix. Delete a test row. These are not complex tasks. They
              should not require sitting down at a computer.
            </p>

            <h2>How Fezy thinks about this</h2>
            <p>
              Fezy is not an AI assistant. It is not a chatbot. It is not trying to replace
              your tools or your judgment.
            </p>
            <p>
              Fezy is a control layer. A lightweight bridge between wherever you are and
              everything you have shipped. It translates intent — a sentence you type on
              your phone — into a specific, scoped action against your own services, and
              returns a result. And when you are not looking, it keeps checking those
              services for the mistakes that cost real money and real sleep.
            </p>
            <p>
              The AI in Fezy is invisible by design. It does not answer questions or generate
              long responses. It listens, identifies what you want to do, and hands off to
              the part of the system that actually does it. If it cannot figure out what you
              mean, it asks one question. If it cannot do what you asked, it says so clearly.
              That is the entire scope of its responsibility.
            </p>

            <h2>On trust and credentials</h2>
            <p>
              Fezy handles serious things. GitHub tokens. Supabase service role keys. Vercel
              deployment credentials. These are not things you should hand to a cloud service
              and hope for the best.
            </p>
            <p>
              So Fezy treats them with care. Your credentials are encrypted at rest with
              AES-256-GCM, and decrypted only in memory — for the instant it takes to run a task
              you started or a health check on your behalf. They are never shown back to your
              browser. Every action goes through the official APIs of the services you
              connected, with the scopes you granted, and only the result comes back. Nothing
              about your code or data is kept afterward.
            </p>
            <p>
              And you hold the kill switch. Disconnect an integration and its stored
              credentials are deleted; revoke Fezy from the provider's side and the path is
              severed there too. That is the architecture — not a promise bolted on after the
              fact.
            </p>

            <h2>On simplicity</h2>
            <p>
              Every feature in Fezy is a skill. Each skill is a focused capability with a
              defined set of actions. Adding a new skill does not make the existing ones more
              complicated. The system grows by addition, not by increasing complexity.
            </p>
            <p>
              This matters because the goal is not to build the most powerful tool. It is to
              build the most useful one. Powerful tools that are hard to use do not get used.
              Fezy should feel like talking to your projects — fast, direct, and honest
              about what it can and cannot do.
            </p>

            <h2>Who Fezy is for</h2>
            <p>
              Fezy is for developers who ship real things. People who have production
              databases, live deployments, and codebases they care about. People who have
              been in a situation where something needed fixing right now and the laptop
              was an hour away.
            </p>
            <p>
              It is built by one person, for people who build things. That shapes every
              decision — what to include, what to leave out, what to keep simple, and what
              to take seriously.
            </p>

            <h2>The point</h2>
            <p>
              Your projects should not go unwatched just because you walked away from your
              desk. Fezy is the bridge.
            </p>

            <p className="lp-prose__sig">
              — Faiz Khan<br />
              <a href="mailto:faiz@usemuse.dev">faiz@usemuse.dev</a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
