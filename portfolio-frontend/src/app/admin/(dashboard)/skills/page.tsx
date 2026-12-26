import type { Metadata } from "next";

import AdminForm from "@/components/admin/AdminForm";
import AdminPage from "@/components/admin/AdminPage";
import Panel from "@/components/admin/Panel";
import SkillGroupPanel, { GroupFields } from "@/components/admin/SkillGroupPanel";
import { LAYERS } from "@/content/layers";
import { createCategory } from "@/lib/admin/actions/skills";
import { nextPosition } from "@/lib/admin/form";
import { loadSkillGroups } from "@/lib/admin/skills";

export const metadata: Metadata = { title: "Skills" };

export default function SkillsPage() {
  return (
    <AdminPage
      title="Skills"
      text={`On the start page these groups are the layers of the laptop, as long as they keep their names: ${Object.keys(LAYERS).join(", ")}. In a list, the smallest position comes first.`}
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
