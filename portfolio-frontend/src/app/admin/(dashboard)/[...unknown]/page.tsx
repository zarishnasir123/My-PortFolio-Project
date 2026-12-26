import { notFound } from "next/navigation";

/**
 * Every address of the dashboard that does not exist. Without this file the public page for it
 * would come. Its links lead to the site without loading it anew, so the rules of the dashboard
 * would stay (see next.config.ts), and they stop the contact form.
 */
export default function UnknownPage() {
  notFound();
}
