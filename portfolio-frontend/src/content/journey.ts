/**
 * The way from the first program to this site. The degree comes from the API and stands
 * before these steps. Django has no model for the steps themselves.
 */
export interface JourneyStep {
  title: string;
  text: string;
}

export const JOURNEY: readonly JourneyStep[] = [
  {
    title: "Python and Django foundations",
    text: "Programming fundamentals, the architecture of Django and backend development.",
  },
  {
    title: "Practical backend projects",
    text: "BookMark Management System, the first backend of my own, and after it BugNova.",
  },
  {
    title: "Advanced backend systems",
    text: "TrackPulse: event-driven communication with Kafka, concurrency and real-time tracking.",
  },
  {
    title: "Django REST Framework",
    text: "REST API architecture, serializers, ViewSets, permissions and API testing.",
  },
  {
    title: "This portfolio",
    text: "A Django REST Framework API with its own dashboard. My profile, projects, skills and education on this page come from it.",
  },
];
