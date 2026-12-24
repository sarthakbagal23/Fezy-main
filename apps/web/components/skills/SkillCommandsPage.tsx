import { ArrowUpRight, LayoutGrid } from "lucide-react";
import Link from "next/link";
import type { SkillDefinition } from "../../lib/skills";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

type SkillCommandsPageProps = {
  skill: SkillDefinition;
};

/** "get_file_tree" → "Get file tree" */
function humanize(action: string): string {
  const words = action.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * A skill's page is its command reference: every action it can perform and the
 * phrasings that trigger it. Tapping a phrase opens the agent with it already
 * in the composer, so reading the docs and running the command are one gesture.
 *
 * Deliberately a Server Component — navigation is plain <Link>, so `skill`
 * (which carries a component in `icon`) never crosses a client boundary.
 */
export function SkillCommandsPage({ skill }: SkillCommandsPageProps): JSX.Element {
  const actions = skill.actionMeta ?? [];

  const promptHref = (prompt: string): string =>
    `/dashboard/agent?prompt=${encodeURIComponent(prompt)}`;

  return (
    <div className="dashboard-grid">
      <header className="page-header">
        <div>
          <h1>{skill.name}</h1>
          <p className="muted">{skill.description}</p>
        </div>
        {skill.visualView ? (
          <Link href={skill.visualView.href}>
            {/* Shimmering border — only one skill has a visual view, so the way
                in shouldn't read as just another secondary button. */}
            <Button className="ui-btn--shimmer-border" variant="secondary">
              <LayoutGrid size={14} /> {skill.visualView.label}
            </Button>
          </Link>
        ) : null}
      </header>

      <p className="chat-suggest__label">
        {actions.length} command{actions.length === 1 ? "" : "s"} · tap any example to run it
      </p>

      {actions.map((action) => (
        <Card className="command-card" key={action.name} padding="md">
          <div className="command-card__head">
            <h2 className="command-card__title">{humanize(action.name)}</h2>
            <code className="command-card__action">{action.name}</code>
          </div>

          <p className="command-card__desc">{action.description}</p>

          {action.parameters.length > 0 ? (
            <div className="command-card__params">
              {action.parameters.map((param) => (
                <span className="chat-intent__param" key={param}>
                  {param}
                </span>
              ))}
            </div>
          ) : null}

          {action.examples && action.examples.length > 0 ? (
            <div className="command-card__examples">
              {action.examples.map((example) => (
                <Link className="command-example" href={promptHref(example)} key={example}>
                  <span>{example}</span>
                  <ArrowUpRight size={13} />
                </Link>
              ))}
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
