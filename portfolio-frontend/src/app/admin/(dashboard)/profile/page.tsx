import type { Metadata } from "next";

import AdminPage from "@/components/admin/AdminPage";
import ProfileForm from "@/components/admin/ProfileForm";
import ProfilePhoto from "@/components/admin/ProfilePhoto";
import { load } from "@/lib/admin/api";
import type { Profile } from "@/types/api";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <AdminPage title="Profile" text="Who you are, in the words that visitors read.">
      <Profile />
    </AdminPage>
  );
}

async function Profile() {
  const profile = await load<Profile>("profile/");

  return (
    <>
      <ProfileForm profile={profile} />
      <ProfilePhoto url={profile.photo_url} />
    </>
  );
}
