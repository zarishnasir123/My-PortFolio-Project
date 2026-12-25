import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { template: "%s | Dashboard", default: "Dashboard" },
  robots: { index: false, follow: false },
};

/** Without the loader, the navigation and the footer of the public pages. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
