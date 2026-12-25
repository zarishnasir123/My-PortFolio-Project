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

export default function ProjectPage({ params }: Props) {
  return (
    <AdminPage title="Edit project" back={{ href: "/admin/projects", label: "Projects" }}>
      <Project params={params} />
    </AdminPage>
  );
}

async function Project({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  const [project, skillGroups] = await Promise.all([
    load<AdminProject>(`projects/${segment(slug)}/`),
    loadSkillGroups(),
  ]);

  return (
    <>
      <ProjectForm project={project} skillGroups={skillGroups} />
      <ProjectImages project={project} />
      <Panel title="Delete this project" text="To hide it from visitors, turn it back into a draft instead.">
        <div>
          <ConfirmButton
            label="Delete"
            question={`Delete ${project.title}?`}
            text="Its texts and its pictures are gone for good."
            action={deleteProject.bind(null, slug)}
          />
        </div>
      </Panel>
    </>
  );
}
