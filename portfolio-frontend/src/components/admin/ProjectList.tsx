import Link from "next/link";

import type { AdminProjectRow } from "@/types/admin";

import styles from "./List.module.css";
import StatusBadge from "./StatusBadge";

export default function ProjectList({ projects }: { projects: AdminProjectRow[] }) {
  return (
    <ul className={styles.list}>
      {projects.map(({ id, slug, title, status, is_featured, display_order }) => (
        <li key={id}>
          <Link href={`/admin/projects/${slug}`} className={styles.row}>
            <span className={styles.title}>{title}</span>
            <span className={styles.detail}>
              {is_featured ? "Featured, position" : "Position"} {display_order}
            </span>
            <StatusBadge status={status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
