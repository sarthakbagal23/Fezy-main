"use client";

import { Switch } from "glisse";
import { Card } from "../ui/Card";
import { useDashboardTheme } from "./DashboardThemeProvider";

/** Light or dark, for the whole dashboard. */
export function AppearancePanel(): JSX.Element {
  const { theme, setTheme } = useDashboardTheme();

  return (
    <Card className="appearance-row" padding="md">
      <div>
        <h2 id="appearance-dark-label">Dark mode</h2>
        <p className="muted">Easier on the eyes at night.</p>
      </div>
      <Switch
        aria-labelledby="appearance-dark-label"
        checked={theme === "dark"}
        onCheckedChange={(on: boolean) => setTheme(on ? "dark" : "light")}
      />
    </Card>
  );
}
