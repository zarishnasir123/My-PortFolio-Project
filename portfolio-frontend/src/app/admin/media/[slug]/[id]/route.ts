import { unstable_rethrow } from "next/navigation";

import { adminSend, segment } from "@/lib/admin/api";
import { ApiError } from "@/lib/api/client";

/**
 * A screenshot for the dashboard. Django shows the pictures of a draft only to the
 * administrator, and a browser cannot send the token along with an <img>. So this server
 * fetches the picture and hands it on.
 */
export async function GET(_: Request, { params }: RouteContext<"/admin/media/[slug]/[id]">) {
  const { slug, id } = await params;

  try {
    const picture = await adminSend(`projects/${segment(slug)}/images/${segment(id)}/`);
    return new Response(picture.body, {
      headers: {
        "Content-Type": picture.headers.get("Content-Type") ?? "application/octet-stream",
        // A picture never changes under its id, but nobody except this browser may keep it.
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    // notFound() has to get through.
    unstable_rethrow(error);
    return new Response(null, { status: error instanceof ApiError ? error.status : 401 });
  }
}
