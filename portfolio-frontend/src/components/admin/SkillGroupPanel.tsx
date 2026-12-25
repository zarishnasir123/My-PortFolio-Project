import {
  createSkill,
  deleteCategory,
  deleteSkill,
  saveCategory,
  saveSkill,
} from "@/lib/admin/actions/skills";
import { nextPosition } from "@/lib/admin/form";
import type { AdminSkillGroup } from "@/lib/admin/skills";
import type { AdminSkill } from "@/types/admin";

import AdminForm from "./AdminForm";
import ConfirmButton from "./ConfirmButton";
import { FieldRow, SelectField, TextField } from "./Field";
import Panel, { Fold } from "./Panel";

export interface SkillGroupPanelProps {
  group: AdminSkillGroup;
  /** All of them, so that a skill can move to another one. */
  groups: AdminSkillGroup[];
}

/** One group with its skills. Each line opens to be edited. */
export default function SkillGroupPanel({ group, groups }: SkillGroupPanelProps) {
  const { id, name, display_order, skills } = group;

  return (
    <Panel title={name}>
      <div>
        {skills.map((skill) => (
          <Fold key={skill.id} summary={skill.name}>
            <AdminForm action={saveSkill.bind(null, skill.id)}>
              <SkillFields skill={skill} groups={groups} />
            </AdminForm>
            <div>
              <ConfirmButton
                label="Delete skill"
                question={`Delete ${skill.name}?`}
                text="This works only when no project uses it."
                action={deleteSkill.bind(null, skill.id)}
              />
            </div>
          </Fold>
        ))}
        <Fold summary={<strong>Add a skill</strong>}>
          <AdminForm action={createSkill} submit="Add skill" startsOver>
            <SkillFields skill={{ category: id, display_order: nextPosition(skills) }} groups={groups} />
          </AdminForm>
        </Fold>
        <Fold summary={<strong>Rename, move or delete this group</strong>}>
          <AdminForm action={saveCategory.bind(null, id)}>
            <GroupFields name={name} display_order={display_order} />
          </AdminForm>
          <div>
            <ConfirmButton
              label="Delete group"
              question={`Delete ${name}?`}
              text="This works only when no skill is in it any more."
              action={deleteCategory.bind(null, id)}
            />
          </div>
        </Fold>
      </div>
    </Panel>
  );
}

interface SkillFieldsProps {
  skill: Partial<AdminSkill>;
  groups: AdminSkillGroup[];
}

function SkillFields({ skill, groups }: SkillFieldsProps) {
  return (
    <>
      <TextField name="name" label="Name" defaultValue={skill.name} maxLength={80} required />
      <TextField
        name="description"
        label="Note"
        hint="The page does not show it, but the public API sends it. It may stay empty."
        defaultValue={skill.description}
        maxLength={255}
      />
      <FieldRow>
        <SelectField name="category" label="Group" defaultValue={skill.category}>
          {groups.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
        <PositionField display_order={skill.display_order} />
      </FieldRow>
    </>
  );
}

export function GroupFields({ name, display_order }: { name?: string; display_order: number }) {
  return (
    <FieldRow>
      <TextField name="name" label="Name of the group" defaultValue={name} maxLength={60} required />
      <PositionField display_order={display_order} />
    </FieldRow>
  );
}

function PositionField({ display_order }: { display_order?: number }) {
  return <TextField name="display_order" label="Position" type="number" min={0} defaultValue={display_order} />;
}
