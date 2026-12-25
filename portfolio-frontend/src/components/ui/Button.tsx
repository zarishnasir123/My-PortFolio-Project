import type { ComponentProps, ReactNode } from "react";

import { ArrowRight } from "./icons";
import SmartLink, { type SmartLinkProps } from "./SmartLink";
import styles from "./Button.module.css";

interface Extra {
  /** The sign in the circle at the end. */
  icon?: ReactNode;
}

/** The main thing to do. There is one of these in each part of the page. */
export function Button({ icon = <ArrowRight />, children, className, ...rest }: ComponentProps<"button"> & Extra) {
  return (
    <button type="button" className={join(styles.button, className)} {...rest}>
      {children}
      {icon}
    </button>
  );
}

/** The same as a link. */
export function ButtonLink({ icon = <ArrowRight />, children, className, ...rest }: SmartLinkProps & Extra) {
  return (
    <SmartLink className={join(styles.button, className)} {...rest}>
      {children}
      {icon}
    </SmartLink>
  );
}

/** A quieter link next to a button. The line below it is drawn anew when the mouse comes. */
export function TextLink({ icon, children, className, ...rest }: SmartLinkProps & Extra) {
  return (
    <SmartLink className={join(styles.link, className)} {...rest}>
      <span>{children}</span>
      {icon}
    </SmartLink>
  );
}

function join(own: string, extra?: string): string {
  return extra ? `${own} ${extra}` : own;
}
