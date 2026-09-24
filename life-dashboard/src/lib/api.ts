/** Client-side fetch helpers. All requests are same-origin; cookies are httpOnly. */

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

async function handle<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
      // Session expired: full reload to the login page (runs outside React, so no router here).
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
    }
    throw new ApiError(data.error ?? `Error ${res.status}`, res.status, data.code);
  }
  return data as T;
}

export const fetcher = <T>(url: string) => fetch(url, { credentials: "same-origin" }).then((r) => handle<T>(r));

export function api<T = unknown>(method: "POST" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<T> {
  return fetch(url, {
    method,
    credentials: "same-origin",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }).then((r) => handle<T>(r));
}
