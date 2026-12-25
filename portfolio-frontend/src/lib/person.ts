import type { Profile } from "@/types/api";

import { SITE_URL } from "./site";

/** The owner of the site in the words of schema.org. */
export function person(profile: Profile) {
  return {
    "@type": "Person",
    name: profile.full_name,
    jobTitle: profile.professional_title,
    description: profile.short_bio,
    url: SITE_URL.href,
    sameAs: [profile.github_url, profile.linkedin_url].filter(Boolean),
  };
}
