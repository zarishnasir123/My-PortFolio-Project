import { SYSTEMS } from "@/content/systems";
import { getProfile } from "@/lib/api/profile";
import { getSkillGroups } from "@/lib/api/skills";
import { nameList } from "@/lib/format";
import { SHARE_IMAGE_SIZE, shareImage } from "@/lib/share-image";

export const alt = "The name of the owner of this portfolio and what they do";
export const size = SHARE_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image() {
  const [profile, groups] = await Promise.all([getProfile(), getSkillGroups()]);

  return shareImage({
    label: profile.professional_title,
    title: profile.full_name,
    text: "I build what happens after you press the button.",
    note: nameList(groups.flatMap(({ skills }) => skills), 6),
    system: SYSTEMS.trackpulse,
  });
}
