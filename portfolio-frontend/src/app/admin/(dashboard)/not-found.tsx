import Panel from "@/components/admin/Panel";
import { TextLink } from "@/components/ui/Button";

export default function DashboardNotFound() {
  return (
    <Panel title="Not found" text="It was deleted, or it has a new address.">
      <div>
        <TextLink href="/admin">Back to the overview</TextLink>
      </div>
    </Panel>
  );
}
