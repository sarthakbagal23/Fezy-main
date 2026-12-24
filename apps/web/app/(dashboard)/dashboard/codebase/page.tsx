import type { Metadata } from "next";
import { CodebasePatcherPage } from "../../../../components/dashboard/CodebasePatcherPage";

export const metadata: Metadata = {
  title: "Repository — Fezy"
};

/**
 * The visual repository browser. Skill pages are command references, so this
 * richer view (file tree, editor, deploy status) lives on its own route and is
 * linked from the Codebase Patcher skill page.
 */
export default function CodebaseRepoPage(): JSX.Element {
  return <CodebasePatcherPage />;
}
