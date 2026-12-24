import { ArrowRight } from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { SiteContent } from "../types";
import {
  ActionLink, barAction, closingCopy, Faqs, Headline, Icon, MenuButton, navLinks, seededRandom, seedFrom, SignupForm, Typed, useMenu
} from "../ui";
import "./parade.css";

const SKIN = ["#ffd9bd", "#e8b088", "#c5835a", "#8d5537", "#5f3823"];
const HAIR = ["#1c1a20", "#4a2c1a", "#a5562a", "#e9c46a", "#d8d5de", "#ff7fb0"];
const TOPS = ["var(--accent)", "var(--accent-2)", "#ffffff", "#ffd23f", "#ff6b57", "#39c59b", "#8f7bff"];
const LEGS = ["#2b2d42", "#3f4a6b", "#5b4636", "#e7e3da"];

type Person = {
  skin: string; hair: string; top: string; legs: string; style: number; x: number; depth: number; seconds: number; back: boolean; prop: number;
};

function Walker({ person }: { person: Person }) {
  const [hops, setHops] = useState(0);
  const size = 74 + person.depth * 92;
  return (
    <div
      className="walker"
      onPointerDown={() => setHops((now) => now + 1)}
      style={{
        "--seconds": `${person.seconds}s`, "--delay": `${-person.x * person.seconds}s`, width: size, bottom: `${(1 - person.depth) * 34 - 3}%`,
        zIndex: Math.round(person.depth * 20), animationDirection: person.back ? "reverse" : "normal"
      } as CSSProperties}
    >
      <svg className={hops ? (hops % 2 ? "hop-a" : "hop-b") : ""} style={{ scale: person.back ? "-1 1" : "1" }} viewBox="0 0 80 150">
        <g className="step">
          <path className="leg leg--far" d="M40 88V138q0 5 8 5" stroke={person.legs} />
          <path className="arm arm--far" d="M41 52 36 82" stroke={person.top} />
          <path className="leg" d="M40 88V138q0 5 8 5" stroke={person.legs} />
          <path d={person.style % 2 ? "M27 50q13-10 26 0l5 46H22Z" : "M27 50q13-10 26 0l1 42H26Z"} fill={person.top} />
          <circle cx="42" cy="27" fill={person.skin} r="15" />
          {person.style === 0 ? <path d="M26 28q-2-20 18-19 14 1 13 11-12 0-17-3-2 8-8 12Z" fill={person.hair} /> : null}
          {person.style === 1 ? <path d="M25 48q-6-39 18-39 15 1 14 12-12 1-17-3-6 8-5 30Z" fill={person.hair} /> : null}
          {person.style === 2 ? <><circle cx="29" cy="12" fill={person.hair} r="9" /><path d="M26 26q0-17 17-17 14 1 14 11-19 1-31 6Z" fill={person.hair} /></> : null}
          {person.style === 3 ? <path d="M25 23q2-17 19-16 13 1 14 12l9 4H25Z" fill={person.hair} /> : null}
          <circle cx="50" cy="27" fill="#1c1a20" r="1.7" />
          <path d="M47 34q4 2 6-1" fill="none" stroke="#1c1a20" strokeLinecap="round" strokeWidth="1.7" />
          <path className="arm" d="M40 53 44 83" stroke={person.skin} />
          {person.prop === 0 ? <path className="arm" d="M37 82h15v12H37Z" fill="#fff" stroke="none" /> : null}
          {person.prop === 1 ? <g><path d="M22 60q-22-22-14-42" fill="none" stroke="#fff" strokeWidth="1" /><ellipse cx="8" cy="10" fill="var(--accent-2)" rx="9" ry="11" /></g> : null}
        </g>
      </svg>
    </div>
  );
}

/** People strolling across the bottom of the page. Tap one and they jump. */
function Crowd({ seed }: { seed: string }) {
  const people = useMemo(() => {
    const random = seededRandom(seedFrom(seed));
    const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
    return Array.from({ length: 24 }, (_, i): Person => ({
      skin: pick(SKIN), hair: pick(HAIR), top: pick(TOPS), legs: pick(LEGS), style: Math.floor(random() * 4),
      x: (i + random() * 0.8) / 24, depth: ((i * 7) % 24) / 24, seconds: 38 + random() * 46, back: random() > 0.55, prop: Math.floor(random() * 7)
    }));
  }, [seed]);
  return (
    <div aria-hidden className="crowd">
      {people.map((person, i) => <Walker key={i} person={person} />)}
    </div>
  );
}

/** A sticker you can pick up and put anywhere. */
function Sticker({ children, index }: { children: React.ReactNode; index: number }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  const down = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX - at.x, y: event.clientY - at.y };
    setHeld(true);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (start.current) setAt({ x: event.clientX - start.current.x, y: event.clientY - start.current.y });
  };
  const up = () => {
    start.current = null;
    setHeld(false);
  };
  return (
    <div
      className={`sticker sticker--${index % 4} ${held ? "is-held" : ""}`}
      onPointerCancel={up}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      style={{ translate: `${at.x}px ${at.y}px`, rotate: `${held ? 0 : [-7, 4, -3, 8, -5, 3][index % 6]}deg` }}
    >
      {children}
    </div>
  );
}

export function Parade({ content }: { content: SiteContent }) {
  const menu = useMenu();
  const closing = closingCopy(content);
  const stickers = [
    ...content.facts.map((fact) => ({ big: fact.value, small: fact.label })),
    ...content.rotating.map((phrase) => ({ big: phrase, small: "" }))
  ].slice(0, 7);

  return (
    <div className="parade" data-accent={content.accent}>
      <header className={`bar ${menu.open ? "is-open" : ""}`}>
        <a className="bar__name" href="#top">{content.title}</a>
        <nav className="bar__links">
          {navLinks(content).map((link) => (
            <a href={link.href} key={link.href} onClick={menu.close}>{link.label}</a>
          ))}
          <ActionLink className="bar__more" content={content} onClick={menu.close} />
        </nav>
        <ActionLink className={`btn btn--white ${barAction(content)}`} content={content} />
        <MenuButton onClick={menu.toggle} open={menu.open} />
      </header>

      <main id="top">
        <section className="hero">
          <div aria-hidden className="orb" />
          <h1>
            <Headline
              accent={(text) => (
                <span className="underlined">
                  {text}
                  <svg aria-hidden preserveAspectRatio="none" viewBox="0 0 520 22"><path d="M6 14C120 4 300 3 514 12" pathLength={1} /></svg>
                </span>
              )}
              content={content}
            />
          </h1>
          <p className="hero__intro">{content.intro}</p>
          {content.rotating.length ? (
            <a className="composer" href="#more">
              <span>{content.title}:&nbsp;<b><Typed words={content.rotating} /></b><i aria-hidden /></span>
              <span className="composer__go"><ArrowRight aria-hidden size={20} /><span className="sr-only">See more</span></span>
            </a>
          ) : null}
          <Crowd seed={content.title} />
        </section>

        <section className="deck" id="more">
          <h2>{content.sectionsTitle}</h2>
          {content.sections.map((section, i) => (
            <article className={`card card--${i % 4}`} key={section.title} style={{ top: `${84 + i * 14}px` }}>
              <h3>{section.title}</h3>
              <div>
                <p>{section.body}</p>
                {section.points.length ? <ul>{section.points.map((point) => <li key={point}>{point}</li>)}</ul> : null}
              </div>
              <span aria-hidden className="card__icon"><Icon name={section.icon} size={190} /></span>
            </article>
          ))}
        </section>

        {stickers.length > 2 ? (
          <section className="table">
            <p className="table__hint">go on, move them around</p>
            <div className="table__top">
              {stickers.map((sticker, i) => (
                <Sticker index={i} key={sticker.big + i}>
                  <b>{sticker.big}</b>
                  {sticker.small ? <span>{sticker.small}</span> : null}
                </Sticker>
              ))}
            </div>
          </section>
        ) : null}

        {content.steps.length ? (
          <section className="steps" id="steps">
            <h2>{content.stepsTitle}</h2>
            <ol>
              {content.steps.map((step) => (
                <li key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {content.faqs.length ? (
          <section className="questions" id="questions">
            <h2>You asked</h2>
            <Faqs items={content.faqs} />
          </section>
        ) : null}

        <section className="closing" id="join">
          <h2>{closing.headline}</h2>
          {closing.body ? <p>{closing.body}</p> : null}
          {content.waitlist ? <SignupForm waitlist={content.waitlist} /> : content.cta?.href ? (
            <ActionLink className="btn btn--big" content={content}><ArrowRight aria-hidden size={22} /></ActionLink>
          ) : null}
        </section>
      </main>
      <footer className="foot">{content.footerNote}</footer>
    </div>
  );
}
