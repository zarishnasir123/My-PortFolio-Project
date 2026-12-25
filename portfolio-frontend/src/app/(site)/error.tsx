"use client";

import { Button, TextLink } from "@/components/ui/Button";
import { Replay } from "@/components/ui/icons";
import Notice from "@/components/ui/Notice";

/** Shown in place of a page that could not be made. Next.js has already logged why. */
export default function SiteError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Notice
      status="500 Internal Server Error"
      quiet="Something went wrong"
      strong="on my side."
      text="The server that has the content may be starting up. That takes a few seconds, so please try again."
    >
      <Button icon={<Replay />} onClick={() => retry()}>
        Try again
      </Button>
      <TextLink href="/">Go to the start</TextLink>
    </Notice>
  );
}
