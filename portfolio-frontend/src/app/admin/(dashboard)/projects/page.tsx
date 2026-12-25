import type { Metadata } from "next";

import AdminPage from "@/components/admin/AdminPage";
import Panel from "@/components/admin/Panel";
import ProjectList from "@/components/admin/ProjectList";
import { ButtonLink } from "@/components/ui/Button";
import { load } from "@/lib/admin/api";
import type { AdminProjectRow } from "@/types/admin";
import type { Page } from "@/types/api";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <AdminPage
      title="Projects"
      text="Visitors see the published ones. The featured ones come first, and then the others in this order."
      action={<ButtonLink href="/admin/projects/new">New project</ButtonLink>}
    >
      <Projects />
    </AdminPage>
  );
}

async function Projects() {
  // The API sends at most 50 at once, which is more than a portfolio has.
  const { results } = await load<Page<AdminProjectRow>>("projects/?page_size=50");

  return results.length > 0 ? (
    <ProjectList projects={results} />
  ) : (
    <Panel title="Nothing here yet" text="Start with a title. Everything else can come later, because a new project is a draft.">
      <div>
        <ButtonLink href="/admin/projects/new">New project</ButtonLink>
      </div>
    </Panel>
  );
}
