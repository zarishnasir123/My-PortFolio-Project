import { ButtonLink, TextLink } from "@/components/ui/Button";
import Notice from "@/components/ui/Notice";

/** The layout around it is there already, so this one is only the content. */
export default function ProjectNotFound() {
  return (
    <Notice
      status="404 Not Found"
      quiet="There is no project"
      strong="at this address."
      text="It may have a new name, or it is not published yet."
    >
      <ButtonLink href="/#projects">See the projects</ButtonLink>
      <TextLink href="/">Go to the start</TextLink>
    </Notice>
  );
}
