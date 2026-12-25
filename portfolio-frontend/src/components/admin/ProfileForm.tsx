import { saveProfile } from "@/lib/admin/actions/profile";
import type { Profile } from "@/types/api";

import AdminForm from "./AdminForm";
import { FieldRow, TextArea, TextField } from "./Field";
import Panel from "./Panel";

export default function ProfileForm({ profile }: { profile: Profile }) {
  return (
    <AdminForm action={saveProfile}>
      <Panel title="On the start page">
        <FieldRow>
          <TextField name="full_name" label="Name" defaultValue={profile.full_name} maxLength={100} required />
          <TextField
            name="professional_title"
            label="Title"
            defaultValue={profile.professional_title}
            maxLength={100}
            required
          />
        </FieldRow>
        <TextField name="location" label="Location" defaultValue={profile.location} maxLength={100} />
        <TextArea
          name="introduction"
          label="About you"
          hint="It lights up word by word while a visitor scrolls. An empty line starts a new paragraph."
          defaultValue={profile.introduction}
          rows={6}
        />
      </Panel>

      <Panel title="In search results and link previews">
        <TextArea
          name="short_bio"
          label="In one or two sentences"
          defaultValue={profile.short_bio}
          maxLength={300}
          rows={2}
        />
      </Panel>

      <Panel title="Where people find you">
        <FieldRow>
          <TextField name="github_url" label="GitHub" type="url" inputMode="url" defaultValue={profile.github_url} />
          <TextField name="linkedin_url" label="LinkedIn" type="url" inputMode="url" defaultValue={profile.linkedin_url} />
        </FieldRow>
        <TextField
          name="email"
          label="Email"
          hint="Everybody can see it. When it is empty, people write through the contact form."
          type="email"
          defaultValue={profile.email}
        />
      </Panel>
    </AdminForm>
  );
}
