import Link from "next/link";
import type { ComponentProps } from "react";

export type SmartLinkProps = ComponentProps<"a"> & { href: string };

/** A link inside this site changes the page without loading it anew. All others are plain links. */
export default function SmartLink({ href, ...rest }: SmartLinkProps) {
  return href.startsWith("/") ? <Link href={href} {...rest} /> : <a href={href} {...rest} />;
}
