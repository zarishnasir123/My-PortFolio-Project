"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * Next.js keeps a page that was left, hidden, for the way back. A dialog that is still open in
 * it would lock the page that comes next, so it closes together with its page.
 */
export function useCloseOnLeave(dialog: RefObject<HTMLDialogElement | null>): void {
  useLayoutEffect(() => {
    const element = dialog.current;
    return () => element?.close();
  }, [dialog]);
}
