import { TextLink } from "@/components/ui/Button";
import { ArrowOut } from "@/components/ui/icons";
import { createProject, saveProject } from "@/lib/admin/actions/projects";
import type { AdminSkillGroup } from "@/lib/admin/skills";
import type { AdminProject } from "@/types/admin";

import AdminForm from "./AdminForm";
import { CheckField, FieldError, FieldRow, TextArea, TextField } from "./Field";
import Panel from "./Panel";
import styles from "./ProjectForm.module.css";
import StatusBadge from "./StatusBadge";

/** The texts of the case study in the order of the page. Django wants the first four for publishing. */
const CASE_STUDY = [
  { name: "full_description", label: "What it does", hint: "What it is, who uses it and where it runs. Needed to publish." },
  {
    name: "personal_contributions",
    label: "My part",
    hint: "What you built yourself. In a team project, say so. Needed to publish.",
  },
  { name: "problem_statement", label: "The problem", hint: "Needed to publish." },
  { name: "solution", label: "The solution", hint: "Needed to publish." },
  { name: "architecture", label: "Architecture", hint: "The parts of the system, the database and the API." },
  { name: "key_features", label: "Key features", hint: undefined },
  {
    name: "technical_challenges",
    label: "The hard parts",
    hint: "The first item is also on the start page, so keep it short. Bold words at its start become the heading: - **Double booking:** row locks keep …",
  },
] as const;

export interface ProjectFormProps {
  /** Without one, the form makes a new project. */
  project?: AdminProject;
  skillGroups: AdminSkillGroup[];
}

export default function ProjectForm({ project, skillGroups }: ProjectFormProps) {
  const isPublished = project?.status === "PUBLISHED";

  return (
    <AdminForm
      action={project ? saveProject.bind(null, project.slug) : createProject}
      submit={project ? (isPublished ? "Save" : "Save draft") : "Create draft"}
      leadsOn={project ? "slug" : true}
      buttons={
        project && (
          <button
            type="submit"
            name="intent"
            value={isPublished ? "unpublish" : "publish"}
            className={styles.second}
          >
            {isPublished ? "Turn back into a draft" : "Save and publish"}
          </button>
        )
      }
    >
      <Panel>
        {project && (
          <div className={styles.status}>
            <StatusBadge status={project.status} />
            {isPublished && (
              <TextLink href={`/projects/${project.slug}`} target="_blank" icon={<ArrowOut />}>
                See it on the site
              </TextLink>
            )}
          </div>
        )}
        <TextField name="title" label="Title" defaultValue={project?.title} maxLength={120} required />
        <TextField
          name="slug"
          label="Address"
          hint={
            project
              ? "The end of the address of its page. When it changes, links that were already shared stop working, and the drawings that were made for this project disappear."
              : "The end of the address of its page. Leave it empty to build it from the title."
          }
          defaultValue={project?.slug}
          maxLength={140}
          autoCapitalize="none"
          spellCheck={false}
        />
        <TextArea
          name="short_description"
          label="In one or two sentences"
          hint="On the start page, in search results and in link previews. Needed to publish."
          defaultValue={project?.short_description}
          maxLength={300}
          rows={2}
        />
      </Panel>

      <Panel
        title="Case study"
        text="An empty line starts a new paragraph, a dash and a space start a list item. **Two stars** make words bold, and `this sign` makes them code."
      >
        {CASE_STUDY.map(({ name, label, hint }) => (
          <TextArea key={name} name={name} label={label} hint={hint} defaultValue={project?.[name]} />
        ))}
      </Panel>

      <Panel title="Technologies" text="They come from your skills. One that is missing has to be added there first, so save this form before you go there.">
        {skillGroups
          .filter(({ skills }) => skills.length > 0)
          .map(({ id, name, skills }) => (
            <fieldset key={id} className={styles.group}>
              <legend>{name}</legend>
              {skills.map((skill) => (
                <label key={skill.id}>
                  <input
                    type="checkbox"
                    name="technologies"
                    value={skill.id}
                    defaultChecked={project?.technologies.includes(skill.id)}
                  />
                  {skill.name}
                </label>
              ))}
            </fieldset>
          ))}
        <FieldError name="technologies" />
      </Panel>

      <Panel title="Links and place">
        <TextField name="github_url" label="Code" type="url" inputMode="url" defaultValue={project?.github_url} placeholder="https://github.com/…" />
        <FieldRow>
          <TextField name="live_url" label="Live app" type="url" inputMode="url" defaultValue={project?.live_url} />
          <TextField name="api_docs_url" label="API documentation" type="url" inputMode="url" defaultValue={project?.api_docs_url} />
        </FieldRow>
        <TextField
          name="display_order"
          label="Position"
          hint="The smallest number comes first."
          type="number"
          min={0}
          defaultValue={project?.display_order ?? 0}
        />
        {isPublished && (
          <>
            {/* Without this, an empty box and a form without the box would look the same. */}
            <input type="hidden" name="can_feature" value="yes" />
            <CheckField
              name="is_featured"
              label="Featured"
              hint="Comes before all others on the start page."
              defaultChecked={project.is_featured}
            />
          </>
        )}
      </Panel>
    </AdminForm>
  );
}
