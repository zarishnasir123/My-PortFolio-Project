import type { Metadata } from "next";

import AdminForm from "@/components/admin/AdminForm";
import AdminPage from "@/components/admin/AdminPage";
import ConfirmButton from "@/components/admin/ConfirmButton";
import EducationFields from "@/components/admin/EducationFields";
import Panel, { Fold } from "@/components/admin/Panel";
import { createEducation, deleteEducation, saveEducation } from "@/lib/admin/actions/education";
import { load } from "@/lib/admin/api";
import { nextPosition } from "@/lib/admin/form";
import { yearRange } from "@/lib/format";
import type { Education } from "@/types/api";

export const metadata: Metadata = { title: "Education" };

export default function EducationPage() {
  return (
    <AdminPage
      title="Education"
      text="Each entry is a book on the pile of your journey. The steps after it, such as your projects, are part of the site itself."
    >
      <Entries />
    </AdminPage>
  );
}

async function Entries() {
  const entries = await load<Education[]>("education/");

  return (
    <>
      {entries.length > 0 && (
        <Panel title="Your entries">
          <div>
            {entries.map((entry) => {
              const { id, degree, field_of_study, start_year, end_year } = entry;
              const name = `${degree} ${field_of_study}`;
              return (
                <Fold key={id} summary={`${name}, ${yearRange(start_year, end_year)}`}>
                  <AdminForm action={saveEducation.bind(null, id)}>
                    <EducationFields entry={entry} />
                  </AdminForm>
                  <div>
                    <ConfirmButton
                      label="Delete entry"
                      question={`Delete ${name}?`}
                      text="The entry is gone for good."
                      action={deleteEducation.bind(null, id)}
                    />
                  </div>
                </Fold>
              );
            })}
          </div>
        </Panel>
      )}
      <Panel title="New entry">
        <AdminForm action={createEducation} submit="Add entry" startsOver>
          <EducationFields entry={{ display_order: nextPosition(entries) }} />
        </AdminForm>
      </Panel>
    </>
  );
}
