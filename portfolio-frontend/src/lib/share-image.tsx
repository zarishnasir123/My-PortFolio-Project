import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import type { System } from "@/content/systems";

import { shorten } from "./format";
import { drawRequestLine } from "./request-line";

/**
 * The picture that LinkedIn, WhatsApp and others show next to a link to this site. It is
 * made of text only: the avatar stays out of it.
 */
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

/** The drawing library cannot read the woff2 file of the pages, so these are the same fonts as TTF. */
const font = (file: string) => readFile(join(process.cwd(), "src/app/fonts", file));
const [display, displayBold, text] = await Promise.all([
  font("fraunces-400.ttf"),
  font("fraunces-600.ttf"),
  font("instrument-500.ttf"),
]);

/** The ones of globals.css. */
const COLORS = { paper: "#151113", accent: "#edb3b8", ink: "#f7efe8", soft: "#bdb0b2" };

export interface ShareImageProps {
  /** Small, at the top. */
  label: string;
  title: string;
  /** One or two sentences below the title. */
  text: string;
  /** Small, at the bottom. */
  note: string;
  /** The way of a request, drawn across the picture. */
  system?: System;
}

export function shareImage({ label, title, text: description, note, system }: ShareImageProps): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          padding: "64px 72px 56px",
          background: COLORS.paper,
          color: COLORS.ink,
          fontFamily: "Instrument Sans",
          fontSize: 28,
        }}
      >
        <div style={{ display: "flex", color: COLORS.soft }}>{label}</div>
        <div
          style={{
            display: "flex",
            marginTop: 40,
            color: COLORS.accent,
            fontFamily: "Fraunces",
            fontSize: title.length > 18 ? 84 : 132,
            fontWeight: 600,
            letterSpacing: "-0.045em",
            lineHeight: 0.98,
          }}
        >
          {title}
        </div>
        <div
          style={{
            display: "flex",
            maxWidth: 960,
            marginTop: 24,
            fontFamily: "Fraunces",
            fontSize: 36,
            fontWeight: 400,
            letterSpacing: "-0.015em",
            lineHeight: 1.3,
            textWrap: "balance",
          }}
        >
          {shorten(description, 150)}
        </div>
        <div style={{ display: "flex", marginTop: "auto", marginLeft: -72 }}>
          {system && <Drawing system={system} />}
        </div>
        <div style={{ display: "flex", marginTop: 28, color: COLORS.soft }}>{note}</div>
      </div>
    ),
    {
      ...SHARE_IMAGE_SIZE,
      fonts: [
        { name: "Fraunces", data: display, weight: 400 },
        { name: "Fraunces", data: displayBold, weight: 600 },
        { name: "Instrument Sans", data: text, weight: 500 },
      ],
    },
  );
}

/** The line of components/case-study/SystemFlow, from one edge of the picture to the other. */
function Drawing({ system: { lanes, steps } }: { system: System }) {
  const size = { width: SHARE_IMAGE_SIZE.width, height: 96 };
  const line = drawRequestLine(steps.map(({ lane }) => lane), lanes.length, { ...size, radius: 8 });
  const first = line.points[0];
  const last = line.points[line.points.length - 1];

  return (
    <svg {...size} viewBox={`0 0 ${size.width} ${size.height}`}>
      <path
        d={`M0 ${first.y}H${first.x}${line.path}M${last.x} ${last.y}H${size.width}`}
        fill="none"
        stroke={COLORS.accent}
        strokeWidth="3"
      />
      {line.points.map(({ x, y }) => (
        <circle key={x} cx={x} cy={y} r="7" fill={COLORS.paper} stroke={COLORS.accent} strokeWidth="3" />
      ))}
    </svg>
  );
}
