"use client";

/**
 * The last resort, for when even the layout of the site fails. It replaces the whole
 * document, so it brings its own <html> and needs no stylesheet.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          display: "grid",
          minHeight: "100svh",
          margin: 0,
          placeContent: "center",
          justifyItems: "center",
          gap: "1.5rem",
          padding: "2rem",
          background: "#151113",
          color: "#f7efe8",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <title>Something went wrong</title>
        <h1 style={{ margin: 0, fontSize: "2rem" }}>Something went wrong.</h1>
        <button
          type="button"
          onClick={() => retry()}
          style={{
            padding: "0.875rem 1.75rem",
            border: 0,
            borderRadius: 999,
            background: "#ab3d59",
            color: "#fff8f0",
            font: "inherit",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
