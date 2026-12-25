import type { Metadata } from "next";

import AdminForm from "@/components/admin/AdminForm";
import AdminPage from "@/components/admin/AdminPage";
import Panel from "@/components/admin/Panel";
import SkillGroupPanel, { GroupFields } from "@/components/admin/SkillGroupPanel";
import { createCategory } from "@/lib/admin/actions/skills";
import { nextPosition } from "@/lib/admin/form";
import { loadSkillGroups } from "@/lib/admin/skills";

export const metadata: Metadata = { title: "Skills" };

export default function SkillsPage() {
  return (
    <AdminPage
      title="Skills"
      text="On the start page each group is one layer of the laptop. In a list, the smallest position comes first."
    >
      <Skills />
    </AdminPage>
  );
}

async function Skills() {
  const groups = await loadSkillGroups();

  return (
    <>
      {groups.map((group) => (
        <SkillGroupPanel key={group.id} group={group} groups={groups} />
      ))}
      <Panel title="New group">
        <AdminForm action={createCategory} submit="Add group" startsOver>
          <GroupFields display_order={nextPosition(groups)} />
        </AdminForm>
      </Panel>
    </>
  );
}
