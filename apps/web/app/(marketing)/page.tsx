import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AnimatedThemeToggle } from "../../components/ui/AnimatedThemeToggle";
import { PressedFooter } from "./components/PressedFooter";
import { TextingScene } from "./components/TextingScene";
import { FeatureTabs } from "./components/FeatureTabs";
import { HeroAnimated } from "./components/HeroAnimated";
import "../../app/globals.css";
import "./landing.css";
import "./feature-art.css";

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://usemuse.dev").replace(/\/+$/, "");

const DESCRIPTION =
  "Fezy is the AI marketing buddy you text. It builds your page, designs carousels, cuts reels and makes viral story reels — then edits anything you text back.";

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
