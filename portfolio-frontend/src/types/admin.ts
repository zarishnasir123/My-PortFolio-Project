/**
 * What the administrator's part of the Django API sends, under /api/v1/admin/. The
 * public shapes are in api.ts.
 */

export interface Tokens {
  access: string;
  refresh: string;
}

export type ProjectStatus = "DRAFT" | "PUBLISHED";

/** One row of GET /api/v1/admin/projects/ */
export interface AdminProjectRow {
  id: number;
  title: string;
  slug: string;
  status: ProjectStatus;
  is_featured: boolean;
  display_order: number;
  published_at: string | null;
  updated_at: string;
}

export interface AdminProjectImage {
  id: number;
  url: string;
  caption: string;
  alt_text: string;
  display_order: number;
}

/** GET /api/v1/admin/projects/{slug}/ */
export interface AdminProject extends AdminProjectRow {
  short_description: string;
  full_description: string;
  problem_statement: string;
  solution: string;
  architecture: string;
  key_features: string;
  technical_challenges: string;
  personal_contributions: string;
  /** Ids of skills. */
  technologies: number[];
  images: AdminProjectImage[];
  github_url: string;
  live_url: string;
  api_docs_url: string;
  created_at: string;
}

/** One item of GET /api/v1/admin/skill-categories/ */
export interface AdminSkillCategory {
  id: number;
  name: string;
  display_order: number;
}

/** One item of GET /api/v1/admin/skills/ */
export interface AdminSkill {
  id: number;
  category: number;
  name: string;
  description: string;
  display_order: number;
}

export type MessageStatus = "NEW" | "READ" | "ARCHIVED";

/** One row of GET /api/v1/admin/messages/ */
export interface AdminMessageRow {
  id: number;
  name: string;
  email: string;
  subject: string;
  status: MessageStatus;
  created_at: string;
}

/** GET /api/v1/admin/messages/{id}/ */
export interface AdminMessage extends AdminMessageRow {
  message: string;
  read_at: string | null;
  archived_at: string | null;
}
