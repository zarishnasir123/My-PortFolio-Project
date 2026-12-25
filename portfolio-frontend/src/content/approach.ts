/** How a project comes about, in five steps. Django has no model for this. */
export interface ApproachStep {
  title: string;
  text: string;
}

export const APPROACH: readonly ApproachStep[] = [
  {
    title: "Understand",
    text: "Business requirements and user workflows come before the first line of code.",
  },
  {
    title: "Design",
    text: "Architecture, database schema and API contracts, written down first.",
  },
  {
    title: "Implement",
    text: "Business logic, permissions and integrations, each in its own layer.",
  },
  {
    title: "Validate",
    text: "Tests for the normal case, the edge cases and two people at the same moment.",
  },
  {
    title: "Deliver",
    text: "Documentation, deployment and code that is easy to change later.",
  },
];
