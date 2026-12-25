import type { Metadata } from "next";

import AdminPage from "@/components/admin/AdminPage";
import ProjectForm from "@/components/admin/ProjectForm";
import { loadSkillGroups } from "@/lib/admin/skills";

export const metadata: Metadata = { title: "New project" };

export default function NewProjectPage() {
  return (
    <AdminPage
      title="New project"
      text="It starts as a draft that only you can see. Only the title is needed for that."
      back={{ href: "/admin/projects", label: "Projects" }}
    >
      <NewProject />
    </AdminPage>
  );
}

async function NewProject() {
  return <ProjectForm skillGroups={await loadSkillGroups()} />;
}
