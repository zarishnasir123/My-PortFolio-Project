import type { Metadata } from "next";

import Panel from "@/components/admin/Panel";
import { TextLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Not found" };

export default function DashboardNotFound() {
  return (
    <Panel title="Not found" text="It was deleted, or it has a new address.">
      <div>
        <TextLink href="/admin">Back to the overview</TextLink>
      </div>
    </Panel>
  );
}
