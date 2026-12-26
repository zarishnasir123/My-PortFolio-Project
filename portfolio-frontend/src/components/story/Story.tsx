"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react";

import { useSectionFocus } from "@/hooks/useSectionFocus";
import {
  giveUpStory,
  hasGraphicsCard,
  onStoryChange,
  pageHasLoaded,
  pageIsCalm,
  playsStory,
} from "@/lib/story/device";
import { StoryEngine } from "@/lib/story/engine";

import LaptopScreen, { type ScreenContent } from "./LaptopScreen";
import type { Cast } from "./stage/cast";
import type { StageProps } from "./stage/Stage";
import styles from "./Story.module.css";

/** What has been downloaded for the 3D scene so far. */
interface Loaded {
  Stage: ComponentType<StageProps>;
  desk: Cast;
  inside: Cast | null;
}

export interface StoryProps {
  /** What the laptop on the desk shows. */
  screen: ScreenContent;
  /** The sections of the page. */
  children: ReactNode;
}

/**
 * The landing page as a story: a desk in 3D that stays in the window while the sections
 * scroll by, and shows what each of them is about.
 *
 * The sections are normal HTML from the server. If the 3D scene is not worth it on this
 * device, or fails on the way, they simply stand below each other.
 */
export default function Story({ screen, children }: StoryProps) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const isPlaying = useSyncExternalStore(onStoryChange, playsStory, () => false);
  const [story] = useState(() => new StoryEngine());
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [isLive, setIsLive] = useState(false);
  useSectionFocus();

  useEffect(() => {
    if (!isPlaying || !root.current) return;

    const stop = new AbortController();
    const end = story.start(root.current);
    const load = async () => {
      await pageHasLoaded();
      await pageIsCalm();
      if (stop.signal.aborted) return;
      if (!hasGraphicsCard()) throw new Error("There is no graphics card for WebGL 2.");

      const isSmall = window.matchMedia("(max-width: 48rem)").matches;
      const { default: Stage, loadDeskCast, loadInsideCast } = await import("./stage/Stage");
      const desk = await loadDeskCast(stop.signal, isSmall);
      if (stop.signal.aborted) return;
      setLoaded({ Stage, desk, inside: null });

      // The story also works without the small worlds, so they may be late, or missing.
      loadInsideCast(desk, stop.signal, isSmall).then(
        (inside) => {
          if (!stop.signal.aborted) setLoaded({ Stage, desk, inside });
        },
        (error) => {
          if (!stop.signal.aborted) console.warn("The small worlds could not be loaded.", error);
        },
      );
    };
    load().catch((error) => {
      if (stop.signal.aborted) return;
      console.warn("The 3D story cannot be played, so the page does without it.", error);
      end();
      giveUpStory();
    });

    return () => {
      stop.abort();
      end();
      setLoaded(null);
      setIsLive(false);
    };
  }, [story, isPlaying]);

  // After a jump to another part of the page, the new picture comes up out of the paper.
  useEffect(
    () =>
      story.onFrame(() => {
        if (stage.current) stage.current.style.opacity = story.veil.toFixed(3);
      }),
    [story],
  );

  const show = useCallback(() => setIsLive(true), []);
  const hide = useCallback(() => setIsLive(false), []);

  return (
    <div ref={root} className={styles.story} data-live={isLive || undefined}>
      <div ref={stage} className={styles.stage} aria-hidden>
        {loaded && <LaptopScreen story={story} content={screen} />}
        <div className={styles.canvas}>
          {loaded && (
            <loaded.Stage
              story={story}
              desk={loaded.desk}
              inside={loaded.inside}
              onLive={show}
              onLost={hide}
            />
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
