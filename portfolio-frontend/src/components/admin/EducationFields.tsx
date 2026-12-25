import type { Education } from "@/types/api";

import { FieldRow, TextArea, TextField } from "./Field";

/** The fields of one entry. For a new one only its position is known. */
export default function EducationFields({ entry }: { entry: Partial<Education> }) {
  return (
    <>
      <FieldRow>
        <TextField name="degree" label="Degree" hint="Short, for example BS." defaultValue={entry.degree} maxLength={100} required />
        <TextField
          name="field_of_study"
          label="Subject"
          hint="For example Software Engineering."
          defaultValue={entry.field_of_study}
          maxLength={100}
          required
        />
      </FieldRow>
      <TextField name="institution" label="University" defaultValue={entry.institution} maxLength={150} required />
      <FieldRow>
        <TextField name="start_year" label="From" type="number" min={1900} defaultValue={entry.start_year} required />
        <TextField name="end_year" label="Until" type="number" min={1900} defaultValue={entry.end_year} required />
      </FieldRow>
      <TextArea
        name="description"
        label="One sentence more"
        hint="Below the degree. It may stay empty."
        defaultValue={entry.description}
        rows={2}
      />
      <FieldRow>
        <TextField
          name="cgpa"
          label="Grade"
          hint="The page does not show it, but the public API sends it. It may stay empty."
          inputMode="decimal"
          defaultValue={entry.cgpa ?? ""}
        />
        <TextField name="cgpa_scale" label="Best possible grade" inputMode="decimal" defaultValue={entry.cgpa_scale ?? "4.00"} />
      </FieldRow>
      <TextField
        name="display_order"
        label="Position"
        hint="The smallest number comes first."
        type="number"
        min={0}
        defaultValue={entry.display_order}
      />
    </>
  );
}
