import type { Metadata } from "next";

import ActionButton from "@/components/admin/ActionButton";
import AdminPage from "@/components/admin/AdminPage";
import MessageList from "@/components/admin/MessageList";
import Panel from "@/components/admin/Panel";
import ProjectList from "@/components/admin/ProjectList";
import { ButtonLink, TextLink } from "@/components/ui/Button";
import { updateSite } from "@/lib/admin/actions/site";
import { load } from "@/lib/admin/api";
import { count } from "@/lib/format";
import type { AdminMessageRow, AdminProjectRow } from "@/types/admin";
import type { Page } from "@/types/api";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <AdminPage title="Overview" action={<ButtonLink href="/admin/projects/new">New project</ButtonLink>}>
      <Overview />
    </AdminPage>
  );
}

async function Overview() {
  const [messages, projects] = await Promise.all([
    load<Page<AdminMessageRow>>("messages/?status=NEW&page_size=5"),
    load<Page<AdminProjectRow>>("projects/?page_size=50"),
  ]);
  const drafts = projects.results.filter(({ status }) => status === "DRAFT");
  const published = projects.count - drafts.length;

  return (
    <>
      <Panel
        title={messages.count > 0 ? count(messages.count, "new message") : "No new messages"}
        text={messages.count > 0 ? undefined : "What visitors write in the contact form arrives here."}
      >
        {messages.count > 0 && <MessageList messages={messages.results} />}
        <div>
          <TextLink href="/admin/messages">All messages</TextLink>
        </div>
      </Panel>

      <Panel
        title={published > 0 ? `${count(published, "project")} on the site` : "No project is on the site yet"}
        text={
          drafts.length > 0
            ? `${count(drafts.length, "draft")} only you can see. Open one to publish it.`
            : undefined
        }
      >
        {drafts.length > 0 && <ProjectList projects={drafts} />}
        <div>
          <TextLink href="/admin/projects">All projects</TextLink>
        </div>
      </Panel>

      <Panel
        title="The public site"
        text="What you change here is on the site at once. After a change in Django admin, bring it up to date with this button, or wait an hour."
      >
        <ActionButton label="Bring it up to date" pending="One moment…" action={updateSite} />
      </Panel>
    </>
  );
}
