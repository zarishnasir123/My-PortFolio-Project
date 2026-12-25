/** What Django did not accept, as texts that a form can show. */
export interface FormErrors {
  /** One text per field, under the name that the field has in the API. */
  fields: Record<string, string>;
  /** What is not about a single field. */
  form: string | null;
}

/**
 * Reads the JSON of an error answer. Django REST Framework sends {"detail": "..."} for a
 * request it refuses as a whole, and {"title": ["...", "..."]} for fields.
 */
export function readErrors(body: unknown): FormErrors {
  const errors: FormErrors = { fields: {}, form: null };
  if (typeof body !== "object" || body === null || Array.isArray(body)) return errors;

  for (const [name, value] of Object.entries(body)) {
    const text = texts(value).join(" ");
    if (!text) continue;
    if (name === "detail" || name === "non_field_errors") errors.form = text;
    else errors.fields[name] = text;
  }
  return errors;
}

/** For a field that is a list, the texts are one level further down. */
function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value !== "object" || value === null) return [];
  return Object.values(value).flatMap(texts);
}
