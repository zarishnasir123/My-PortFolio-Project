import type { Profile, SkillGroup } from "@/types/api";

/**
 * What the site shows when it is built while the Django API does not answer.
 *
 * The real content comes from the API. As soon as it answers again, the next page is
 * made from it. The email address is left out on purpose: this file is public.
 */
export const FALLBACK: { profile: Profile; skillGroups: SkillGroup[] } = {
  profile: {
    full_name: "Zarish Nasir",
    professional_title: "Backend Engineer",
    short_bio:
      "Backend engineer from Gujranwala, Pakistan. I build the part of an app that nobody sees: APIs, data and events, with Python, Django, PostgreSQL and Apache Kafka.",
    introduction: "",
    email: "",
    location: "",
    github_url: "https://github.com/zarishnasir123",
    linkedin_url: "https://www.linkedin.com/in/zarish-nasir-43160a430",
    open_to_work: false,
    photo_url: null,
  },
  skillGroups: [
    { id: 1, name: "Languages", skills: [{ id: 1, name: "Python", description: "" }] },
    { id: 2, name: "Backend", skills: [{ id: 2, name: "Django", description: "" }] },
    { id: 3, name: "Database", skills: [{ id: 3, name: "PostgreSQL", description: "" }] },
    { id: 4, name: "Messaging", skills: [{ id: 4, name: "Apache Kafka", description: "" }] },
  ],
};
