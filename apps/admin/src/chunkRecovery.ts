const CHUNK_RELOAD_STORAGE_KEY = 'crm_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk \d+ failed|Unable to preload CSS/i.test(
    message
  );
}

/**
 * Triggers at most one hard reload within the cooldown window when a stale
 * browser tab tries to lazy-load a hashed asset chunk removed by a newer deploy.
 */
export function tryRecoverFromChunkError(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastAttempt = raw ? Number(raw) : 0;
    const now = Date.now();
    if (Number.isFinite(lastAttempt) && lastAttempt > 0 && now - lastAttempt < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
  } catch {
    // sessionStorage may be blocked; still avoid throwing
    return false;
  }
  window.location.reload();
  return true;
}

export function installVitePreloadErrorHandler(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    if (tryRecoverFromChunkError()) {
      event.preventDefault();
    }
  });
}
