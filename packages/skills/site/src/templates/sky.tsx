import { ArrowRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { SiteContent, SiteIcon } from "../types";
import {
  ActionLink, barAction, closingCopy, CountUp, Faqs, Headline, Icon, MenuButton, navLinks, Reveal, SignupForm, useMenu
} from "../ui";
import "./sky.css";

type Entry = { id: string; tab: string; title: string; body: string; icon: SiteIcon | null };

/** Everything on the page as cards you can search, filter and open. */
function Explorer({ content }: { content: SiteContent }) {
  const entries = useMemo<Entry[]>(
    () => [
      ...content.sections.map((item, i) => ({ id: `s${i}`, tab: "Highlights", title: item.title, body: [item.body, ...item.points].join(" · "), icon: item.icon })),
      ...content.steps.map((item, i) => ({ id: `t${i}`, tab: content.stepsTitle, title: item.title, body: item.body, icon: null })),
      ...content.facts.map((item, i) => ({ id: `f${i}`, tab: "Numbers", title: item.value, body: item.label, icon: null })),
      ...content.faqs.map((item, i) => ({ id: `q${i}`, tab: "Questions", title: item.question, body: item.answer, icon: null }))
    ],
    [content]
  );
  const tabs = ["Everything", ...new Set(entries.map((entry) => entry.tab))];
  const [tab, setTab] = useState("Everything");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef({ on: false, x: 0, left: 0, moved: 0 });

  const words = query.trim().toLowerCase();
  const shown = entries.filter(
    (entry) => (tab === "Everything" || entry.tab === tab) && (!words || `${entry.title} ${entry.body}`.toLowerCase().includes(words))
  );
  const opened = entries.find((entry) => entry.id === open);

  const down = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || !strip.current) return;
    drag.current = { on: true, x: event.clientX, left: strip.current.scrollLeft, moved: 0 };
  };
  const move = (event: PointerEvent) => {
    const now = drag.current;
    if (!now.on || !strip.current) return;
    now.moved = Math.max(now.moved, Math.abs(event.clientX - now.x));
    if (now.moved > 4) strip.current.scrollLeft = now.left - (event.clientX - now.x);
  };
  const up = () => {
    drag.current.on = false;
  };

  return (
    <div className="desk">
      <div aria-hidden className="desk__glass" />
      <div className="explorer">
        <label className="explorer__search">
          <Search aria-hidden size={18} />
          <input aria-label={`Search ${content.title}`} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${content.title}`} type="search" value={query} />
        </label>
        <div className="explorer__tabs">
          {tabs.map((name) => (
            <button aria-pressed={tab === name} key={name} onClick={() => setTab(name)} type="button">{name}</button>
          ))}
        </div>
        {opened ? (
          <div className="explorer__open" key={opened.id}>
            <button aria-label="Back to all cards" onClick={() => setOpen(null)} type="button"><X aria-hidden size={18} /></button>
            <h3>{opened.title}</h3>
            <p>{opened.body}</p>
          </div>
        ) : (
          <div className="explorer__strip" onPointerDown={down} onPointerLeave={up} onPointerMove={move} onPointerUp={up} ref={strip}>
            {shown.map((entry, i) => (
              <button
                className={`note note--${i % 4}`}
                key={entry.id}
                onClick={() => {
                  if (drag.current.moved <= 4) setOpen(entry.id);
                }}
                type="button"
              >
                {entry.icon ? <Icon name={entry.icon} size={20} /> : null}
                <b>{entry.title}</b>
                <span>{entry.tab}</span>
              </button>
            ))}
            {shown.length ? null : <p className="explorer__none">Nothing matches “{query}”.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Chapters with a contents list that keeps your place. */
function Chapters({ content }: { content: SiteContent }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (seen) => {
        for (const entry of seen) if (entry.isIntersecting) setActive(refs.current.indexOf(entry.target as HTMLElement));
      },
      { rootMargin: "-35% 0px -55% 0px" }
    );
    for (const element of refs.current) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <section className="wrap chapters" id="more">
      <div className="chapters__side">
        <h2>{content.sectionsTitle}</h2>
        <nav aria-label="Contents">
          {content.sections.map((section, i) => (
            <a aria-current={active === i ? "true" : undefined} href={`#part-${i + 1}`} key={section.title}>{section.title}</a>
          ))}
        </nav>
      </div>
      <div>
        {content.sections.map((section, i) => (
          <article id={`part-${i + 1}`} key={section.title} ref={(element) => { refs.current[i] = element; }}>
            <h3>{section.title}</h3>
            <p>{section.body}</p>
            {section.points.length ? <ul>{section.points.map((point) => <li key={point}>{point}</li>)}</ul> : null}
          </article>
        ))}
      </div>
    </section>
  );
}

export function Sky({ content }: { content: SiteContent }) {
  const menu = useMenu();
  const closing = closingCopy(content);

  return (
    <div className="sky" data-accent={content.accent}>
      <header className={`notch ${menu.open ? "is-open" : ""}`}>
        <a className="notch__name" href="#top">{content.title}</a>
        <nav>
          {navLinks(content).map((link) => (
            <a href={link.href} key={link.href} onClick={menu.close}>{link.label}</a>
          ))}
          <ActionLink className="bar__more" content={content} onClick={menu.close} />
        </nav>
        <ActionLink className={`notch__go ${barAction(content)}`} content={content} />
        <MenuButton onClick={menu.toggle} open={menu.open} />
      </header>

      <main id="top">
        <section className="hero">
          <div aria-hidden className="clouds"><i /><i /><i /></div>
          <svg aria-hidden className="hills" preserveAspectRatio="none" viewBox="0 0 1300 300">
            <path className="hills__far" d="M0 170Q220 70 470 130T900 90T1300 150V300H0Z" />
            <path className="hills__near" d="M0 240Q260 130 620 190T1300 170V300H0Z" />
          </svg>
          <div className="hero__copy">
            {content.eyebrow ? <p className="hero__eyebrow">{content.eyebrow}</p> : null}
            <h1><Headline accent={(text) => <em>{text}</em>} content={content} /></h1>
            <p className="hero__intro">{content.intro}</p>
            <ActionLink className="btn" content={content}><ArrowRight aria-hidden size={18} /></ActionLink>
            {content.cta?.note ? <p className="hero__note">{content.cta.note}</p> : null}
          </div>
          <Explorer content={content} />
        </section>

        <Chapters content={content} />

        {content.facts.length ? (
          <section className="wrap">
            <dl className="facts">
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
            <h2>{content.stepsTitle}</h2>
            <ol>
              {content.steps.map((step, i) => (
                <li key={step.title}>
                  <Reveal delay={i * 80}>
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
            <h2>Questions people ask</h2>
            <Faqs items={content.faqs} />
          </section>
        ) : null}

        <section className="closing" id="join">
          <div aria-hidden className="clouds"><i /><i /><i /></div>
          <h2>{closing.headline}</h2>
          {closing.body ? <p>{closing.body}</p> : null}
          {content.waitlist ? <SignupForm waitlist={content.waitlist} /> : content.cta?.href ? (
            <ActionLink className="btn" content={content}><ArrowRight aria-hidden size={18} /></ActionLink>
          ) : null}
          <footer>{content.title}. {content.footerNote}</footer>
        </section>
      </main>
    </div>
  );
}
