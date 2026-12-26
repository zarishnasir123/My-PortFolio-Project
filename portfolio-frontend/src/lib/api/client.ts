import "server-only";

/**
 * Every request that this server sends to Django goes through here.
 *
 * Only the contact form talks to Django from the browser, see contact.ts. Everything
 * else runs on the server, so visitors do not wait for the API and the tokens of the
 * dashboard never reach a page.
 */

/**
 * The free host stops Django after 30 minutes without a request, and starting it
 * again takes several seconds.
 */
const TIMEOUT_MS = 20_000;

/** Django answered, but with an error. */
export class ApiError extends Error {
  status: number;
  /** The JSON of the answer. readErrors() turns it into texts for a form. */
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`The API answered with status ${status}.`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export interface ApiRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** A FormData is sent as an upload, everything else as JSON. */
  body?: FormData | object;
  /** The access token of the dashboard. */
  token?: string;
  headers?: Record<string, string>;
}

/** The address of the Django site, without a slash at the end. */
export function apiBaseUrl(): string {
  const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
  if (!base) throw new Error("API_BASE_URL is not set.");
  return base;
}

/** Sends a request and gives back the JSON of the answer. */
export async function request<T>(path: string, options?: ApiRequest): Promise<T> {
  const response = await send(path, options);
  // 204 means "done, and there is nothing to say".
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** The same for an answer that is not JSON, such as a picture. */
export async function send(path: string, options: ApiRequest = {}): Promise<Response> {
  const { method = "GET", body, token } = options;
  const headers = new Headers({ Accept: "application/json", ...options.headers });
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    // fetch() writes the Content-Type itself, because only it knows the boundary.
    payload = body;
  } else if (body) {
    headers.set("Content-Type", "application/json");
    payload = JSON.stringify(body);
  }

  const response = await fetch(`${apiBaseUrl()}/api/v1/${path}`, {
    method,
    headers,
    body: payload,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => null));
  return response;
}

/** Why a request failed, in one line for the log. */
export function reason(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  // fetch() only says "fetch failed". What really happened is in the cause.
  const cause = error.cause instanceof Error ? ` (${error.cause.message})` : "";
  return `${error.message}${cause}`;
}
