import type { Metadata } from "next";

import AdminPage from "@/components/admin/AdminPage";
import ConfirmButton from "@/components/admin/ConfirmButton";
import Panel from "@/components/admin/Panel";
import ProjectForm from "@/components/admin/ProjectForm";
import ProjectImages from "@/components/admin/ProjectImages";
import { deleteProject } from "@/lib/admin/actions/projects";
import { load, segment } from "@/lib/admin/api";
import { loadSkillGroups } from "@/lib/admin/skills";
import type { AdminProject } from "@/types/admin";

export const metadata: Metadata = { title: "Edit project" };

type Props = PageProps<"/admin/projects/[slug]">;

export default function ProjectPage(props: Props) {
  return (
    <AdminPage title="Edit project" back={{ href: "/admin/projects", label: "Projects" }}>
      <Project {...props} />
    </AdminPage>
  );
}

async function Project({ params, searchParams }: Props) {
  const { slug } = await params;
  const { failed } = await searchParams;
  const [project, skillGroups] = await Promise.all([
    load<AdminProject>(`projects/${segment(slug)}/`),
    loadSkillGroups(),
  ]);

  // After a save with a new address, see saveProject. It names the version that could not be
  // published, and every later change makes another one.
  const isNotPublished = failed === project.updated_at;

  return (
    <>
      {isNotPublished && (
        <Panel
          title="Saved, but not published yet"
          text="The project has its new address, but publishing it did not work. Look whether a text that says “Needed to publish” is missing, and try again."
        />
      )}
      <ProjectForm project={project} skillGroups={skillGroups} />
      <ProjectImages project={project} />
      <Panel title="Delete this project" text="To hide it from visitors, turn it back into a draft instead.">
        <div>
          <ConfirmButton
            label="Delete"
            question={`Delete ${project.title}?`}
            text="Its texts and its pictures are gone for good. Copies of the pictures may stay online for a few hours."
            action={deleteProject.bind(null, slug)}
          />
        </div>
      </Panel>
    </>
  );
}
