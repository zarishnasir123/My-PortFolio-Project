import type { Metadata } from "next";

import AdminPage from "@/components/admin/AdminPage";
import Inbox from "@/components/admin/Inbox";
import { load } from "@/lib/admin/api";
import { MESSAGES_PER_PAGE, readInboxQuery } from "@/lib/admin/inbox";
import type { AdminMessageRow } from "@/types/admin";
import type { Page } from "@/types/api";

export const metadata: Metadata = { title: "Messages" };

type Props = PageProps<"/admin/messages">;

export default function MessagesPage({ searchParams }: Props) {
  return (
    <AdminPage title="Messages" text="What visitors write in the contact form. You answer from your own mailbox.">
      <Messages searchParams={searchParams} />
    </AdminPage>
  );
}

async function Messages({ searchParams }: Pick<Props, "searchParams">) {
  const { status, page } = readInboxQuery(await searchParams);
  const query = new URLSearchParams({ page: String(page), page_size: String(MESSAGES_PER_PAGE) });
  if (status) query.set("status", status);

  return <Inbox messages={await load<Page<AdminMessageRow>>(`messages/?${query}`)} status={status} page={page} />;
}
