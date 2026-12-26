import type { ReactNode } from "react";

/** The icons of the site, all on the same grid of 24 by 24. They are decoration only. */

function Icon({ children, weight = 1.75 }: { children: ReactNode; weight?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function ArrowRight() {
  return (
    <Icon weight={2}>
      <path d="M6 12h12m-5-5 5 5-5 5" />
    </Icon>
  );
}

export function ArrowLeft() {
  return (
    <Icon weight={2}>
      <path d="M18 12H6m5-5-5 5 5 5" />
    </Icon>
  );
}

/** For a link that leaves this site. */
export function ArrowOut() {
  return (
    <Icon>
      <path d="M8 16 16.5 7.5M9 7h8v8" />
    </Icon>
  );
}

/** For a picture that opens larger. */
export function Expand() {
  return (
    <Icon weight={2}>
      <path d="M14 5h5v5M10 19H5v-5M19 5l-6 6M5 19l6-6" />
    </Icon>
  );
}

export function Replay() {
  return (
    <Icon weight={2}>
      <path d="M6 8.5A7.5 7.5 0 1 1 4.6 13M6 4v4.6h4.6" />
    </Icon>
  );
}

export function Menu() {
  return (
    <Icon weight={2}>
      <path d="M5 9h14M5 15h14" />
    </Icon>
  );
}

export function Close() {
  return (
    <Icon weight={2}>
      <path d="m6.5 6.5 11 11m0-11-11 11" />
    </Icon>
  );
}

/** A filled shape. A logo has to keep its own form, so the line of the others does not suit it. */
function Filled({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d={path} />
    </svg>
  );
}

/** An envelope, filled because it stands beside the two logos. */
export function Mail() {
  return (
    <Filled path="M3.5 3.5h17A2.5 2.5 0 0 1 23 6v.53l-11 6.9-11-6.9V6a2.5 2.5 0 0 1 2.5-2.5ZM1 8.9l10.2 6.4a1.5 1.5 0 0 0 1.6 0L23 8.9V18a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 1 18V8.9Z" />
  );
}

export function LinkedIn() {
  return (
    <Filled path="M19.39 19.4h-3.11v-4.87c0-1.16-.02-2.66-1.62-2.66-1.62 0-1.87 1.26-1.87 2.57v4.96H9.68V9.38h2.99v1.37h.04c.42-.79 1.43-1.62 2.95-1.62 3.15 0 3.73 2.07 3.73 4.77v5.5ZM6.17 8c-1 0-1.81-.81-1.81-1.81 0-1 .81-1.81 1.81-1.81 1 0 1.81.81 1.81 1.81C7.98 7.19 7.17 8 6.17 8Zm1.56 11.4H4.61V9.38h3.12V19.4ZM20.95 1.5H3.05c-.86 0-1.55.68-1.55 1.51v17.98c0 .83.69 1.51 1.55 1.51h17.9c.85 0 1.55-.68 1.55-1.51V3.01c0-.83-.7-1.51-1.55-1.51Z" />
  );
}

export function GitHub() {
  return (
    <Filled path="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943Z" />
  );
}
