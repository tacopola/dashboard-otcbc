// Error from the API. message is the server's { error }
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    // Validation errors, one per bad field
    public readonly details: { path: string; message: string }[] = []
  ) {
    super(message);
  }
}

// Small fetch wrapper. The session cookie is sent automatically.
// Objects go as JSON, FormData as multipart (file uploads)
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

// Message to show for a failed request
// For validation errors, the field messages ("Enter a valid NRIC/FIN, e.g. S1234567D")
// instead of the generic "Invalid input"
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError && err.details.length) {
    return [...new Set(err.details.map((d) => d.message))].join(". ");
  }
  return err instanceof Error ? err.message : "Something went wrong";
}
