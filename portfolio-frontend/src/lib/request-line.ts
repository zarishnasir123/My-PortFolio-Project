/**
 * The geometry of the drawing that shows a request on its way through a system.
 *
 * The parts of the system are rows, and time runs from left to right. The line stays in
 * a row while one part works, and changes the row when the work is handed on.
 */
export interface Point {
  x: number;
  y: number;
}

export interface RequestLine {
  /** The line for the "d" of an SVG path. */
  path: string;
  /** Where each step sits. */
  points: Point[];
  /** How much of the line is drawn at each step, from 0 to 1. */
  stops: number[];
}

export interface RequestLineSize {
  width: number;
  height: number;
  /** How round the corners are. Where there is no room for it, they get smaller. */
  radius: number;
}

export function drawRequestLine(
  lanes: readonly number[],
  laneCount: number,
  { width, height, radius }: RequestLineSize,
): RequestLine {
  const points = lanes.map((lane, index) => ({
    x: round(((index + 0.5) / lanes.length) * width),
    y: round(((lane + 0.5) / laneCount) * height),
  }));

  const lengths = [0];
  let path = points.length > 0 ? `M${points[0].x} ${points[0].y}` : "";

  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const across = to.x - from.x;
    const down = to.y - from.y;
    const corner = Math.min(radius, across, Math.abs(down));

    path += `H${round(to.x - corner)}`;
    if (down !== 0) {
      const direction = Math.sign(down);
      // The last number says which way the arc bends.
      path += `A${corner} ${corner} 0 0 ${down > 0 ? 1 : 0} ${to.x} ${round(from.y + direction * corner)}`;
      path += `V${to.y}`;
    }

    const straight = across - corner + (Math.abs(down) - corner);
    lengths.push(lengths[index - 1] + straight + (Math.PI / 2) * corner);
  }

  const total = lengths.at(-1) || 1;
  return { path, points, stops: lengths.map((length) => length / total) };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
