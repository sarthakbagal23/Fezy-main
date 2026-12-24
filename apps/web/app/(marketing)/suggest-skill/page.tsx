import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SuggestSkillForm } from "./SuggestSkillForm";

export const metadata: Metadata = {
  title: "Suggest a Skill — Fezy",
  description:
    "Have an idea for Fezy, your AI marketing buddy? Tell us what marketing you want handled over text — emails, ads, launch posts, product shots. If the idea fits, it gets built.",
  alternates: { canonical: "/suggest-skill" },
};

export default function SuggestSkillPage(): JSX.Element {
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
        <div className="suggest-hero-image">
          <Image
            src="/Fezy-skill.png"
            alt="Fezy skills"
            fill
            priority
            style={{ objectFit: "cover", objectPosition: "center" }}
          />
        </div>
      </div>

      {/* Page content */}
      <div className="lp-prose-page">
        <div className="lp-prose-page__inner suggest-page">
          <div className="suggest-page__header">
            <p className="lp-label">Community</p>
            <h1 className="lp-prose-page__title">Suggest a skill</h1>
            <p className="suggest-page__sub">
              Want Fezy to do something it can't do yet? Describe the skill, what it's
              called, and what it does. If the idea fits, it'll get built.{" "}
              <Link className="suggest-page__skills-link" href="/#skills">
                View current skills
              </Link>
            </p>
          </div>

          <SuggestSkillForm />
        </div>
      </div>
    </div>
  );
}
