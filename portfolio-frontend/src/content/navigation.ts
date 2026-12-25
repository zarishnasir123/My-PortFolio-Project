/** The sections of the landing page that the navigation leads to, from top to bottom. */
export const SECTIONS = [
  { id: "home", label: "Home" },
  { id: "about", label: "About" },
  { id: "projects", label: "Projects" },
  { id: "skills", label: "Skills" },
  { id: "contact", label: "Contact" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** All sections of the landing page, from top to bottom. Two of them have no link of their own. */
export const PAGE_ORDER = [
  "home",
  "about",
  "projects",
  "skills",
  "journey",
  "approach",
  "contact",
] as const;

/** The address of a section. It works on every page, not only on the landing page. */
export function sectionHref(id: SectionId): string {
  return id === "home" ? "/" : `/#${id}`;
}
