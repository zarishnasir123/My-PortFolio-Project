/**
 * What the public Django API sends.
 *
 * The names are the ones in the serializers: apps/profile/serializers.py,
 * apps/projects/serializers.py and apps/skills/serializers.py. Every text can be
 * empty, because Django stores an empty string and not null.
 */

/** GET /api/v1/profile/ */
export interface Profile {
  full_name: string;
  professional_title: string;
  short_bio: string;
  introduction: string;
  email: string;
  location: string;
  github_url: string;
  linkedin_url: string;
  open_to_work: boolean;
  photo_url: string | null;
}

export interface Technology {
  id: number;
  name: string;
}

export interface ProjectImage {
  url: string;
  caption: string;
  alt_text: string;
}

/** One item of GET /api/v1/projects/ and of GET /api/v1/projects/featured/ */
export interface ProjectCard {
  title: string;
  slug: string;
  short_description: string;
  cover_image: ProjectImage | null;
  technologies: Technology[];
  github_url: string;
  live_url: string;
  published_at: string | null;
}

/** GET /api/v1/projects/{slug}/. The long texts use the marks that RichText knows. */
export interface ProjectDetail extends ProjectCard {
  full_description: string;
  problem_statement: string;
  solution: string;
  architecture: string;
  key_features: string;
  technical_challenges: string;
  personal_contributions: string;
  api_docs_url: string;
  images: ProjectImage[];
}

export interface Skill {
  id: number;
  name: string;
  description: string;
}

/** One item of GET /api/v1/skills/ */
export interface SkillGroup {
  id: number;
  name: string;
  skills: Skill[];
}

/** One item of GET /api/v1/education/ */
export interface Education {
  id: number;
  institution: string;
  degree: string;
  field_of_study: string;
  start_year: number;
  end_year: number;
  /** Django sends decimal numbers as text, so that nothing gets rounded. */
  cgpa: string | null;
  cgpa_scale: string;
  description: string;
  display_order: number;
}

/** A list that comes in pages, for example GET /api/v1/projects/ */
export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** What POST /api/v1/contact/ takes. */
export interface ContactMessage {
  name: string;
  email: string;
  subject: string;
  message: string;
}
