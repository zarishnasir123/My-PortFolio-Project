import type { Metadata, Viewport } from "next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";

import { SITE_URL } from "@/lib/site";
import { STORY_SCRIPT } from "@/lib/story/device";

import "./globals.css";

// All fonts are served from this site, so a visitor's browser never asks Google for
// anything.
//
// Fraunces has three more settings besides the weight, and with all of them it is
// 121 KB. This file has only the look that is used here (opsz 144, SOFT 100,
// WONK 1) and is 36 KB. The font is free under the SIL Open Font License.
const display = localFont({
  src: "./fonts/fraunces.woff2",
  weight: "400 650",
  variable: "--font-display",
  adjustFontFallback: "Times New Roman",
});
const text = Instrument_Sans({ subsets: ["latin"], variable: "--font-text" });
// Only for small technical labels further down, so the first screen does not wait for it.
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", preload: false });

export const metadata: Metadata = { metadataBase: SITE_URL };

/** The bars of a browser get the colour of the page. It is --paper in globals.css. */
export const viewport: Viewport = { themeColor: "#151113", colorScheme: "dark" };

/** The frame of every page: the public ones in (site) and the dashboard in admin. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script below adds an attribute before React takes over. data-scroll-behavior tells
    // Next.js that a new page starts at its top at once, although links to a section scroll
    // there smoothly.
    <html
      lang="en"
      className={`${display.variable} ${text.variable} ${mono.variable}`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: STORY_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
