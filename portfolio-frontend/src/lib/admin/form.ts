/** What a form of the dashboard knows about its last try. */
export interface FormState {
  status: "idle" | "saved" | "failed";
  message: string | null;
  /** One text per field, under the name that the field has in the API. */
  fields: Record<string, string>;
}

export const IDLE: FormState = { status: "idle", message: null, fields: {} };

/** An action that a form can call, see AdminForm. */
export type FormAction = (previous: FormState, data: FormData) => Promise<FormState>;

export function saved(message: string): FormState {
  return { status: "saved", message, fields: {} };
}

export function failed(message: string, fields: Record<string, string> = {}): FormState {
  return { status: "failed", message, fields };
}

/** A text the way Django should store it. Browsers send the line breaks of Windows. */
export function readText(data: FormData, name: string): string {
  return String(data.get(name) ?? "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

/** Several texts at once, under their names. */
export function readTexts<Name extends string>(data: FormData, names: readonly Name[]): Record<Name, string> {
  return Object.fromEntries(names.map((name) => [name, readText(data, name)])) as Record<Name, string>;
}

/** The position after the last one, for something new. */
export function nextPosition(items: readonly { display_order: number }[]): number {
  return Math.max(-1, ...items.map(({ display_order }) => display_order)) + 1;
}
