import Link from "next/link";

import { ArrowLeft, ArrowRight } from "@/components/ui/icons";
import { INBOX_PARTS, MESSAGES_PER_PAGE, inboxAddress, type InboxQuery } from "@/lib/admin/inbox";
import type { AdminMessageRow } from "@/types/admin";
import type { Page } from "@/types/api";

import styles from "./Inbox.module.css";
import MessageList from "./MessageList";

export interface InboxProps extends InboxQuery {
  messages: Page<AdminMessageRow>;
}

/** One page of messages, with the ways to the other parts of the inbox. */
export default function Inbox({ messages, status, page }: InboxProps) {
  const pages = Math.ceil(messages.count / MESSAGES_PER_PAGE);

  return (
    <div className={styles.inbox}>
      <nav aria-label="Parts of the inbox">
        <ul className={styles.parts}>
          {INBOX_PARTS.map((part) => (
            <li key={part.label}>
              <Link
                href={inboxAddress({ status: part.status, page: 1 })}
                aria-current={part.status === status ? "page" : undefined}
              >
                {part.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {messages.results.length > 0 ? (
        <MessageList messages={messages.results} />
      ) : (
        <p className={styles.empty}>Nothing here.</p>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className={styles.pages}>
          {page > 1 && (
            <Link href={inboxAddress({ status, page: page - 1 })}>
              <ArrowLeft />
              Newer
            </Link>
          )}
          <p>
            Page {page} of {pages}
          </p>
          {page < pages && (
            <Link href={inboxAddress({ status, page: page + 1 })}>
              Older
              <ArrowRight />
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
