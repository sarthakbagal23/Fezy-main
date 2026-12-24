import Link from "next/link";
import type { SkillDefinition } from "../../lib/skills";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

type ComingSoonSkillViewProps = {
  skill: SkillDefinition;
};

export function ComingSoonSkillView({ skill }: ComingSoonSkillViewProps): JSX.Element {
  const Icon = skill.icon;

  return (
    <div className="dashboard-grid">
      <Card padding="md">
        <div className="coming-soon-view">
          <span className="coming-soon-view__icon">
            <Icon size={28} strokeWidth={1.5} />
          </span>
          <div className="coming-soon-view__body">
            <p className="coming-soon-view__pill">Coming soon</p>
            <h1>{skill.name}</h1>
            <p className="muted">{skill.description}</p>
            <p className="muted" style={{ fontSize: 13 }}>
              This capability is on the Fezy roadmap. It will appear here once it&rsquo;s ready to
              install.
            </p>
            <Link href="/dashboard/skills">
              <Button variant="secondary">Back to skills</Button>
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
