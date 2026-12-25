/**
 * SEC-07 (Low-02): Strict CORS policy helpers.
 * - Explicitly allows PUT in Access-Control-Allow-Methods.
 * - Never falls back to trusting dynamic Host headers (only explicit ALLOWED_ORIGINS).
 */
export const CORS_ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';

export function isOriginAllowed(
  originHeader: string,
  allowedOrigins: readonly string[]
): boolean {
  const cleanOrigin = originHeader.trim().replace(/\/+$/, '');
  if (!cleanOrigin) return false;
  return allowedOrigins.some((allowed) => allowed.trim().replace(/\/+$/, '') === cleanOrigin);
}
