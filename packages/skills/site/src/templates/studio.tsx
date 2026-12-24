import { ArrowUpRight, Asterisk } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { SiteContent } from "../types";
import {
  ActionLink, barAction, closingCopy, CountUp, Faqs, Headline, Icon, Marquee, MenuButton, navLinks, Reveal, seededRandom, seedFrom,
  SignupForm, useMenu, useReducedMotion
} from "../ui";
import "./studio.css";

const SHAPES = [
  "M0 0H100A100 100 0 0 1 0 100Z",
  "M0 0A100 100 0 0 0 100 100V0Z",
  "M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0Z",
  "M0 0H100V50A50 50 0 0 1 0 50Z",
  "M0 0L100 0L0 100Z",
  "M0 0A50 50 0 0 1 0 100ZM50 0A50 50 0 0 1 50 100Z"
];
const PAINTS = [
  ["var(--accent)", "var(--accent-soft)"],
  ["var(--ink)", "var(--accent-2)"],
  ["var(--paper-2)", "var(--accent)"],
  ["var(--accent-2)", "var(--ink)"],
  ["var(--accent-soft)", "var(--accent-deep)"]
];

/** A wall of tiles that turns by itself and under the pointer. The arrangement comes from the name, so it's always theirs. */
function TileWall({ seed }: { seed: string }) {
  const reduced = useReducedMotion();
  const tiles = useMemo(() => {
    const random = seededRandom(seedFrom(seed));
    return Array.from({ length: 16 }, () => ({
      shape: SHAPES[Math.floor(random() * SHAPES.length)],
      paint: PAINTS[Math.floor(random() * PAINTS.length)],
      turn: Math.floor(random() * 4)
    }));
  }, [seed]);
  const [turns, setTurns] = useState(() => tiles.map((tile) => tile.turn));
  const spin = (index: number) => setTurns((now) => now.map((turn, i) => (i === index ? turn + 1 : turn)));

  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => spin(Math.floor(Math.random() * tiles.length)), 900);
    return () => clearInterval(timer);
  }, [reduced, tiles.length]);

  return (
    <div aria-hidden className="tiles">
      {tiles.map((tile, i) => (
        <div className="tile" key={i} onClick={() => spin(i)} onPointerEnter={() => spin(i)} style={{ background: tile.paint[0] }}>
          <svg style={{ transform: `rotate(${turns[i] * 90}deg)` }} viewBox="0 0 100 100">
            <path d={tile.shape} fill={tile.paint[1]} />
          </svg>
        </div>
      ))}
    </div>
  );
}

function Arrow() {
  return (
    <span aria-hidden className="arrow">
      <ArrowUpRight size={18} />
    </span>
  );
}

export function Studio({ content }: { content: SiteContent }) {
  const menu = useMenu();
  const links = navLinks(content);
  const [open, setOpen] = useState(0);
  const closing = closingCopy(content);
  const canAct = Boolean(content.waitlist || content.cta?.href);

  return (
    <div className="studio" data-accent={content.accent}>
      <header className={`bar ${menu.open ? "is-open" : ""}`}>
        <div className="wrap bar__row">
          <a className="bar__name" href="#top">{content.title}</a>
          <nav className="bar__links">
            {links.map((link) => (
              <a href={link.href} key={link.href} onClick={menu.close}>{link.label}</a>
            ))}
            <ActionLink className="bar__more" content={content} onClick={menu.close} />
          </nav>
          <ActionLink className={`pill pill--small ${barAction(content)}`} content={content} />
          <MenuButton onClick={menu.toggle} open={menu.open} />
        </div>
      </header>

      <main id="top">
        <section className="wrap hero">
          <div className="hero__copy">
            {content.eyebrow ? <p className="hero__eyebrow">{content.eyebrow}</p> : null}
            <h1>
              <Headline accent={(text) => <mark>{text}</mark>} content={content} />
            </h1>
            <p className="hero__intro">{content.intro}</p>
            <div className="hero__actions">
              <ActionLink className="pill" content={content}><Arrow /></ActionLink>
              {content.cta?.note ? <span className="hero__note">{content.cta.note}</span> : null}
            </div>
          </div>
          <TileWall seed={content.title} />
        </section>

        {content.rotating.length > 1 ? (
          <div className="strip">
            <Marquee items={content.rotating} separator={<Asterisk size={26} />} />
          </div>
        ) : null}

        <section className="wrap work" id="more">
          <Reveal><h2>{content.sectionsTitle}</h2></Reveal>
          <ol className="rows">
            {content.sections.map((section, i) => (
              <li className={`row ${open === i ? "is-open" : ""}`} key={section.title}>
                <h3>
                  <button aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)} type="button">
                    <span>{section.title}</span>
                    <span aria-hidden className="row__icon"><Icon name={section.icon} size={24} /></span>
                  </button>
                </h3>
                <div className="row__body" inert={open !== i}>
                  <div>
                    <p>{section.body}</p>
                    {section.points.length ? (
                      <ul>{section.points.map((point) => <li key={point}>{point}</li>)}</ul>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {content.facts.length ? (
          <section className="facts">
            <dl className="wrap">
              {content.facts.map((fact) => (
                <div key={fact.label}>
                  <dd><CountUp value={fact.value} /></dd>
                  <dt>{fact.label}</dt>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {content.steps.length ? (
          <section className="wrap steps" id="steps">
            <Reveal><h2>{content.stepsTitle}</h2></Reveal>
            <ol>
              {content.steps.map((step, i) => (
                <li key={step.title}>
                  <Reveal delay={i * 90}>
                    <span aria-hidden className="steps__n">{i + 1}</span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </Reveal>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {content.faqs.length ? (
          <section className="wrap questions" id="questions">
            <h2>Good to know</h2>
            <Faqs items={content.faqs} />
          </section>
        ) : null}

        <section className="wrap" id="join">
          <Reveal className="closing">
            <h2>{closing.headline}</h2>
            <div>
              {closing.body ? <p>{closing.body}</p> : null}
              {content.waitlist ? <SignupForm waitlist={content.waitlist} /> : null}
              {!content.waitlist && canAct ? <ActionLink className="pill pill--light" content={content}><Arrow /></ActionLink> : null}
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="wrap foot">
        <span>{content.title}</span>
        <span>{content.footerNote}</span>
        <a href="#top">Back to top</a>
      </footer>
    </div>
  );
}
