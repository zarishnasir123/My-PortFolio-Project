import Link from "next/link";
import type { ComponentProps } from "react";

export type SmartLinkProps = ComponentProps<"a"> & { href: string };

/**
 * A link inside this site changes the page without loading it anew. One that leads to another
 * site opens in a new tab, so that the story stays open where the visitor left it.
 */
export default function SmartLink({ href, children, ...rest }: SmartLinkProps) {
  if (href.startsWith("/")) {
    return (
      <Link href={href} {...rest}>
        {children}
      </Link>
    );
  }
  // An address of an email, for example.
  if (!/^https?:/.test(href)) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener" {...rest}>
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
