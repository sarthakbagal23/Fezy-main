import { ArrowRight, Check } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { SiteContent } from "../types";
import {
  ActionLink, barAction, closingCopy, CountUp, Faqs, Headline, Icon, MenuButton, navLinks, Reveal, SignupForm, useMenu,
  useReducedMotion, useSeen
} from "../ui";
import "./launch.css";

const TURN_MS = 5200;

/** A working window onto the product: every feature is a view, and its points can be ticked off. */
function ProductWindow({ content }: { content: SiteContent }) {
  const reduced = useReducedMotion();
  const [ref, seen] = useSeen<HTMLDivElement>(0.35);
  const [view, setView] = useState(0);
  const [touched, setTouched] = useState(false);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const section = content.sections[view];
  const touring = seen && !touched && !reduced;

  useEffect(() => {
    if (!touring) return;
    const timer = setTimeout(() => setView((now) => (now + 1) % content.sections.length), TURN_MS);
    return () => clearTimeout(timer);
  }, [content.sections.length, touring, view]);

  const tilt = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || reduced) return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--tilt-x", String(0.5 - (event.clientY - box.top) / box.height));
    event.currentTarget.style.setProperty("--tilt-y", String((event.clientX - box.left) / box.width - 0.5));
  };
  const settle = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.setProperty("--tilt-x", "0");
    event.currentTarget.style.setProperty("--tilt-y", "0");
  };

  const points = section.points.length ? section.points : [section.body];
  return (
    <div className="stage" onPointerLeave={settle} onPointerMove={tilt} ref={ref}>
      <div className="window">
        <div aria-label={`${content.title} tour`} className="window__side" role="tablist">
          <span className="window__name">{content.title}</span>
          {content.sections.map((item, i) => (
            <button
              aria-selected={view === i}
              className={view === i ? "is-on" : ""}
              key={item.title}
              onClick={() => {
                setTouched(true);
                setView(i);
              }}
              role="tab"
              type="button"
            >
              <Icon name={item.icon} size={17} />
              <span>{item.title}</span>
              {view === i && touring ? <i style={{ animationDuration: `${TURN_MS}ms` }} /> : null}
            </button>
          ))}
        </div>
        <div className="window__main" key={view} role="tabpanel">
          <span className="window__glyph"><Icon name={section.icon} size={26} /></span>
          <h3>{section.title}</h3>
          {section.points.length ? <p>{section.body}</p> : null}
          <ul>
            {points.map((point) => (
              <li key={point}>
                <button
                  aria-pressed={Boolean(ticked[point])}
                  onClick={() => {
                    setTouched(true);
                    setTicked((now) => ({ ...now, [point]: !now[point] }));
                  }}
                  type="button"
                >
                  <span className="tick"><Check aria-hidden size={14} strokeWidth={3} /></span>
                  {point}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Lets a card's highlight follow the pointer. */
function followLight(event: PointerEvent<HTMLElement>) {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--x", `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty("--y", `${event.clientY - box.top}px`);
}

/** Steps on a line that fills as they're scrolled past. */
function Path({ content }: { content: SiteContent }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const update = () => {
      const box = list.getBoundingClientRect();
      const done = (window.innerHeight * 0.62 - box.top) / box.height;
      list.style.setProperty("--done", String(Math.min(1, Math.max(0, done))));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <ol className="path" ref={ref}>
      {content.steps.map((step) => (
        <li key={step.title}>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function Launch({ content }: { content: SiteContent }) {
  const menu = useMenu();
  const closing = closingCopy(content);

  return (
    <div className="launch" data-accent={content.accent}>
      <header className={`bar ${menu.open ? "is-open" : ""}`}>
        <div className="wrap bar__row">
          <a className="bar__name" href="#top">{content.title}</a>
          <nav className="bar__links">
            {navLinks(content).map((link) => (
              <a href={link.href} key={link.href} onClick={menu.close}>{link.label}</a>
            ))}
            <ActionLink className="bar__more" content={content} onClick={menu.close} />
          </nav>
          <ActionLink className={`btn btn--small ${barAction(content)}`} content={content} />
          <MenuButton onClick={menu.toggle} open={menu.open} />
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div aria-hidden className="hero__glow" />
          <div className="wrap hero__copy">
            {content.eyebrow ? <a className="hero__eyebrow" href="#more">{content.eyebrow} <ArrowRight aria-hidden size={14} /></a> : null}
            <h1><Headline accent={(text) => <em>{text}</em>} content={content} /></h1>
            <p>{content.intro}</p>
            <div className="hero__actions">
              <ActionLink className="btn" content={content}><ArrowRight aria-hidden size={18} /></ActionLink>
              {content.cta?.note ? <span>{content.cta.note}</span> : null}
            </div>
          </div>
          <div className="wrap"><ProductWindow content={content} /></div>
        </section>

        <section className="wrap features" id="more">
          <Reveal><h2>{content.sectionsTitle}</h2></Reveal>
          <div className="bento" data-count={content.sections.length}>
            {content.sections.map((section, i) => (
              <Reveal delay={(i % 3) * 80} key={section.title}>
                <article onPointerMove={followLight}>
                  <Icon name={section.icon} size={24} />
                  <div>
                    <h3>{section.title}</h3>
                    <p>{section.body}</p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {content.facts.length ? (
          <section className="wrap">
            <dl className="facts">
              {content.facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd><CountUp value={fact.value} /></dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {content.steps.length ? (
          <section className="wrap steps" id="steps">
            <h2>{content.stepsTitle}</h2>
            <Path content={content} />
          </section>
        ) : null}

        {content.faqs.length ? (
          <section className="wrap questions" id="questions">
            <h2>Questions, answered</h2>
            <Faqs items={content.faqs} />
          </section>
        ) : null}

        <section className="closing" id="join">
          <div aria-hidden className="closing__glow" />
          <Reveal className="wrap">
            <h2>{closing.headline}</h2>
            {closing.body ? <p>{closing.body}</p> : null}
            {content.waitlist ? <SignupForm waitlist={content.waitlist} /> : content.cta?.href ? (
              <ActionLink className="btn" content={content}><ArrowRight aria-hidden size={18} /></ActionLink>
            ) : null}
          </Reveal>
        </section>
      </main>

      <footer className="wrap foot">
        <span>{content.title}</span>
        <span>{content.footerNote}</span>
      </footer>
    </div>
  );
}
