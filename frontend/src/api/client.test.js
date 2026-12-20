import { api, ApiError, errorMessage } from "./client";
import { getAccessToken, saveTokens } from "./auth";

jest.mock("../i18n", () => ({
  __esModule: true,
  default: { t: (key, options) => (options && options.defaultValue) || key },
}));

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  global.fetch = jest.fn();
});

test("adds bearer token and parses JSON", async () => {
  saveTokens({ access: "A", refresh: "R" });
  fetch.mockResolvedValueOnce(jsonResponse(200, [{ id: 1 }]));

  await expect(api.get("/api/projects/")).resolves.toEqual([{ id: 1 }]);
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer A");
});

test("refreshes the access token once on 401 and retries", async () => {
  saveTokens({ access: "old", refresh: "R" });
  fetch
    .mockResolvedValueOnce(jsonResponse(401, { detail: "expired", code: "token_not_valid" }))
    .mockResolvedValueOnce(jsonResponse(200, { access: "new" }))
    .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

  await expect(api.get("/api/users/me/")).resolves.toEqual({ ok: true });
  expect(fetch.mock.calls[1][0]).toMatch(/\/api\/auth\/token\/refresh\/$/);
  expect(fetch.mock.calls[2][1].headers.Authorization).toBe("Bearer new");
  expect(getAccessToken()).toBe("new");
});

test("clears tokens when the session cannot be refreshed", async () => {
  saveTokens({ access: "old", refresh: "R" });
  fetch
    .mockResolvedValueOnce(jsonResponse(401, {}))
    .mockResolvedValueOnce(jsonResponse(401, {}));

  await expect(api.get("/api/users/me/")).rejects.toMatchObject({ code: "session_expired" });
  expect(getAccessToken()).toBeNull();
  // komunikat czeka w sessionStorage, aż strona logowania się załaduje
  expect(JSON.parse(sessionStorage.getItem("flash-notification"))).toMatchObject({ type: "warning" });
});

test("does not refresh for public endpoints (wrong password stays a normal error)", async () => {
  fetch.mockResolvedValueOnce(jsonResponse(401, { detail: "Zły login", code: "invalid_credentials" }));

  const error = await api.post("/api/auth/login/", {}, { auth: false }).catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error.code).toBe("invalid_credentials");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("errorMessage joins validation field errors", () => {
  const error = new ApiError(400, {
    code: "validation_error",
    detail: "Niepoprawne dane.",
    fields: { username: ["Login zajęty."], password: ["Za krótkie.", "Brak cyfry."] },
  });
  expect(errorMessage(error)).toBe("Login zajęty.\nZa krótkie.\nBrak cyfry.");
});

test("network failure becomes ApiError with network_error code", async () => {
  fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await expect(api.get("/api/threats/")).rejects.toMatchObject({ status: 0, code: "network_error" });
});
