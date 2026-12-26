/**
 * A sentence for each group of skills, by its name in Django. While the story plays, the
 * laptop is open and shows the layer that the sentence is about. A group without one works
 * as well.
 */
export const LAYERS: Readonly<Record<string, string | undefined>> = {
  Languages: "Here an idea turns into something that runs, line by line.",
  Backend: "Here a request becomes a decision: who is asking, what is allowed, and what happens next.",
  Database: "Here the data stays right, even when two people change it at the same moment.",
  Messaging: "Here one part of a system tells the others what has just happened.",
  Testing: "Here I try to break my own work before anybody else can.",
  Tools: "Here the work gets written down, shared and kept in order.",
};
