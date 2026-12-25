import { Color, InstancedMesh, Matrix4, SphereGeometry } from "three";

import { beadMaterial } from "./materials";

/** Many small balls that the graphics card draws in one go: messages, requests, lamps. */
export class Beads {
  readonly object: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly colour = new Color();

  constructor(count: number, radius: number) {
    this.object = new InstancedMesh(new SphereGeometry(radius, 14, 10), beadMaterial(), count);
    // They run all over their layer, so nobody can say in advance where they are.
    this.object.frustumCulled = false;
    for (let index = 0; index < count; index += 1) this.paint(index, "#ffffff");
  }

  /** Puts one of them somewhere. With a size of 0 it is not to be seen. */
  put(index: number, x: number, y: number, z: number, size = 1): void {
    this.matrix.makeScale(size, size, size).setPosition(x, y, z);
    this.object.setMatrixAt(index, this.matrix);
    this.object.instanceMatrix.needsUpdate = true;
  }

  paint(index: number, colour: string): void {
    this.object.setColorAt(index, this.colour.set(colour));
    if (this.object.instanceColor) this.object.instanceColor.needsUpdate = true;
  }
}
