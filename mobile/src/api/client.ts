import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { ApiResponse } from "./types";

// Web preview & iOS Simulator can both reach the Mac's own localhost directly.
// Testing on a physical phone via Expo Go needs your Mac's LAN IP instead —
// set EXPO_PUBLIC_API_URL="http://<lan-ip>:8080" in mobile/.env for that.
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8080";

/** How long any single request may hang before we call it unreachable. */
const REQUEST_TIMEOUT_MS = 20_000;

const SESSION_KEY = "stockup.session";
const LEGACY_KEYS = ["stockup.accessToken", "stockup.refreshToken"];
type Session = { accessToken: string; refreshToken: string };

let webSession: Session | null = null;
let legacyCleanup: Promise<void> | undefined;
let revision = 0;
let writes = Promise.resolve();

function writeSession(action: () => Promise<void>) {
  const next = writes.then(action);
  writes = next.catch(() => {});
  return next;
}

async function readSession(): Promise<Session | null> {
  await writes;
  // Pre-upgrade credentials are intentionally retired on the server.
  await (legacyCleanup ??= AsyncStorage.multiRemove(LEGACY_KEYS).catch(error => {
    legacyCleanup = undefined;
    throw error;
  }));
  if (Platform.OS === "web") return webSession;
  const stored = await SecureStore.getItemAsync(SESSION_KEY);
  return stored ? JSON.parse(stored) as Session : null;
}

async function saveSession(session: Session | null) {
  if (Platform.OS === "web") {
    webSession = session;
  } else if (session) {
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session), {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  } else {
    await SecureStore.deleteItemAsync(SESSION_KEY);
  }
}

export async function getAccessToken() {
  return (await readSession())?.accessToken ?? null;
}

export function setTokens(accessToken: string, refreshToken: string) {
  revision++;
  return writeSession(() => saveSession({ accessToken, refreshToken }));
}

export function clearTokens() {
  revision++;
  return writeSession(() => saveSession(null));
}

export async function logout() {
  const session = await readSession();
  if (session) {
    await request<void>("/api/v1/auth/logout", {
      method: "POST", auth: false, body: { refreshToken: session.refreshToken },
    });
  }
  await clearTokens();
}

export class ApiError extends Error {
  status: number;
  fieldErrors: { field: string | null; message: string }[];

  constructor(message: string, status: number, fieldErrors: { field: string | null; message: string }[] = []) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  /** JSON-encoded, unless it's FormData (file uploads), which is sent as-is. */
  body?: unknown;
  auth?: boolean;
  query?: Record<string, string | number | undefined>;
  timeoutMs?: number;
  signal?: AbortSignal;
};

/**
 * Access tokens are short-lived (15 min), so any authenticated call can come
 * back 401 mid-session. We refresh once, transparently, and replay the request.
 * Concurrent 401s share a single refresh so we don't stampede the endpoint.
 */
let refreshInFlight: { revision: number; promise: Promise<string | null> } | undefined;

function refreshAccessToken(sessionRevision: number): Promise<string | null> {
  if (refreshInFlight?.revision === sessionRevision) return refreshInFlight.promise;
  const promise = (async () => {
    const stored = await readSession();
    if (!stored || revision !== sessionRevision) return null;

    let token: string;
    try {
      token = await request<string>("/api/v1/auth/refresh", {
        method: "POST", auth: false, body: { refreshToken: stored.refreshToken },
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }

    await writeSession(async () => {
      if (revision === sessionRevision) await saveSession({ ...stored, accessToken: token });
    });
    return revision === sessionRevision ? token : null;
  })().finally(() => {
    if (refreshInFlight?.promise === promise) refreshInFlight = undefined;
  });
  refreshInFlight = { revision: sessionRevision, promise };
  return promise;
}

/** Notifies the app when the session is truly gone so it can show sign-in. */
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true, query, timeoutMs = REQUEST_TIMEOUT_MS, signal } = options;

  let url = `${API_BASE_URL}${path}`;
  if (query) {
    const params = Object.entries(query)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join("&");
    if (params) url += `?${params}`;
  }

  async function send(token: string | null) {
    // FormData must set its own Content-Type: the multipart boundary is in it.
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const headers: Record<string, string> = isForm ? {} : { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort);
    if (signal?.aborted) abort();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: isForm ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      let payload: ApiResponse<T> | null = null;
      try {
        payload = await response.json();
      } catch (e) {
        if (controller.signal.aborted) throw e;
      }
      return { response, payload };
    } catch (e) {
      if (controller.signal.aborted && !signal?.aborted) {
        throw new ApiError("StockUp took too long to respond. Try again shortly.", 0);
      }
      throw e;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  const sessionRevision = revision;
  const token = auth ? await getAccessToken() : null;
  let { response, payload } = await send(token);

  if (response.status === 401 && auth && revision === sessionRevision) {
    const storedAccess = await getAccessToken();
    const fresh = storedAccess && storedAccess !== token ? storedAccess : await refreshAccessToken(sessionRevision);
    if (fresh && revision === sessionRevision) ({ response, payload } = await send(fresh));

    if (response.status === 401 && revision === sessionRevision) {
      await clearTokens();
      if (revision === sessionRevision + 1) onSessionExpired?.();
    }
  }

  if (response.status === 204) return undefined as T;

  if (!response.ok || !payload?.success) {
    const message = payload?.message ?? `Request failed (${response.status})`;
    throw new ApiError(message, response.status, payload?.errors ?? []);
  }

  return payload.data;
}

export const api = {
  get: <T>(path: string, query?: RequestOptions["query"], auth = true, signal?: AbortSignal) =>
    request<T>(path, { method: "GET", query, auth, signal }),
  post: <T>(path: string, body?: unknown, auth = true, timeoutMs?: number) =>
    request<T>(path, { method: "POST", body, auth, timeoutMs }),
  patch: <T>(path: string, body?: unknown, auth = true) =>
    request<T>(path, { method: "PATCH", body, auth }),
  delete: <T>(path: string, auth = true) => request<T>(path, { method: "DELETE", auth }),
  upload: <T>(path: string, form: FormData) =>
    request<T>(path, { method: "POST", body: form, auth: true }),
};

/** The API hands back paths, not absolute URLs; resolve one for <Image>. */
export function apiUrl(path: string) {
  return `${API_BASE_URL}${path}`;
}
