import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { SkillDefinition } from "../../lib/skills";
import { getSkillPath } from "../../lib/skills";

type SkillCardProps = {
  skill: SkillDefinition;
};

export function SkillCard({ skill }: SkillCardProps): JSX.Element {
  const Icon = skill.icon;
  const comingSoon = skill.status === "coming-soon";

  const inner = (
    <>
      <span className={`skill-icon${comingSoon ? " skill-icon--muted" : ""}`}>
        <Icon size={20} strokeWidth={1.75} />
      </span>
      <h3 className="skill-title">{skill.name}</h3>

      {comingSoon ? (
        <span className="skill-badge skill-badge--soon">Soon</span>
      ) : skill.status === "beta" ? (
        <span className="skill-badge skill-badge--beta">Beta</span>
      ) : (
        <span className="skill-badge skill-badge--active">Active</span>
      )}

      {!comingSoon && skill.actions.length > 0 ? (
        <span className="skill-view-btn" aria-hidden="true">
          <ArrowRight size={14} strokeWidth={2} />
        </span>
      ) : null}
    </>
  );

  if (comingSoon) {
    return (
      <div className="skill-item skill-item--dim">
        {inner}
      </div>
    );
  }

  return (
    <Link className="skill-item" href={getSkillPath(skill.id)}>
      {inner}
    </Link>
  );
}
