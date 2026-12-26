/**
 * The way of one request through a system, project by project.
 *
 * Django has no field for this, so it lives here, with the slug of the project as the
 * key. Every step was checked against the repository of the project: its design
 * documents, its README and, where those were not clear, its code. A project without an
 * entry works too, its page then has no drawing.
 */
export interface System {
  /** What travels through the system, for the heading "The journey of …". */
  traveller: string;
  /** The parts of the system, from top to bottom. */
  lanes: readonly string[];
  /** The way of the request. "lane" is the position in the list above, from 0. */
  steps: readonly SystemStep[];
}

export interface SystemStep {
  lane: number;
  text: string;
}

export const SYSTEMS: Readonly<Record<string, System>> = {
  trackpulse: {
    traveller: "one order",
    lanes: ["Customer", "Django API", "PostgreSQL", "Dispatch worker", "Rider", "Kafka"],
    steps: [
      { lane: 0, text: "The customer sends a pickup and a drop-off." },
      { lane: 1, text: "Django checks that both are inside the service area and that a road connects them." },
      {
        lane: 2,
        text: "Order, dispatch job and event are saved in one transaction, so none of them can get lost.",
      },
      {
        lane: 3,
        text: "A worker picks up the job. It searches for free riders in rings of 3, 6 and 10 km and compares drive times.",
      },
      {
        lane: 2,
        text: "It reserves the best rider. Row locks and a constraint keep that rider from being booked twice.",
      },
      { lane: 4, text: "The rider has 30 seconds to answer. Without an answer, the next one is asked." },
      {
        lane: 5,
        text: "On the way, the rider’s app sends its position every 3 seconds. It travels through Kafka.",
      },
      { lane: 0, text: "A consumer pushes each new position to the customer’s map over a WebSocket." },
    ],
  },
  bugnova: {
    traveller: "one bug fix",
    lanes: ["Developer", "View", "Service", "PostgreSQL", "QA", "Lead"],
    steps: [
      { lane: 0, text: "The developer who is assigned to the bug submits a fix." },
      { lane: 1, text: "The view parses and validates the request. It decides nothing itself." },
      {
        lane: 2,
        text: "Inside a transaction, the service locks the row of the bug and checks role and status under the lock.",
      },
      {
        lane: 3,
        text: "The bug becomes READY_FOR_QA. The audit event is saved in the same transaction.",
      },
      {
        lane: 4,
        text: "Somebody else has to verify the fix. A decision about an older attempt is answered with 409.",
      },
      {
        lane: 5,
        text: "When the Lead approves the release, all of its bugs are checked again. One open bug is enough for a 409.",
      },
    ],
  },
  "bookmark-management-system": {
    traveller: "one link",
    lanes: ["Browser or API", "Views", "Service", "SQLite", "Everyone else"],
    steps: [
      { lane: 0, text: "A link is saved with a form in the browser, or as JSON with a Bearer token." },
      { lane: 1, text: "Pages and API have views of their own. Both call the same service." },
      { lane: 2, text: "The rules for validation and ownership live here, in one place." },
      {
        lane: 3,
        text: "Bookmark and tags are written in one transaction. The database checks title and URL as well.",
      },
      {
        lane: 4,
        text: "Shared by its owner, the link appears on the public Explore page. If not, everyone else gets a 404.",
      },
    ],
  },
  lawflow: {
    traveller: "one payment",
    lanes: ["Client", "Express API", "Safepay sandbox", "PostgreSQL", "Lawyer"],
    steps: [
      { lane: 0, text: "A client pays one installment of the lawyer’s fee." },
      { lane: 1, text: "The API checks the login and the role. Only a client can start a payment." },
      { lane: 2, text: "The client pays on the page of Safepay. It is a sandbox, so no real money moves." },
      {
        lane: 1,
        text: "The server asks Safepay itself whether the payment went through. A browser cannot fake that answer.",
      },
      {
        lane: 3,
        text: "Payment, commission and receipt are saved under a row lock. A second confirmation changes nothing.",
      },
      { lane: 4, text: "After the commit, the lawyer gets a notification." },
    ],
  },
};
