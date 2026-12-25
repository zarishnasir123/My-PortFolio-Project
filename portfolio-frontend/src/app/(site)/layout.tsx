import SiteFrame from "@/components/layout/SiteFrame";

/** The pages for visitors. The dashboard in admin has a layout of its own. */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return <SiteFrame>{children}</SiteFrame>;
}
