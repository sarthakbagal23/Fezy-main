"use client";

import {
  CalendarDays,
  ChevronDown,
  Database,
  GalleryHorizontal,
  GitBranch,
  Rocket,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useId, useState, type CSSProperties } from "react";

type Skill = {
  icon: LucideIcon;
  name: string;
  tagline: string;
  description: string;
  actions: readonly string[];
};

const SKILLS: readonly Skill[] = [
  {
    icon: Database,
    name: "Database Watcher",
    tagline: "Monitor and fix your Supabase tables — from your phone.",
    description:
      "Fezy flags tables left without RLS and alerts you before they're exposed. Review table health, toggle Row Level Security, browse rows, and make surgical edits to your Supabase project.",
    actions: ["RLS status", "Enable RLS", "Browse rows", "Delete row", "Insert row"],
  },
  {
    icon: GitBranch,
    name: "Codebase Patcher",
    tagline: "Get pinged on failed deploys and fix them in one tap.",
    description:
      "Browse commits, read and edit files, commit changes, and trigger Vercel redeployments — without touching your laptop.",
    actions: ["Get commits", "Browse files", "Edit & commit", "Deploy status", "Trigger redeploy"],
  },
  {
    icon: Rocket,
    name: "Site Launcher",
    tagline: "Describe an idea. Get a live site in under a minute.",
    description:
      "Fezy writes the copy, builds the landing page, creates the GitHub repo, and deploys it live — all from a single message.",
    actions: ["Preview site", "Generate copy", "Create repo", "Deploy live"],
  },
  {
    icon: CalendarDays,
    name: "Calendar Scout",
    tagline: "Ask about your week. Get a clear, instant answer.",
    description:
      "Fezy reads your Google Calendar and turns it into a clear plan — weekly summaries, day views, or finding a specific event.",
    actions: ["Summarize my week", "What's on Tuesday?", "Find an event", "Check next week"],
  },
  {
    icon: GalleryHorizontal,
    name: "Carousel Maker",
    tagline: "Turn any URL or idea into a post-ready carousel.",
    description:
      "Point Fezy at a website or just describe an idea — it pulls the content, writes the hooks, and layouts every slide. No design app needed.",
    actions: ["From a URL", "From a prompt", "Generate slides", "Export carousel"],
  },
];

type SkillCardProps = {
  skill: Skill;
  index: number;
  expanded: boolean;
  open: boolean;
  onToggle: () => void;
};

function SkillCard({ skill, index, expanded, open, onToggle }: SkillCardProps): JSX.Element {
  const panelId = useId();
  const Icon = skill.icon;

  return (
    <article
      className="skill-stack__card skill-row-item"
      data-open={open}
      style={{
        "--skill-stack-index": index,
        zIndex: expanded ? "auto" : SKILLS.length - index,
      } as CSSProperties}
    >
      <button
        className="skill-row-item__trigger"
        type="button"
        aria-controls={panelId}
        aria-expanded={open}
        disabled={!expanded}
        onClick={onToggle}
      >
        <span className="skill-row-item__icon"><Icon size={18} strokeWidth={1.5} /></span>
        <span className="skill-row-item__text">
          <span className="skill-row-item__name">{skill.name}</span>
          <span className="skill-row-item__tagline">{skill.tagline}</span>
        </span>
        <span className="skill-row-item__chevron" aria-hidden="true" data-open={open}>
          <ChevronDown size={15} strokeWidth={2} />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
            style={{ overflow: "hidden" }}
          >
            <div className="skill-row-item__body">
              <p className="lp-skill-card__desc">{skill.description}</p>
              <ul className="lp-skill-card__actions">
                {skill.actions.map((action) => <li key={action}>{action}</li>)}
              </ul>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  );
}

/** A card deck that physically fans into its full, interactive list. */
export function SkillStack(): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  function toggleExpanded(): void {
    setExpanded((current) => {
      if (current) setOpenIndex(null);
      return !current;
    });
  }

  function toggleCard(index: number): void {
    setOpenIndex((current) => (current === index ? null : index));
  }

  return (
    <div className="skill-stack" data-expanded={expanded}>
      <div className="skill-stack__cards">
        {SKILLS.map((skill, index) => (
          <SkillCard
            key={skill.name}
            expanded={expanded}
            index={index}
            open={openIndex === index}
            skill={skill}
            onToggle={() => toggleCard(index)}
          />
        ))}
      </div>

      <button
        className="skill-stack__toggle"
        type="button"
        aria-expanded={expanded}
        onClick={toggleExpanded}
      >
        {expanded ? "Hide skills" : `See all ${SKILLS.length} skills`}
        <ChevronDown aria-hidden="true" size={16} />
      </button>
    </div>
  );
}
