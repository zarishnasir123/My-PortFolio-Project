"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { Mesh, PlaneGeometry, type PerspectiveCamera, type Texture } from "three";

import type { StoryEngine } from "@/lib/story/engine";

import { objectsOf, type Cast } from "./cast";
import { ORDER, solidEdgesMaterial } from "./materials";
import { pointCamera, type View } from "./pointCamera";

export { loadDeskCast, loadInsideCast } from "./cast";

/**
 * The 3D scene. This file and everything it imports, three.js included, is a separate
 * download that the story asks for after the page is on the screen.
 */

export interface StageProps {
  story: StoryEngine;
  /** Who is there from the start, and who comes later. */
  desk: Cast;
  inside: Cast | null;
  /** The first picture is on the screen. */
  onLive: () => void;
  /** The browser took the graphics memory away, for example after the computer slept. */
  onLost: () => void;
}

/**
 * How many pixels the scene has for each one of the page: as many as the screen, so that she
 * is as sharp as the text next to her. A usual screen gets a few more, for smooth outlines.
 */
const PIXELS = 1.5;
const MOST_PIXELS = 2;
/** Only a device that is really too slow gets fewer: when most of so many frames took this long. */
const TRIAL_FRAMES = 90;
const SLOW_FRAME = 1 / 40;

export default function Stage({ onLive, onLost, ...play }: StageProps) {
  const [pixels, setPixels] = useState(() => {
    const own = window.devicePixelRatio;
    return own > 1 ? Math.min(own, MOST_PIXELS) : PIXELS;
  });

  return (
    <Canvas
      // The story calls for every frame, so that the page and the scene move together.
      frameloop="never"
      // The colours are painted into the pictures, so nothing may change them.
      flat
      dpr={pixels}
      camera={{ manual: true }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", onLost);
        // three.js puts everything back onto the graphics card by itself.
        gl.domElement.addEventListener("webglcontextrestored", onLive);
      }}
      // The page is clicked as if the canvas were not there.
      style={{ pointerEvents: "none" }}
      aria-hidden
    >
      <Play
        {...play}
        onLive={onLive}
        onSlow={() => setPixels((now) => Math.max(1, now * 0.8))}
      />
    </Canvas>
  );
}

interface PlayProps extends Omit<StageProps, "onLost"> {
  onSlow: () => void;
}

/** Puts all actors on the stage and tells them in every frame where the story is. */
function Play({ story, desk, inside, onLive, onSlow }: PlayProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const advance = useThree((state) => state.advance);
  const [guests, setGuests] = useState<Cast | null>(null);
  const pace = useRef({ frames: 0, slow: 0 });

  // The first picture. Everything it needs is on the graphics card before it is drawn, or
  // the page would stop for a moment.
  useEffect(() => {
    let isOver = false;
    let stop = () => {};
    const begin = async () => {
      await upload((texture) => gl.initTexture(texture), desk.textures, () => isOver);
      if (isOver) return;
      await gl.compileAsync(scene, camera);
      if (isOver) return;
      stop = story.onFrame(() => advance(story.time));
      window.requestAnimationFrame(() => {
        if (!isOver) onLive();
      });
    };
    void begin();
    return () => {
      isOver = true;
      stop();
    };
  }, [gl, scene, camera, advance, story, desk, onLive]);

  // The rest of the story joins without anybody noticing.
  useEffect(() => {
    if (!inside) return;
    let isOver = false;
    const join = async () => {
      await upload((texture) => gl.initTexture(texture), inside.textures, () => isOver);
      if (!isOver) setGuests(inside);
    };
    void join();
    return () => {
      isOver = true;
    };
  }, [gl, inside]);

  const actors = guests ? [...desk.actors, ...guests.actors] : desk.actors;

  useEffect(() => {
    const stops = [...desk.actors, ...(guests?.actors ?? [])].map((actor) => actor.start?.(story));
    return () => stops.forEach((stop) => stop?.());
  }, [desk, guests, story]);

  useFrame((state) => {
    const view: View = {
      camera: state.camera as PerspectiveCamera,
      width: state.size.width,
      height: state.size.height,
    };
    pointCamera(view, story);
    for (const actor of actors) actor.update(story, view);

    if (story.isIdle) return;
    const { current } = pace;
    current.frames += 1;
    if (story.step > SLOW_FRAME) current.slow += 1;
    if (current.frames === TRIAL_FRAMES) {
      if (current.slow > TRIAL_FRAMES / 2) onSlow();
      pace.current = { frames: 0, slow: 0 };
    }
  });

  return (
    <>
      {actors.flatMap(objectsOf).map((object) => (
        // The actors keep their objects, so that a stage can be built again from them.
        <primitive key={object.uuid} object={object} dispose={null} />
      ))}
      <SolidEdges />
    </>
  );
}

function SolidEdges() {
  const [mesh] = useState(() => {
    const edges = new Mesh(new PlaneGeometry(2, 2), solidEdgesMaterial());
    edges.renderOrder = ORDER.solidEdges;
    edges.frustumCulled = false;
    return edges;
  });
  return <primitive object={mesh} />;
}

/** Hands the pictures to the graphics card one by one, so that no frame takes too long. */
async function upload(
  send: (texture: Texture) => void,
  textures: Texture[],
  isOver: () => boolean,
): Promise<void> {
  for (const texture of textures) {
    if (isOver()) return;
    send(texture);
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  }
}
