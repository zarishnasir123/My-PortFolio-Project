import { clamp, mix } from "@/lib/animation/math";
import { follow, settle, type Follower } from "@/lib/animation/spring";

import { fitShot, mixShots, type Room, type Shot } from "./camera";
import { mixIslands, writeCues, type BeatId, type Cue, type Island, type Step } from "./script";
import { evenPlaceAt, placeAt, presence, restsOf, scrollFor, type Rest, type Stretch } from "./timeline";

/** With this much room the text stands next to the picture. The stylesheets have the same rule. */
export const WIDE_WINDOW = "(min-width: 60rem) and (min-aspect-ratio: 11/10)";

// The time constants of the springs, in seconds.
const PLACE_TIME = 0.32;
const LEAN_TIME = 0.5;

/** The longest step that one frame may take. After a pause the browser reports a very long one. */
const MAX_STEP = 1 / 20;

/** Whoever jumps further than this, with a link or the End key, gets a cut and no flight. */
const CUT_DISTANCE = 1.7;
/** After a cut the new picture comes up in this time, in seconds. */
const CUT_TIME = 0.5;

/** When nobody has scrolled or moved the mouse for this long, every second frame is enough. */
const IDLE_MS = 5000;

/** A text is gone before the next one comes: at this distance from its stop, in stops. */
const TEXT_REACH = 0.46;

/** The bar with the navigation takes this much at the top of the window, in pixels. */
const BAR = 80;
/** A long text on a very small phone still leaves so much for the picture, in pixels. */
const LEAST_ROOM = 150;

export interface Viewport {
  width: number;
  /** The height that is always there, also while a phone shows its address bar. */
  height: number;
  wide: boolean;
}

/** A text, or something else that comes and goes with its stops. */
interface StepElement {
  element: HTMLElement;
  /** The first and the last stop where it is there. */
  stop: number;
  last: number;
  here: number;
  read: number;
}

/**
 * Plays the story: it turns the scroll position into a place in the story, shows the text
 * that belongs there, and calls whoever draws the 3D scene.
 *
 * It lives outside of React, because all of this happens in every single frame. React
 * hears about it only when the story gets to another stop.
 */
export class StoryEngine {
  cues: readonly Cue[] = [];
  viewport: Viewport = { width: 1, height: 1, wide: true };

  /** Where the story is, in stops. */
  place = 0;
  /** The way between two rests, from -0.5 to 0.5. It keeps the picture moving a little. */
  drift = 0;
  /** Where the mouse is, from -1 to 1 across the window. It follows slowly. */
  lean = { x: 0, y: 0 };
  /** 0 right after a cut, then up to 1. */
  veil = 1;
  /** True in the one frame of a cut, for all that would otherwise have to catch up. */
  isCut = false;
  /** The piece of the page that is on the screen of the laptop. */
  screen: HTMLElement | null = null;
  /** Seconds since the start and since the last frame, for all that moves by itself. */
  time = 0;
  step = 0;
  /** Nobody has scrolled or moved the mouse for a while, so only every second frame is drawn. */
  isIdle = false;

  private root: HTMLElement | null = null;
  private rests: Rest[] = [];
  private shots: Shot[] = [];
  private texts: StepElement[] = [];

  private readonly placeSpring: Follower = { value: 0, speed: 0 };
  private readonly leanX: Follower = { value: 0, speed: 0 };
  private readonly leanY: Follower = { value: 0, speed: 0 };
  private readonly mouse = { x: 0, y: 0 };
  private target = 0;
  private evenPlace = 0;
  private isNew = true;

  private request = 0;
  private lastFrame = 0;
  private lastInput = 0;
  private isOddFrame = false;

  private stopNumber = 0;
  private readonly painters = new Set<() => void>();
  private readonly listeners = new Set<() => void>();

  /** Starts to play the page inside this element. Call the result to stop. */
  start(root: HTMLElement): () => void {
    this.root = root;
    this.isNew = true;
    this.lastFrame = 0;

    const wide = window.matchMedia(WIDE_WINDOW);
    const measure = () => {
      this.measure(wide.matches);
      this.wake();
    };
    const input = () => {
      this.lastInput = performance.now();
      this.wake();
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      this.mouse.x = clamp((event.clientX / window.innerWidth) * 2 - 1, -1, 1);
      this.mouse.y = clamp((event.clientY / window.innerHeight) * 2 - 1, -1, 1);
      input();
    };
    const leave = () => {
      this.mouse.x = 0;
      this.mouse.y = 0;
    };
    // Whoever goes through the page with the Tab key gets to see what has the focus. Before the
    // first frame the engine does not know yet where the window is.
    const focus = ({ target }: FocusEvent) => {
      const text = this.texts.find(({ element }) => element.contains(target as Node));
      if (!text || this.isNew || text.stop === Math.round(this.target)) return;
      window.scrollTo({ top: scrollFor(this.rests, text.stop), behavior: "instant" });
    };

    const observer = new ResizeObserver(measure);
    observer.observe(root);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", input, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", input);
    root.addEventListener("focusin", focus);
    measure();

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", input);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", input);
      root.removeEventListener("focusin", focus);
      cancelAnimationFrame(this.request);
      this.request = 0;
      for (const { element } of this.texts) {
        for (const name of ["--here", "--way", "--read", "pointer-events"]) element.style.removeProperty(name);
      }
      this.root = null;
    };
  }

  /** Calls back in every frame, after the story has moved on. */
  onFrame(paint: () => void): () => void {
    this.painters.add(paint);
    this.wake();
    return () => this.painters.delete(paint);
  }

  attachScreen = (element: HTMLElement | null): void => {
    this.screen = element;
  };

  /** Calls back when the story gets to another stop. */
  onStop = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The stop that is nearest to the place. */
  getStop = (): number => this.stopNumber;

  /** The camera of this moment. */
  get shot(): Shot {
    const [stop, next, share] = this.around();
    return mixShots(this.shots[stop], this.shots[next], share);
  }

  get island(): Island {
    const [stop, next, share] = this.around();
    return mixIslands(this.cues[stop].island, this.cues[next].island, share);
  }

  /** The pictures before and after this moment, and how far it is from one to the other. */
  get between(): { before: Cue; after: Cue; share: number } {
    const [stop, next, share] = this.around();
    return { before: this.cues[stop], after: this.cues[next], share };
  }

  /** A number from the script at this moment. */
  value(pick: (cue: Cue) => number): number {
    if (this.cues.length === 0) return 0;
    const [stop, next, share] = this.around();
    return mix(pick(this.cues[stop]), pick(this.cues[next]), share);
  }

  /** How much the story is in this section, from 0 to 1. */
  inBeat(beat: BeatId): number {
    return this.value((cue) => (cue.beat === beat ? 1 : 0));
  }

  private around(): [stop: number, next: number, share: number] {
    const last = this.cues.length - 1;
    const stop = clamp(Math.floor(this.place), 0, last);
    return [stop, Math.min(stop + 1, last), clamp(this.place - stop, 0, 1)];
  }

  private measure(wide: boolean): void {
    const root = this.root;
    if (!root) return;

    const beats = [...root.querySelectorAll<HTMLElement>("[data-beat]")];
    const steps: Step[] = [];
    const stretches: Stretch[] = [];
    const rooms: (Room | undefined)[] = [];
    this.texts = [];

    // The height of a scene is the height of a window without its address bar.
    const height = beats[0]?.querySelector<HTMLElement>("[data-scene]")?.offsetHeight || window.innerHeight;
    for (const element of beats) {
      const own = [...element.querySelectorAll<HTMLElement>("[data-step]")];
      const start = element.getBoundingClientRect().top + window.scrollY;
      stretches.push({
        start,
        end: start + Math.max(1, element.offsetHeight - height),
        steps: own.length,
      });
      // What is behind the desk belongs to the first step, but it cannot be in front of the desk.
      for (const behind of element.querySelectorAll<HTMLElement>("[data-behind]")) {
        this.texts.push({ element: behind, stop: steps.length, last: steps.length, here: -1, read: -1 });
      }
      // The heading of a scene with a side stays while its steps change.
      const heading = element.querySelector<HTMLElement>("[data-scene][data-side] > :first-child");
      if (heading) {
        const last = steps.length + own.length - 1;
        this.texts.push({ element: heading, stop: steps.length, last, here: -1, read: -1 });
      }
      for (const step of own) {
        this.texts.push({ element: step, stop: steps.length, last: steps.length, here: -1, read: -1 });
        rooms.push(wide ? undefined : roomAbove(step));
        steps.push({
          beat: element.dataset.beat as BeatId,
          subject: step.dataset.step ?? "",
          details: step.dataset.details?.split("|"),
        });
      }
    }

    this.rests = restsOf(stretches);
    // All sections are as high as the window asks for. So in a window that gets lower or higher,
    // or with a larger text, the visitor would end up at another stop.
    const stop = Math.round(this.target);
    const isMoved = !this.isNew && height !== this.viewport.height;
    if (isMoved && Math.round(placeAt(this.rests, window.scrollY)) !== stop) {
      window.scrollTo({ top: scrollFor(this.rests, stop), behavior: "instant" });
    }
    this.viewport = { width: document.documentElement.clientWidth, height, wide };
    this.cues = writeCues(steps);
    this.shots = this.cues.map((cue, stop) =>
      fitShot(wide ? cue.wide : cue.narrow, this.viewport.width, height, rooms[stop]),
    );

    // The first picture belongs to her name around it, so the stylesheet says where it is.
    const look = beats[0] && getComputedStyle(beats[0]);
    const scale = parseFloat(look?.getPropertyValue("--unit") ?? "");
    const line = parseFloat(look?.getPropertyValue("--desk-line") ?? "");
    if (scale > 0 && line > 0) Object.assign(this.shots[0], { scale, top: line / height });
  }

  /** Asks for a frame. As long as the page can be seen, every frame asks for the next one. */
  private wake(): void {
    if (this.request === 0 && this.root && !document.hidden) {
      this.request = requestAnimationFrame(this.frame);
    }
  }

  private readonly frame = (now: number): void => {
    this.request = 0;
    this.wake();
    if (this.cues.length === 0) return;

    this.isOddFrame = !this.isOddFrame;
    this.isIdle = now - this.lastInput > IDLE_MS && Math.abs(this.place - this.target) < 0.001;
    if (this.isIdle && this.isOddFrame) return;

    this.step = clamp((now - (this.lastFrame || now)) / 1000, 0, MAX_STEP);
    this.lastFrame = now;
    this.time += this.step;

    this.move();
    this.showTexts();
    for (const paint of this.painters) paint();

    const stop = Math.round(this.place);
    if (stop !== this.stopNumber) {
      this.stopNumber = stop;
      for (const listener of this.listeners) listener();
    }
  };

  private move(): void {
    const scroll = window.scrollY;
    const target = placeAt(this.rests, scroll);
    this.isCut = this.isNew || Math.abs(target - this.target) > CUT_DISTANCE;
    if (this.isCut) {
      settle(this.placeSpring, target);
      if (!this.isNew) this.veil = 0;
    }
    this.target = target;
    follow(this.placeSpring, target, PLACE_TIME, this.step);
    this.place = clamp(this.placeSpring.value, 0, this.cues.length - 1);
    this.evenPlace = evenPlaceAt(this.rests, scroll);
    this.drift = this.evenPlace - target;
    this.veil = Math.min(1, this.veil + this.step / CUT_TIME);

    follow(this.leanX, this.mouse.x, LEAN_TIME, this.step);
    follow(this.leanY, this.mouse.y, LEAN_TIME, this.step);
    this.lean.x = this.leanX.value;
    this.lean.y = this.leanY.value;
    this.isNew = false;
  }

  /**
   * The texts of a section lie on top of each other, and only the one of this moment is
   * there. The stylesheets decide how it comes and goes. They get three numbers:
   *
   * --here: how much of it is there, from 0 to 1.
   * --way: how far away it is, from 1 when it is still to come, over 0, to -1 when it has gone.
   * --read: how far the visitor has got with it, from 0 to 1.
   */
  private showTexts(): void {
    for (const text of this.texts) {
      const stop = clamp(this.place, text.stop, text.last);
      const here = presence(this.place, stop, TEXT_REACH);
      const read = clamp(this.evenPlace - stop + 0.5, 0, 1);
      if (here === text.here && (here === 0 || read === text.read)) continue;
      text.here = here;
      text.read = read;
      const { style } = text.element;
      style.setProperty("--here", here.toFixed(3));
      style.setProperty("--way", clamp((stop - this.place) / TEXT_REACH, -1, 1).toFixed(3));
      style.setProperty("--read", read.toFixed(3));
      style.pointerEvents = here > 0.5 ? "" : "none";
    }
  }
}

/** In a narrow window the text is at the bottom, and the picture gets the room above it. */
function roomAbove(step: HTMLElement): Room {
  const scene = step.closest<HTMLElement>("[data-scene]");
  // A scene with a side has a heading that stays, above all of its steps.
  const text = scene?.dataset.side ? (scene.firstElementChild as HTMLElement) : step;
  if (!scene || !text) return { top: 0, bottom: window.innerHeight };
  // offsetTop leaves out the way that a heading still has to go.
  const bottom = text.offsetTop + parseFloat(getComputedStyle(text).paddingTop);
  return { top: BAR, bottom: Math.max(BAR + LEAST_ROOM, bottom) };
}
