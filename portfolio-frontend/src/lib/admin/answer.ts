import { unstable_rethrow } from "next/navigation";

import { failed, type FormState } from "./form";

/**
 * Waits for an action and always gives an answer. Without a connection the action fails with
 * an error, and the error page would take the place of the form and of everything in it.
 */
export async function answerOf(action: Promise<FormState>): Promise<FormState> {
  try {
    return await action;
  } catch (error) {
    // redirect() works with an error of its own, which has to get through.
    unstable_rethrow(error);
    return failed(
      "There was no answer, so this may not have worked. Check your connection and try again. If that does not help, copy your text and load the page anew.",
    );
  }
}
