import type { Gaze } from "./motion";

/** What the avatar looks at: a place in the window, in pixels, or a direction. */
export type Target = { x: number; y: number } | { gaze: Gaze };

/** How long a tap holds her attention, and how long a glance lasts, in milliseconds. */
const TAP_MS = 1800;
const GLANCE_MS = 1300;

/**
 * Knows what the avatar looks at. It follows the mouse, a finger and the element that has
 * the focus. On a phone nothing moves between two taps, so there she glances to a side by
 * herself now and then.
 */
export class Attention {
  private target: Target | null = null;
  /** Until when it holds. After that she looks at the visitor again. */
  private until = Infinity;
  private nextGlance = Infinity;

  /** What she looks at right now. Without anything she looks straight ahead. */
  at(now: number): Target | null {
    if (now > this.until) this.look(null);
    if (this.target === null && now > this.nextGlance) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.look(
        { gaze: { yaw: side * (8 + Math.random() * 14), pitch: Math.random() * 16 - 6 } },
        now + GLANCE_MS,
      );
      this.nextGlance = now + GLANCE_MS + 3500 + Math.random() * 4000;
    }
    return this.target;
  }

  look(target: Target | null, until = Infinity): void {
    this.target = target;
    this.until = until;
  }

  /** Starts to listen. Call the result to stop. */
  start(): () => void {
    // A mouse or a pen: follow it, everywhere on the page.
    const onMove = ({ pointerType, clientX: x, clientY: y }: PointerEvent) => {
      if (pointerType !== "touch") this.look({ x, y });
    };
    // For the browser, a finger that is lifted leaves the page too.
    const onLeave = ({ pointerType }: PointerEvent) => {
      if (pointerType !== "touch") this.look(null);
    };
    // A finger has no place between two taps, so a tap gets a look.
    const onDown = ({ pointerType, clientX: x, clientY: y }: PointerEvent) => {
      if (pointerType === "touch") this.look({ x, y }, performance.now() + TAP_MS);
    };
    // The keyboard: look at the link or the field that has the focus.
    const onFocus = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return;
      // A section has the focus only so that the Tab key goes on from there.
      if (target.matches("[data-beat]")) {
        this.look(null);
        return;
      }
      const box = target.getBoundingClientRect();
      this.look({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    };

    if (window.matchMedia("(hover: none)").matches) this.nextGlance = performance.now() + 4000;

    const page = document.documentElement;
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    page.addEventListener("pointerleave", onLeave);
    page.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      page.removeEventListener("pointerleave", onLeave);
      page.removeEventListener("focusin", onFocus);
    };
  }
}
