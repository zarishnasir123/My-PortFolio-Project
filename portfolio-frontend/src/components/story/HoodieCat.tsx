"use client";

import { useSyncExternalStore } from "react";

import { catAnswer, catButton, catPets } from "@/lib/story/signals";

import styles from "./HoodieCat.module.css";

/**
 * The cat on her hoodie is a part of the 3D scene, and nobody can press that. So this button
 * lies over it, without a look of its own. The scene moves it along with her: see
 * stage/hoodie.ts.
 */
export default function HoodieCat() {
  const answer = useSyncExternalStore(catAnswer.subscribe, catAnswer.get, () => null);

  return (
    <div ref={attach} className={styles.cat}>
      <button
        type="button"
        aria-label="Pet the cat on my hoodie"
        className={styles.button}
        onClick={() => catPets.set(catPets.get() + 1)}
      />
      {/* What everybody else sees. */}
      <p role="status" className="visually-hidden">
        {answer && (answer.status === 200 ? "The cat purrs." : "The cat wants to be left alone for a moment.")}
      </p>
    </div>
  );
}

function attach(element: HTMLElement | null) {
  catButton.set(element);
  return () => {
    // Whoever comes back to this page has to wait for the cat again, and so does the button.
    element?.style.removeProperty("visibility");
    catButton.set(null);
  };
}
