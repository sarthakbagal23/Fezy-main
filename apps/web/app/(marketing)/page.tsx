import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AnimatedThemeToggle } from "../../components/ui/AnimatedThemeToggle";
import { PressedFooter } from "./components/PressedFooter";
import { TextingScene } from "./components/TextingScene";
import { FeatureTabs } from "./components/FeatureTabs";
import { HeroAnimated } from "./components/HeroAnimated";
import { CheckinScene, LoopStrip, NumbersScene } from "./components/GrowthScenes";
import "../../app/globals.css";
import "./landing.css";
import "./feature-art.css";
import "./growth.css";

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://usemuse.dev").replace(/\/+$/, "");

const DESCRIPTION =
  "Fezy is the AI marketing buddy you text. Build a page, carousels and reels, launch your site, then text \"how many signups?\" and get your number. A weekly check-in tells you what to try next.";

export const metadata: Metadata = {
  title: "Fezy — Your AI marketing buddy. Just text it.",
  description: DESCRIPTION,
  alternates: { canonical: "/" },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Fezy",
  url: SITE_URL,
  applicationCategory: "BusinessApplication",
  applicationSubCategory: "Marketing",
  operatingSystem: "Web",
  description: DESCRIPTION,
  featureList: [
    "AI landing page and website generation with a built-in waitlist",
    "Instagram and LinkedIn carousel design",
    "Short-form reel and motion video generation",
    "Viral AI Animated Reel: 9:16 animated story reels in a lit 3D blocky town look, with five alternate looks on request",
    "Edit anything by texting back",
    "Text for your numbers: signups, page views and link clicks",
    "Opt-in weekly check-in by email or browser notification",
    "Remembers your product and brand",
  ],
};


export default function LandingPage(): JSX.Element {
  return (
    <div className="lp fz">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      {/* ── Nav ── */}
      <header className="lp-nav">
        <Link className="lp-wordmark" href="/">
          <Image src="/logo.png" alt="Fezy" width={30} height={30} priority />
          <span className="lp-wordmark__name">Fezy</span>
        </Link>
        <nav className="lp-nav__links" aria-label="Marketing navigation">
          <AnimatedThemeToggle className="lp-nav__theme" />
          <Link href="/login">Login</Link>
          <Link className="lp-nav__cta lp-nav__cta--blue" href="/signup">Start texting</Link>
        </nav>
      </header>

      <main>
        {/* ── Hero ── */}
        <section className="lp-hero">
          <HeroAnimated />
        </section>

        {/* ── The loop ── */}
        <section className="fz-loop" aria-labelledby="loop-title">
          <header className="fz-section-head">
            <h2 id="loop-title">Build it. Launch it. See what happens.</h2>
            <p>Fezy doesn&rsquo;t stop at the first draft.</p>
          </header>
          <LoopStrip />
        </section>

        {/* ── What it makes ── */}
        <section className="fz-makes">
          <header className="fz-section-head">
            <h2>What Fezy makes.</h2>
            <p>Everything you need to get noticed, and nothing you don&rsquo;t.</p>
          </header>
          <FeatureTabs />
        </section>

        {/* ── Texting ── */}
        <section className="fz-how" id="how-it-works">
          <header className="fz-section-head">
            <h2>As easy as texting a friend.</h2>
            <p>No prompts to engineer. Say it however you&rsquo;d say it.</p>
          </header>
          <TextingScene />
        </section>

        {/* ── Numbers ── */}
        <section className="fz-numbers" aria-labelledby="numbers-title">
          <header className="fz-section-head">
            <h2 id="numbers-title">Ask for your numbers.</h2>
            <p>Text &ldquo;how many signups?&rdquo; and get your number. Free.</p>
          </header>
          <NumbersScene />
        </section>

        {/* ── Check-ins and memory ── */}
        <section className="fz-checkin" aria-labelledby="checkin-title">
          <header className="fz-section-head">
            <h2 id="checkin-title">Like a freelancer who checks in.</h2>
            <p>It remembers your product, and tells you what moved.</p>
          </header>
          <CheckinScene />
        </section>

        {/* ── CTA ── */}
        <section className="fz-cta">
          <h2>
            Your marketing,
            <br />
            one text away.
          </h2>
          <p>Sign up, say hi, and tell it what you&rsquo;re working on.</p>
          <div className="fz-cta__thread">
            <Link href="/signup" className="fz-imsg__bubble fz-imsg__bubble--sent fz-cta__bubble">
              Start chatting
            </Link>
            <span className="fz-cta__receipt" aria-hidden="true">Delivered</span>
          </div>
        </section>
      </main>

      <PressedFooter />
    </div>
  );
}
