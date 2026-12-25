"use client";

import Panel from "@/components/admin/Panel";
import { Button } from "@/components/ui/Button";
import { Replay } from "@/components/ui/icons";

/** Nearly always it is Django that did not answer. Next.js has already logged why. */
export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Panel
      title="Django did not answer"
      text="It may be waking up, which takes a few seconds. If this does not help, look at the log of the server."
    >
      <div>
        <Button icon={<Replay />} onClick={() => retry()}>
          Try again
        </Button>
      </div>
    </Panel>
  );
}
