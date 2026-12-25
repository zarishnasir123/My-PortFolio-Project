"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** The curtain, the avatar and the bar at the top are done long before this. */
const ENTRANCE_MS = 6000;

/**
 * Notes on <html> that the entrance has been played.
 *
 * Next.js keeps a page that a visitor leaves, hidden, for the way back. A browser plays
 * the CSS animations of a hidden page again when it is shown, so without this note
 * everything would wait once more for a curtain that is long gone.
 */
export default function Entrance() {
  const pathname = usePathname();
  const firstPage = useRef(pathname);

  useEffect(() => {
    const finish = () => {
      document.documentElement.dataset.entered = "";
    };
    if (pathname !== firstPage.current) finish();
    const timer = window.setTimeout(finish, ENTRANCE_MS);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
