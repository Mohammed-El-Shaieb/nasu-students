let csrfToken = null;

export function setCsrfToken(token) {
  csrfToken = token || null;
}

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

/**
 * Thin fetch wrapper for the NASU Students API.
 * Cookies are sent automatically; mutating requests include the in-memory CSRF token.
 */
export async function api(path, options = {}) {
  const { method = "GET", body, formData, headers = {}, signal } = options;
  const upperMethod = method.toUpperCase();
  const requestHeaders = { Accept: "application/json", ...headers };

  const init = {
    method: upperMethod,
    credentials: "same-origin",
    headers: requestHeaders,
    signal,
  };

  if (formData) {
    init.body = formData;
  } else if (body !== undefined) {
    requestHeaders["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(upperMethod) && csrfToken) {
    requestHeaders["X-CSRF-Token"] = csrfToken;
  }

  let response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError("Unable to reach the server. Check your connection and try again.", 0);
  }

  let data = null;
  if (response.status !== 204) {
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
  }

  if (!response.ok) {
    const message =
      (data && typeof data.detail === "string" && data.detail) ||
      (response.status === 413
        ? "The file is too large."
        : `Request failed (${response.status}). Please try again.`);

    if (response.status === 401 && !path.startsWith("/auth/")) {
      window.dispatchEvent(new CustomEvent("classgrades:unauthorized"));
    }
    throw new ApiError(message, response.status, data);
  }

  return data;
}
