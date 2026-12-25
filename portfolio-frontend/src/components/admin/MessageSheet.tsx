import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui/Button";
import { archive, markRead } from "@/lib/admin/actions/messages";
import { dateAndTime } from "@/lib/format";
import type { AdminMessage } from "@/types/admin";

import ActionButton from "./ActionButton";
import styles from "./MessageSheet.module.css";
import Panel from "./Panel";
import StatusBadge from "./StatusBadge";

/** One whole message, and what can be done with it. */
export default function MessageSheet({ message }: { message: AdminMessage }) {
  const { id, name, email, subject, message: text, status, created_at } = message;
  // Everything can be in an address, also the signs that end one in a link.
  const reply = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Re: ${subject}`)}`;

  return (
    <Panel title={subject}>
      <dl className={styles.facts}>
        <Fact name="From">
          {name}, {email}
        </Fact>
        <Fact name="Sent">
          <time dateTime={created_at}>{dateAndTime(created_at)}</time>
        </Fact>
        <Fact name="Status">
          <StatusBadge status={status} />
        </Fact>
      </dl>
      <p className={styles.text}>{text}</p>
      <div className={styles.actions}>
        <ButtonLink href={reply}>Answer by email</ButtonLink>
        {status === "NEW" && (
          <ActionButton label="Mark as read" pending="One moment…" action={markRead.bind(null, id)} />
        )}
        {status !== "ARCHIVED" && (
          <ActionButton label="Archive" pending="One moment…" action={archive.bind(null, id)} />
        )}
      </div>
    </Panel>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
