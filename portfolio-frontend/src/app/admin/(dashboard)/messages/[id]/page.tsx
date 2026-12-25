import type { Metadata } from "next";

import AdminPage from "@/components/admin/AdminPage";
import MessageSheet from "@/components/admin/MessageSheet";
import { load, segment } from "@/lib/admin/api";
import type { AdminMessage } from "@/types/admin";

export const metadata: Metadata = { title: "Message" };

type Props = PageProps<"/admin/messages/[id]">;

export default function MessagePage({ params }: Props) {
  return (
    <AdminPage title="Message" back={{ href: "/admin/messages", label: "Messages" }}>
      <Message params={params} />
    </AdminPage>
  );
}

async function Message({ params }: Pick<Props, "params">) {
  const { id } = await params;
  return <MessageSheet message={await load<AdminMessage>(`messages/${segment(id)}/`)} />;
}
