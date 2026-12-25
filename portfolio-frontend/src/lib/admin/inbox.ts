import type { MessageStatus } from "../../types/admin.ts";

/** So many messages are on one page of the inbox. */
export const MESSAGES_PER_PAGE = 20;

/** The parts of the inbox. The first one shows everything. */
export const INBOX_PARTS: readonly { label: string; status?: MessageStatus }[] = [
  { label: "All" },
  { label: "New", status: "NEW" },
  { label: "Read", status: "READ" },
  { label: "Archived", status: "ARCHIVED" },
];

export interface InboxQuery {
  status?: MessageStatus;
  page: number;
}

/** Reads the address of the inbox. Somebody may have typed it, so everything can be in it. */
export function readInboxQuery(query: Record<string, string | string[] | undefined>): InboxQuery {
  const page = Number(query.page);
  return {
    status: INBOX_PARTS.find(({ status }) => status !== undefined && status === query.status)?.status,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** The other way round: the address that shows this part and this page. */
export function inboxAddress({ status, page }: InboxQuery): string {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (page > 1) query.set("page", String(page));
  return query.size > 0 ? `/admin/messages?${query}` : "/admin/messages";
}
