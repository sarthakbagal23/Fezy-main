import { getInstalledSkills } from "../../lib/skills";
import { SkillCard } from "./SkillCard";

export function SkillsCatalogPage(): JSX.Element {
  const installed = getInstalledSkills();

  return (
    <div className="dashboard-grid">
      <header className="page-header">
        <div>
          <h1>Skills</h1>
          <p className="muted">
            Every skill teaches Fezy a new capability.{" "}
            {installed.length} installed.
          </p>
        </div>
      </header>

      <section>
        <p className="catalog-section-label">Installed</p>
        <div className="skill-grid">
          {installed.map((skill) => (
            <SkillCard key={skill.id} skill={skill} />
          ))}
        </div>
      </section>
    </div>
  );
}
