import type { ProjectImage } from "@/types/api";

import bookmarkDashboard from "./preview/bookmark-dashboard.webp";
import bookmarkExplore from "./preview/bookmark-explore.webp";
import bugnovaAnalytics from "./preview/bugnova-analytics.webp";
import bugnovaOverview from "./preview/bugnova-overview.webp";
import trackpulseAnalytics from "./preview/trackpulse-analytics.webp";
import trackpulseCommandCenter from "./preview/trackpulse-command-center.webp";
import trackpulseLiveFleet from "./preview/trackpulse-live-fleet.webp";
import trackpulseLiveTracking from "./preview/trackpulse-live-tracking.webp";

/**
 * The pictures of the example content, by the slug of their project. The first one is the
 * cover, as in the API. They come from the READMEs of the projects.
 */
export const PREVIEW_IMAGES: Readonly<Record<string, ProjectImage[]>> = {
  trackpulse: [
    {
      url: trackpulseLiveTracking.src,
      alt_text: "A satellite map of Gujranwala with the route of a rider, and the steps of the order beside it",
      caption: "The customer follows the rider live",
    },
    {
      url: trackpulseCommandCenter.src,
      alt_text: "The dispatcher's dashboard with the numbers of today, a map and the orders that need help",
      caption: "The command center of the dispatchers",
    },
    {
      url: trackpulseLiveFleet.src,
      alt_text: "A satellite map with one rider on it, and a list of the riders who are on the way",
      caption: "Every rider on one map",
    },
    {
      url: trackpulseAnalytics.src,
      alt_text: "Charts of the orders per day, their results, and the hours in which they come in",
      caption: "Analytics, counted from the delivery events in Kafka",
    },
  ],
  bugnova: [
    {
      url: bugnovaOverview.src,
      alt_text: "The overview of a project with charts of its open bugs, their status and their severity",
      caption: "The overview of a project",
    },
    {
      url: bugnovaAnalytics.src,
      alt_text: "Charts of open bugs over time, daily reports and passed QA checks",
      caption: "Trends over 90 days",
    },
  ],
  "bookmark-management-system": [
    {
      url: bookmarkDashboard.src,
      alt_text: "A dashboard with the number of bookmarks, categories and tags, and the latest bookmarks",
      caption: "The dashboard of a user",
    },
    {
      url: bookmarkExplore.src,
      alt_text: "A public page with a search field and six shared bookmarks",
      caption: "Explore: what users share with everyone",
    },
  ],
};
