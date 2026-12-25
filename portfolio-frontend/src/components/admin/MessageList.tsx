import Link from "next/link";

import { dateAndTime } from "@/lib/format";
import type { AdminMessageRow } from "@/types/admin";

import styles from "./List.module.css";
import StatusBadge from "./StatusBadge";

export default function MessageList({ messages }: { messages: AdminMessageRow[] }) {
  return (
    <ul className={styles.list}>
      {messages.map(({ id, name, subject, status, created_at }) => (
        <li key={id}>
          <Link href={`/admin/messages/${id}`} className={styles.row}>
            <span className={styles.title}>{subject}</span>
            <span className={styles.detail}>
              {name}, <time dateTime={created_at}>{dateAndTime(created_at)}</time>
            </span>
            <StatusBadge status={status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
