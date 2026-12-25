import type { MessageStatus, ProjectStatus } from "@/types/admin";

import styles from "./StatusBadge.module.css";

const LABELS: Record<ProjectStatus | MessageStatus, string> = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  NEW: "New",
  READ: "Read",
  ARCHIVED: "Archived",
};

export default function StatusBadge({ status }: { status: ProjectStatus | MessageStatus }) {
  return (
    <span className={styles.badge} data-status={status}>
      {LABELS[status]}
    </span>
  );
}
