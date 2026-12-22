// Wspólny klient API.
//
// - dokleja adres backendu i token JWT,
// - po 401 próbuje raz odświeżyć token (/api/auth/token/refresh/) i ponawia żądanie,
// - gdy sesji nie da się odnowić: czyści tokeny i przenosi na /login,
// - każdy błąd zgłasza jako ApiError {status, code, detail, fields} (format błędów backendu).
import i18n from "../i18n";
import { notify } from "../ui/notify";
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from "./auth";

export const API_URL = process.env.REACT_APP_API_URL;

export class ApiError extends Error {
  constructor(status, data = {}) {
    super(data.detail || `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.code = data.code || (status === 0 ? "network_error" : "error");
    this.detail = data.detail || "";
    this.fields = data.fields || {};
  }
}

// Komunikat dla użytkownika: tłumaczenie po kodzie błędu (errors.json),
// a gdy go nie ma – tekst z backendu. Błędy pól formularza łączone w linie.
export function errorMessage(err) {
  if (!(err instanceof ApiError)) return i18n.t("errors:unknown");

  const fieldMessages = Object.values(err.fields).flat();
  if (err.code === "validation_error" && fieldMessages.length > 0) {
    return fieldMessages.join("\n");
  }
  return i18n.t(`errors:${err.code}`, { defaultValue: err.detail || i18n.t("errors:unknown") });
}

let refreshPromise = null;

// Jedno odświeżenie naraz, nawet gdy kilka żądań dostanie 401 jednocześnie.
function refreshAccessToken() {
  const refresh = getRefreshToken();
  if (!refresh) return Promise.resolve(false);

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/api/auth/token/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    })
      .then(async (res) => {
        if (!res.ok) return false;
        saveTokens(await res.json());
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// Czas wygaśnięcia tokenu JWT (ms) odczytany z jego treści; 0, gdy nie da się odczytać.
function tokenExpiry(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.exp * 1000;
  } catch {
    return 0;
  }
}

/**
 * Ważny token dostępu (odświeżony, gdy wygasa w ciągu 30 s) – np. do uwierzytelnienia WebSocketu.
 * Zwraca null, gdy sesji nie da się odnowić (użytkownik trafia wtedy na /login).
 */
export async function getFreshAccessToken() {
  const token = getAccessToken();
  if (token && tokenExpiry(token) > Date.now() + 30_000) return token;
  if (await refreshAccessToken()) return getAccessToken();
  sessionExpired();
  return null;
}

function sessionExpired() {
  clearTokens();
  if (window.location.pathname !== "/login") {
    notify.flash("warning", i18n.t("errors:session_expired"));
    window.location.assign("/login");
  }
}

async function send(path, { method, body, auth }) {
  const headers = {};
  const token = getAccessToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let payload = body;
  if (body !== undefined && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  try {
    return await fetch(`${API_URL}${path}`, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, { detail: i18n.t("errors:network_error") });
  }
}

/**
 * Wykonuje żądanie do API.
 * @param {string} path      ścieżka, np. "/api/projects/"
 * @param {object} options   method, body (obiekt JSON lub FormData), auth (domyślnie true),
 *                           raw (zwraca obiekt Response zamiast JSON – np. do pobierania plików)
 */
export async function apiRequest(path, { method = "GET", body, auth = true, raw = false } = {}) {
  let res = await send(path, { method, body, auth });

  if (res.status === 401 && auth) {
    if (await refreshAccessToken()) {
      res = await send(path, { method, body, auth });
    }
    if (res.status === 401) {
      sessionExpired();
      throw new ApiError(401, { code: "session_expired" });
    }
  }

  if (!res.ok) {
    let data = {};
    try {
      data = await res.json();
    } catch {
      // odpowiedź bez treści JSON
    }
    throw new ApiError(res.status, data);
  }

  if (raw) return res;
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: "GET" }),
  post: (path, body, options) => apiRequest(path, { ...options, method: "POST", body }),
  put: (path, body, options) => apiRequest(path, { ...options, method: "PUT", body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: "PATCH", body }),
  delete: (path, options) => apiRequest(path, { ...options, method: "DELETE" }),
};

// Pobiera plik z API (z autoryzacją) i zapisuje go na dysku użytkownika.
export async function downloadFile(path, filename) {
  const res = await apiRequest(path, { raw: true });
  const url = window.URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

// Pełny adres pliku z katalogu media backendu (np. plan piętra).
export const mediaUrl = (path) => (path ? `${API_URL}${path}` : null);
