import { Suspense, type ReactNode } from "react";

import { getProfile } from "@/lib/api/profile";

import Entrance from "./Entrance";
import Loader from "./Loader";
import PreviewNote from "./PreviewNote";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";

/** What every public page has around it: the loader, the navigation and the footer. */
export default async function SiteFrame({ children }: { children: ReactNode }) {
  const profile = await getProfile();

  return (
    <>
      <Suspense>
        <Entrance />
      </Suspense>
      <div data-loader>
        <Loader />
      </div>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <SiteHeader profile={profile} />
      <main id="content">{children}</main>
      <SiteFooter profile={profile} />
      {process.env.NODE_ENV === "development" && (
        <Suspense>
          <PreviewNote />
        </Suspense>
      )}
    </>
  );
}
