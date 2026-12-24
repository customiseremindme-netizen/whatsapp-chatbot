export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Set when the page has to do something about it, for example TWO_STEP_REQUIRED. */
    readonly code?: string,
  ) {
    super(message);
  }
}
function csrf() {
  return (
    document.cookie
      .split("; ")
      .find((v) => v.startsWith("pf_csrf="))
      ?.split("=")[1] ?? ""
  );
}
let refreshing: Promise<Response> | null = null;
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const send = async () => {
    try {
      return await fetch(`/api/v1${path}`, {
        ...options,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrf(),
          ...options.headers,
        },
      });
    } catch {
      throw new ApiError(
        "There is no connection. Check your internet and try again.",
        0,
      );
    }
  };
  let response = await send();
  if (
    response.status === 401 &&
    !path.startsWith("/auth/login") &&
    !path.startsWith("/auth/register")
  ) {
    refreshing ??= fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: { "X-CSRF-Token": csrf() },
    }).finally(() => {
      refreshing = null;
    });
    const { ok, status } = await refreshing;
    // 409: another open tab renewed the session a moment ago, so its cookies work here too.
    if (ok || status === 409) response = await send();
  }
  const data = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const { error } = (data ?? {}) as {
      error?: string | { message?: string | string[]; code?: string };
    };
    const text = typeof error === "string" ? error : error?.message;
    throw new ApiError(
      Array.isArray(text)
        ? text.join(". ")
        : (text ?? "Something went wrong. Try again in a minute."),
      response.status,
      typeof error === "string" ? undefined : error?.code,
    );
  }
  return data as T;
}
export const post = <T>(path: string, data: unknown = {}) =>
  api<T>(path, { method: "POST", body: JSON.stringify(data) });
