import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, type Texture } from "three";

/**
 * Writing in the 3D scene. It is drawn here and not part of the 3D files, so that the names
 * and titles are always the ones of the page, in the fonts of the page.
 */

/** The fonts of the site, by the names that they have in the stylesheets. */
type Font = "display" | "text" | "mono";

function familyOf(font: Font): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--font-${font}`);
}

/** Waits until the fonts can be used. A canvas does not ask for them by itself. */
export async function fontsAreThere(): Promise<void> {
  await Promise.all([
    document.fonts.load(`600 40px ${familyOf("display")}`),
    document.fonts.load(`600 40px ${familyOf("text")}`),
    document.fonts.load(`600 40px ${familyOf("mono")}`),
  ]);
}

export interface Pen {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Writes a line of text that gets smaller until it fits into the width, and says how wide it is. */
  write(text: string, x: number, y: number, look: Look): number;
}

export interface Look {
  font: Font;
  weight?: number;
  size: number;
  colour: string;
  align?: CanvasTextAlign;
  /** The most room it may take. */
  most?: number;
}

/** A picture with writing. The size is in pixels, and "draw" fills it. */
export function writing(width: number, height: number, draw: (pen: Pen) => void): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    context.textBaseline = "middle";
    context.lineCap = "round";
    context.lineJoin = "round";
    draw({
      context,
      width,
      height,
      write(text, x, y, { font, weight = 600, size, colour, align = "left", most = width }) {
        const set = (pixels: number) => {
          context.font = `${weight} ${pixels}px ${familyOf(font)}`;
        };
        set(size);
        set(Math.min(size, (size * most) / Math.max(1, context.measureText(text).width)));
        context.textAlign = align;
        context.fillStyle = colour;
        context.fillText(text, x, y);
        return context.measureText(text).width;
      },
    });
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return texture;
}
