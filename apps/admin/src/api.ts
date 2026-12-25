/**
 * Resolves an API path for the Admin Console and enforces SEC-07 (High-11):
 * - Automatic single-flight `401` session renewal via `POST /api/auth/refresh`
 *   coordinated across tabs with `navigator.locks` (and an in-memory fallback).
 * - Retries the original request at most once with the refreshed Bearer token.
 * - Triggers clean logout via registered auth handlers if renewal fails.
 */
const API_BASE = (
  ((import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
    ?.VITE_API_BASE_URL as string | undefined) || ''
).replace(/\/+$/, '');

type AuthRefreshedHandler = (token: string, user?: unknown) => void;
type AuthExpiredHandler = () => void;

interface AuthHandlers {
  onTokenRefreshed?: AuthRefreshedHandler;
  onAuthExpired?: AuthExpiredHandler;
}

interface NavigatorLockManager {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

const AUTH_BYPASS_PATHS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/auth/2fa',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/verify-email',
  '/api/auth/magic-link',
  '/api/auth/oauth/',
  '/api/public/',
];

let currentAuthToken: string | null = null;
let authHandlers: AuthHandlers = {};
let inFlightRefresh: Promise<string | null> | null = null;

export function setAuthToken(token: string | null): void {
  currentAuthToken = token;
}

export function getAuthToken(): string | null {
  return currentAuthToken;
}

export function setAuthHandlers(handlers: AuthHandlers): void {
  authHandlers = handlers;
}

export function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    return error.name === 'AbortError';
  }
  return Boolean(
    error &&
      typeof error === 'object' &&
      'name' in error &&
      (error as { name?: unknown }).name === 'AbortError'
  );
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function resolveUrl(inputPath: string): string {
  return inputPath.startsWith('http') ? inputPath : `${API_BASE}${inputPath}`;
}

function shouldAttemptRefresh(inputPath: string, status: number, init?: RequestInit): boolean {
  if (status !== 401) return false;
  if (init?.signal?.aborted) return false;

  let pathname = inputPath;
  try {
    if (inputPath.startsWith('http')) {
      pathname = new URL(inputPath).pathname;
    } else {
      pathname = inputPath.split('?')[0];
    }
  } catch {
    pathname = inputPath;
  }

  return !AUTH_BYPASS_PATHS.some((prefix) => pathname.startsWith(prefix));
}

function withUpdatedBearerHeader(init: RequestInit | undefined, nextToken: string): RequestInit {
  const mergedHeaders = new Headers(init?.headers);
  mergedHeaders.set('Authorization', `Bearer ${nextToken}`);
  return {
    ...init,
    headers: mergedHeaders,
  };
}

async function executeRefreshRequest(): Promise<string | null> {
  try {
    const res = await fetch(resolveUrl('/api/auth/refresh'), {
      method: 'POST',
      credentials: API_BASE ? 'include' : 'same-origin',
    });
    if (!res.ok) {
      currentAuthToken = null;
      authHandlers.onAuthExpired?.();
      return null;
    }
    const data = (await res.json().catch(() => null)) as { token?: string; user?: unknown } | null;
    if (data && typeof data.token === 'string' && data.token.length > 0) {
      currentAuthToken = data.token;
      authHandlers.onTokenRefreshed?.(data.token, data.user);
      return data.token;
    }
    currentAuthToken = null;
    authHandlers.onAuthExpired?.();
    return null;
  } catch {
    return null;
  }
}

export function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  const run = async (): Promise<string | null> => {
    const locks =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { locks?: NavigatorLockManager }).locks
        : undefined;

    if (locks && typeof locks.request === 'function') {
      return locks.request('kore-auth-refresh', () => executeRefreshRequest());
    }
    return executeRefreshRequest();
  };

  inFlightRefresh = run().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

export async function apiFetch(inputPath: string, init?: RequestInit): Promise<Response> {
  const url = resolveUrl(inputPath);
  const credentials = (API_BASE ? 'include' : 'same-origin') as NonNullable<
    RequestInit['credentials']
  >;

  const response = await fetch(url, {
    credentials,
    ...init,
  });

  if (!shouldAttemptRefresh(inputPath, response.status, init)) {
    return response;
  }

  const nextToken = await refreshAccessTokenSingleFlight();
  if (!nextToken) {
    return response;
  }

  return fetch(url, {
    credentials,
    ...withUpdatedBearerHeader(init, nextToken),
  });
}
