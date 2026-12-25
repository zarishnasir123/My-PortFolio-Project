import { Group, Mesh, PlaneGeometry, type Object3D, type ShaderMaterial } from "three";

import { clamp } from "@/lib/animation/math";
import type { Point } from "@/lib/story/camera";
import type { StoryEngine } from "@/lib/story/engine";

import { ORDER, shadowMaterial, type StageLight } from "./materials";
import type { View } from "./pointCamera";

/** Whatever is on the stage: something to be seen, and how it moves. */
export interface Actor {
  readonly object: Object3D | Object3D[];
  /** Called when the stage is there, for all that has to listen to something. Returns how to stop. */
  start?(story: StoryEngine): () => void;
  /** Called in every frame, after the story has moved on and the camera has been pointed. */
  update(story: StoryEngine, view: View): void;
}

/** Puts parts into a group that stands at a certain point, so that they can grow out of it. */
export function standAt([x, y, z]: Point, ...parts: Object3D[]): Group {
  const group = new Group();
  group.position.set(x, y, z);
  for (const part of parts) {
    part.position.sub(group.position);
    group.add(part);
  }
  return group;
}

/** Shows something at a share of its size. Below a trace of it, nothing is drawn at all. */
export function grow(object: Object3D, size: number): void {
  object.visible = size > 0.002;
  object.scale.setScalar(Math.max(size, 0.002));
}

/** Shows or hides something, by how much of it there should be. */
export function isThere(object: Object3D, amount: number): boolean {
  object.visible = amount > 0.001;
  return object.visible;
}

/** A share of a movement that goes round and round: 0 at its start, 1 at its end. */
export function lap(time: number, seconds: number): number {
  return (time / seconds) % 1;
}

/** There between two moments, and gone before and after them, with soft edges. */
export function during(now: number, from: number, to: number, edge = 0.04): number {
  return clamp((now - from) / edge, 0, 1) * clamp((to - now) / edge, 0, 1);
}

/** The soft shadow of something that moves over the desk. */
export class SoftShadow {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(light: StageLight, width: number, depth: number, softness: number) {
    this.object = new Mesh(new PlaneGeometry(1, 1), shadowMaterial(light));
    this.object.material.uniforms.uSize.value.set(width, depth, softness);
    this.object.rotation.x = -Math.PI / 2;
    this.object.renderOrder = ORDER.shadow;
    this.object.frustumCulled = false;
  }

  /** The angle is the one of the thing above it, in radians. */
  cast(x: number, y: number, z: number, angle: number, strength: number): void {
    this.object.visible = strength > 0.005;
    this.object.position.set(x, y, z);
    this.object.rotation.z = angle;
    this.object.material.uniforms.uStrength.value = strength;
  }
}
