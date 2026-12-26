import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui/Button";
import { archive, markRead, unarchive } from "@/lib/admin/actions/messages";
import { dateAndTime } from "@/lib/format";
import type { AdminMessage } from "@/types/admin";

import ActionButton from "./ActionButton";
import styles from "./MessageSheet.module.css";
import Panel from "./Panel";
import StatusBadge from "./StatusBadge";

/** One whole message, and what can be done with it. */
export default function MessageSheet({ message }: { message: AdminMessage }) {
  const { id, name, email, subject, message: text, status, created_at } = message;
  const isArchived = status === "ARCHIVED";
  // Everything can be in an address, also the signs that end one in a link.
  const reply = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Re: ${subject}`)}`;

  return (
    <Panel title={subject}>
      <dl className={styles.facts}>
        <Fact name="From">
          {/* Apart, because a sign in the name could turn the address around. */}
          <bdi>{name}</bdi>, <bdi>{email}</bdi>
        </Fact>
        <Fact name="Sent">
          <time dateTime={created_at}>{dateAndTime(created_at)}</time>
        </Fact>
        <Fact name="Status">
          <StatusBadge status={status} />
        </Fact>
      </dl>
      <p className={styles.text} dir="auto">
        {text}
      </p>
      <div className={styles.actions}>
        {/* A mailbox in the browser gets a tab of its own, so that the dashboard stays open. */}
        <ButtonLink href={reply} target="_blank">
          Answer by email
        </ButtonLink>
        <ActionButton
          label="Mark as read"
          pending="One moment…"
          action={markRead.bind(null, id)}
          isDone={status !== "NEW"}
        />
        {/* One button for both ways, so that its answer and the focus stay after a click. */}
        <ActionButton
          label={isArchived ? "Unarchive" : "Archive"}
          pending="One moment…"
          action={(isArchived ? unarchive : archive).bind(null, id)}
        />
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
