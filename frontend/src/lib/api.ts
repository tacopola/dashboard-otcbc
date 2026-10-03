/** A non-2xx response from the API. `message` is the server's `{ error }` text. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** Validation errors: `{ path: "rows.3.email", message }` per bad field. */
    public readonly details: { path: string; message: string }[] = []
  ) {
    super(message);
  }
}

/**
 * Thin fetch wrapper for the Express API. Same-origin, so the httpOnly session
 * cookie is sent automatically. Plain objects are sent as JSON; FormData
 * (used for file uploads) is sent as multipart.
 */
export async function api<T = void>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const { method = "GET", body } = options;
  const isForm = body instanceof FormData;

  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`, data?.details);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** User-facing message for a failed request. */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong";
}
