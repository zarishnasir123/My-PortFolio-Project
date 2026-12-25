import type { Metadata } from "next";

import SiteFrame from "@/components/layout/SiteFrame";
import { ButtonLink, TextLink } from "@/components/ui/Button";
import Notice from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Page not found" };

/** For every address that does not exist. */
export default function NotFound() {
  return (
    <SiteFrame>
      <Notice
        status="404 Not Found"
        quiet="This request"
        strong="found nothing."
        text="The page may have moved, or the address has a typing mistake in it."
      >
        <ButtonLink href="/">Go to the start</ButtonLink>
        <TextLink href="/#projects">See the projects</TextLink>
      </Notice>
    </SiteFrame>
  );
}
