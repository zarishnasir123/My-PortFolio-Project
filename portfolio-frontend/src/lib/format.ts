/** The first few names of a list, as one line of text. */
export function nameList(items: readonly { name: string }[], most: number): string {
  return items
    .slice(0, most)
    .map((item) => item.name)
    .join(", ");
}

/** "2022 – 2026" */
export function yearRange(start: number, end: number): string {
  return start === end ? String(start) : `${start} – ${end}`;
}

/** "1 draft", "2 drafts" */
export function count(amount: number, thing: string): string {
  return `${amount} ${thing}${amount === 1 ? "" : "s"}`;
}

/** The owner of the dashboard lives in Pakistan, and the server somewhere else. */
const LOCAL_TIME = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Karachi",
});

/** "25 Dec 2026, 18:30" */
export function dateAndTime(value: string): string {
  return LOCAL_TIME.format(new Date(value));
}

/** An address the way people write it: without https://, www. and a slash at the end. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}

/**
 * As many sentences from the start of a text as fit. Where not even the first one fits, it
 * ends after a whole word.
 */
export function shorten(text: string, most: number): string {
  if (text.length <= most) return text;

  let short = "";
  for (const sentence of text.match(/.+?[.!?](?=\s|$)\s*/g) ?? []) {
    if ((short + sentence).trimEnd().length > most) break;
    short += sentence;
  }
  return short.trimEnd() || `${text.slice(0, text.lastIndexOf(" ", most - 2))} …`;
}

/** A waiting time in words, rounded up: "50 seconds", "2 minutes", "24 hours". */
export function duration(seconds: number): string {
  if (seconds < 60) return count(Math.max(1, Math.ceil(seconds)), "second");
  if (seconds < 60 * 60) return count(Math.ceil(seconds / 60), "minute");
  return count(Math.ceil(seconds / 3600), "hour");
}
