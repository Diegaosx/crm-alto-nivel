import { NextFunction, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { RateLimiter, RedisBackingClient, ReplayGuard } from './crypto-shield';
import { asyncHandler } from '../utils/async-handler';
import { UserRole } from '@kore-base/shared';

export type RateLimitLayerKind =
  | 'webhook'
  | 'auth'
  | 'public_strict'
  | 'upload'
  | 'export'
  | 'global';

export interface RateLimitedRequest extends Request {
  auth?: {
    sub: string;
    email: string;
    role: UserRole;
  };
  crmLocation?: {
    id: string;
    agencyId: string;
  };
  crmAgency?: {
    id: string;
  };
  __sec05LayerLimited?: boolean;
}

export function getRequestClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
}

// ============================================================================
// LAYERED RATE LIMITERS (SEC-05: H-09 + M-01)
// ============================================================================
export const globalRateLimiter = new RateLimiter(
  env.RATE_LIMIT_WINDOW_MS,
  env.RATE_LIMIT_MAX_REQUESTS
);
export const authRateLimiter = new RateLimiter(
  env.RATE_LIMIT_WINDOW_MS,
  env.AUTH_RATE_LIMIT_MAX_REQUESTS
);
export const authIdentityLimiter = new RateLimiter(
  env.AUTH_IDENTITY_WINDOW_MS,
  env.AUTH_IDENTITY_MAX_ATTEMPTS
);
export const credentialRateLimiter = new RateLimiter(
  env.AUTH_IDENTITY_WINDOW_MS,
  env.AUTH_IDENTITY_MAX_ATTEMPTS
);
export const publicRouteRateLimiter = new RateLimiter(
  env.RATE_LIMIT_WINDOW_MS,
  env.PUBLIC_RATE_LIMIT_MAX_REQUESTS
);
export const aiRateLimiter = new RateLimiter(
  env.RATE_LIMIT_WINDOW_MS,
  env.AI_RATE_LIMIT_MAX_REQUESTS
);
export const uploadRateLimiter = new RateLimiter(
  env.RATE_LIMIT_WINDOW_MS,
  env.UPLOAD_RATE_LIMIT_MAX_REQUESTS
);
export const exportRateLimiter = new RateLimiter(
  env.RATE_LIMIT_WINDOW_MS,
  env.EXPORT_RATE_LIMIT_MAX_REQUESTS
);
export const webhookRateLimiter = new RateLimiter(
  env.RATE_LIMIT_WINDOW_MS,
  env.WEBHOOK_RATE_LIMIT_MAX_REQUESTS
);

const extraReplayGuards = new Set<{ guard: ReplayGuard; prefix: string }>();

export function registerReplayGuardForRedis(guard: ReplayGuard, prefix: string): void {
  extraReplayGuards.add({ guard, prefix });
}

/**
 * Attaches the active Redis client getter to all layered RateLimiters and registered ReplayGuards.
 * When `REDIS_ENABLED=false` or Redis is disconnected, `getClient()` returns `null` and each
 * limiter/guard falls back transparently to its hardened in-memory implementation.
 */
export function attachRedisToSecurityLayers(getClient: () => RedisBackingClient | null): void {
  globalRateLimiter.attachRedis({ getClient, prefix: 'kore:rl:global' });
  authRateLimiter.attachRedis({ getClient, prefix: 'kore:rl:auth' });
  authIdentityLimiter.attachRedis({ getClient, prefix: 'kore:rl:auth_id' });
  credentialRateLimiter.attachRedis({ getClient, prefix: 'kore:rl:cred' });
  publicRouteRateLimiter.attachRedis({ getClient, prefix: 'kore:rl:public' });
  aiRateLimiter.attachRedis({ getClient, prefix: 'kore:rl:ai' });
  uploadRateLimiter.attachRedis({ getClient, prefix: 'kore:rl:upload' });
  exportRateLimiter.attachRedis({ getClient, prefix: 'kore:rl:export' });
  webhookRateLimiter.attachRedis({ getClient, prefix: 'kore:rl:webhook' });
  for (const { guard, prefix } of extraReplayGuards) {
    guard.attachRedis({ getClient, prefix });
  }
}

export function clearAllRateLimitLayers(): void {
  globalRateLimiter.clear();
  authRateLimiter.clear();
  authIdentityLimiter.clear();
  credentialRateLimiter.clear();
  publicRouteRateLimiter.clear();
  aiRateLimiter.clear();
  uploadRateLimiter.clear();
  exportRateLimiter.clear();
  webhookRateLimiter.clear();
}

const STRICT_PUBLIC_SEGMENTS = [
  'booking',
  'pay',
  'verify',
  'wf',
  't',
  'q',
  'audit',
  'video-testimonial',
] as const;

/**
 * Classifies an `/api`-relative request path into its dedicated rate-limiting layer and bucket.
 * Ensures webhook traffic has an isolated bucket so webhook spikes never starve API/public routes.
 */
export function classifyApiRouteLayer(reqPath: string): {
  layer: RateLimitLayerKind;
  limiter: RateLimiter;
  bucketPrefix: string;
} {
  const normalized = reqPath.startsWith('/api/') ? reqPath.slice(4) : reqPath;

  // 1. Dedicated isolated webhook bucket (does not share quota with global API or public UI)
  if (
    normalized === '/webhooks/ingest' ||
    normalized === '/v1/webhooks/turbo-static' ||
    normalized === '/public/pay/webhook/confirm'
  ) {
    return { layer: 'webhook', limiter: webhookRateLimiter, bucketPrefix: 'webhook' };
  }

  // 2. Strict public routes (/api/public/booking|pay|verify|wf|t|q|audit|video-testimonial/*)
  if (normalized.startsWith('/public/')) {
    const seg = normalized.slice('/public/'.length).split('/')[0] || '';
    if ((STRICT_PUBLIC_SEGMENTS as readonly string[]).includes(seg)) {
      if (seg === 'wf') {
        // Inbound workflow webhooks also get their own isolated sub-bucket under strict public limiter
        return { layer: 'public_strict', limiter: publicRouteRateLimiter, bucketPrefix: 'pub_wf' };
      }
      return {
        layer: 'public_strict',
        limiter: publicRouteRateLimiter,
        bucketPrefix: `pub_${seg}`,
      };
    }
  }

  // 3. Auth & impersonation routes
  if (normalized.startsWith('/auth/') || normalized.startsWith('/v1/auth/impersonate')) {
    return { layer: 'auth', limiter: authRateLimiter, bucketPrefix: 'auth' };
  }

  // 4. Upload endpoints
  if (
    normalized === '/storage/upload' ||
    /^\/v1\/locations\/[^/]+\/media-storage\/upload$/.test(normalized)
  ) {
    return { layer: 'upload', limiter: uploadRateLimiter, bucketPrefix: 'upload' };
  }

  // 5. CSV export endpoints
  if (
    /\/(?:contacts-export|opportunities-export|appointments-export)$/.test(normalized) ||
    /\/export(?:\.csv)?$/.test(normalized)
  ) {
    return { layer: 'export', limiter: exportRateLimiter, bucketPrefix: 'export' };
  }

  return { layer: 'global', limiter: globalRateLimiter, bucketPrefix: 'api' };
}

/**
 * Builds the anti-lockout DoS identity key combining `(ip + email)` so an attacker at IP A
 * cannot lock out a legitimate account holder signing in from IP B.
 */
export function buildAuthIdentityKey(scope: 'login' | 'mfa' | 'magic', ip: string, email: string): string {
  return `${scope}:${ip}:${email.trim().toLowerCase()}`;
}

/**
 * Strict credential / sensitive-account rate-limit middleware (IP + userId).
 * Applied to impersonation, password changes, 2FA setup/enable/disable, verification & reset flows.
 */
export function createCredentialRateLimitMiddleware(
  tag: string,
  limiter: RateLimiter = credentialRateLimiter
): RequestHandler {
  return asyncHandler<RateLimitedRequest>(async (req, res: Response, next: NextFunction) => {
    const ip = getRequestClientIp(req);
    const ipCheck = await limiter.consumeAsync(`cred:ip:${tag}:${ip}`);
    let effective = ipCheck;

    if (ipCheck.allowed && req.auth?.sub) {
      const userCheck = await limiter.consumeAsync(`cred:usr:${tag}:${req.auth.sub}`);
      if (!userCheck.allowed || userCheck.remaining < effective.remaining) {
        effective = userCheck;
      }
    }

    res.setHeader('X-RateLimit-Limit', String(limiter.limit));
    res.setHeader('X-RateLimit-Remaining', String(effective.remaining));

    if (!effective.allowed) {
      res.setHeader('Retry-After', String(effective.retryAfterSeconds));
      dbRepo.appendAuditLog({
        actorId: req.auth?.sub ?? null,
        actorEmail: req.auth?.email ?? 'anonymous',
        actorRole: req.auth?.role ?? 'unauthenticated',
        action: 'CREDENTIAL_RATE_LIMIT_EXCEEDED',
        category: 'security',
        resource: req.originalUrl,
        status: 'warning',
        ipAddress: ip,
        latencyMs: 1,
        metadata: { tag, retryAfterSeconds: effective.retryAfterSeconds },
      });
      res.status(429).json({
        error: `Too many sensitive security requests (${tag}). Try again in ${effective.retryAfterSeconds}s.`,
      });
      return;
    }

    next();
  });
}

/**
 * Strict public route rate-limit middleware for standalone public routers (when not already
 * counted by the top-level `/api` layer middleware).
 */
export function createPublicRouteRateLimitMiddleware(
  bucketTag: string,
  limiter: RateLimiter = publicRouteRateLimiter
): RequestHandler {
  return asyncHandler<RateLimitedRequest>(async (req, res: Response, next: NextFunction) => {
    if (req.__sec05LayerLimited) {
      next();
      return;
    }
    const ip = getRequestClientIp(req);
    const check = await limiter.consumeAsync(`pub_${bucketTag}:${ip}`);
    res.setHeader('X-RateLimit-Limit', String(limiter.limit));
    res.setHeader('X-RateLimit-Remaining', String(check.remaining));
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSeconds));
      res.status(429).json({
        error: `Public endpoint rate limit exceeded. Try again in ${check.retryAfterSeconds}s.`,
      });
      return;
    }
    next();
  });
}

/**
 * Dedicated upload or CSV export middleware for standalone routers (avoids double-counting
 * when mounted behind the global `/api` layer classifier).
 */
export function createResourceRateLimitMiddleware(
  kind: 'upload' | 'export',
  limiter: RateLimiter = kind === 'upload' ? uploadRateLimiter : exportRateLimiter
): RequestHandler {
  return asyncHandler<RateLimitedRequest>(async (req, res: Response, next: NextFunction) => {
    const ip = getRequestClientIp(req);
    if (!req.__sec05LayerLimited) {
      const ipCheck = await limiter.consumeAsync(`${kind}:${ip}`);
      if (!ipCheck.allowed) {
        res.setHeader('X-RateLimit-Limit', String(limiter.limit));
        res.setHeader('X-RateLimit-Remaining', '0');
        res.setHeader('Retry-After', String(ipCheck.retryAfterSeconds));
        res.status(429).json({
          error: `${kind === 'upload' ? 'Upload' : 'Export'} rate limit exceeded. Try again in ${ipCheck.retryAfterSeconds}s.`,
        });
        return;
      }
    }
    if (req.auth?.sub) {
      const userCheck = await limiter.consumeAsync(`${kind}:usr:${req.auth.sub}`);
      res.setHeader('X-RateLimit-Limit', String(limiter.limit));
      res.setHeader('X-RateLimit-Remaining', String(userCheck.remaining));
      if (!userCheck.allowed) {
        res.setHeader('Retry-After', String(userCheck.retryAfterSeconds));
        res.status(429).json({
          error: `${kind === 'upload' ? 'Upload' : 'Export'} rate limit exceeded for this user. Try again in ${userCheck.retryAfterSeconds}s.`,
        });
        return;
      }
    }
    next();
  });
}

function resolveAiLocationId(req: RateLimitedRequest): string | null {
  if (req.crmLocation?.id) return req.crmLocation.id;
  if (typeof req.params?.locationId === 'string' && req.params.locationId.trim()) {
    return req.params.locationId.trim();
  }
  const bodyLoc =
    req.body && typeof req.body === 'object' && typeof (req.body as { locationId?: unknown }).locationId === 'string'
      ? String((req.body as { locationId?: string }).locationId).trim()
      : '';
  if (bodyLoc) return bodyLoc;
  const headerLoc = typeof req.headers['x-location-id'] === 'string' ? req.headers['x-location-id'].trim() : '';
  if (headerLoc) return headerLoc;

  const agencyId =
    req.crmAgency?.id ||
    (typeof req.params?.agencyId === 'string' ? req.params.agencyId.trim() : '') ||
    (req.body && typeof req.body === 'object' && typeof (req.body as { agencyId?: unknown }).agencyId === 'string'
      ? String((req.body as { agencyId?: string }).agencyId).trim()
      : '');
  if (agencyId) {
    const locs = crmStore.listLocationsByAgency(agencyId);
    if (locs.length > 0) return locs[0].id;
  }

  return null;
}

/**
 * Dedicated AI/LLM rate-limit (per-user AND per-location/agency) + `aiSpendingLimitCents`
 * enforcement middleware for all 6 AI endpoints.
 */
export function createAiGuardMiddleware(options: {
  endpointTag: string;
  estimatedCostCents?: number | ((req: RateLimitedRequest) => number);
  limiter?: RateLimiter;
}): RequestHandler {
  const limiter = options.limiter ?? aiRateLimiter;

  return asyncHandler<RateLimitedRequest>(async (req, res: Response, next: NextFunction) => {
    const ip = getRequestClientIp(req);
    const userId = req.auth?.sub || `ip:${ip}`;
    const locationId = resolveAiLocationId(req);
    const scopeKey = locationId
      ? `loc:${locationId}`
      : req.crmAgency?.id || req.params?.agencyId
        ? `agency:${req.crmAgency?.id || req.params.agencyId}`
        : `platform:${userId}`;

    // 1. Per-user AI rate limit
    const userCheck = await limiter.consumeAsync(`ai:usr:${userId}`);
    if (!userCheck.allowed) {
      res.setHeader('X-RateLimit-Limit', String(limiter.limit));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(userCheck.retryAfterSeconds));
      dbRepo.appendAuditLog({
        actorId: req.auth?.sub ?? null,
        actorEmail: req.auth?.email ?? 'anonymous',
        actorRole: req.auth?.role ?? 'unauthenticated',
        action: 'AI_RATE_LIMIT_EXCEEDED',
        category: 'llm',
        resource: req.originalUrl,
        status: 'warning',
        ipAddress: ip,
        latencyMs: 1,
        metadata: { endpointTag: options.endpointTag, bucket: 'user', retryAfterSeconds: userCheck.retryAfterSeconds },
      });
      res.status(429).json({
        error: `AI request rate limit exceeded. Try again in ${userCheck.retryAfterSeconds}s.`,
      });
      return;
    }

    // 2. Per-location/agency AI rate limit (only distinct when scopeKey is tenant-scoped)
    let remaining = userCheck.remaining;
    if (locationId || req.crmAgency?.id || req.params?.agencyId) {
      const tenantCheck = await limiter.consumeAsync(`ai:tenant:${scopeKey}`);
      remaining = Math.min(remaining, tenantCheck.remaining);
      if (!tenantCheck.allowed) {
        res.setHeader('X-RateLimit-Limit', String(limiter.limit));
        res.setHeader('X-RateLimit-Remaining', '0');
        res.setHeader('Retry-After', String(tenantCheck.retryAfterSeconds));
        dbRepo.appendAuditLog({
          actorId: req.auth?.sub ?? null,
          actorEmail: req.auth?.email ?? 'anonymous',
          actorRole: req.auth?.role ?? 'unauthenticated',
          action: 'AI_TENANT_RATE_LIMIT_EXCEEDED',
          category: 'llm',
          resource: req.originalUrl,
          status: 'warning',
          ipAddress: ip,
          latencyMs: 1,
          metadata: {
            endpointTag: options.endpointTag,
            scopeKey,
            locationId: locationId || undefined,
            retryAfterSeconds: tenantCheck.retryAfterSeconds,
          },
        });
        res.status(429).json({
          error: `Workspace AI rate limit exceeded. Try again in ${tenantCheck.retryAfterSeconds}s.`,
        });
        return;
      }
    }

    res.setHeader('X-RateLimit-Limit', String(limiter.limit));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    // 3. Monthly AI Spending Limit enforcement (`aiSpendingLimitCents`)
    const costCents =
      typeof options.estimatedCostCents === 'function'
        ? options.estimatedCostCents(req)
        : (options.estimatedCostCents ?? 1);

    if (locationId && costCents > 0) {
      const budget = crmStore.checkAndConsumeAiSpendingLimit({
        locationId,
        costCents,
        description: `AI Endpoint (${options.endpointTag})`,
      });
      if (!budget.ok) {
        dbRepo.appendAuditLog({
          actorId: req.auth?.sub ?? null,
          actorEmail: req.auth?.email ?? 'anonymous',
          actorRole: req.auth?.role ?? 'unauthenticated',
          action: 'AI_SPENDING_LIMIT_EXCEEDED',
          category: 'llm',
          resource: req.originalUrl,
          status: 'warning',
          ipAddress: ip,
          latencyMs: 1,
          metadata: {
            endpointTag: options.endpointTag,
            locationId,
            spentMonthCents: budget.spentMonthCents,
            spendingLimitCents: budget.spendingLimitCents,
          },
        });
        res.status(402).json({
          error: 'AI monthly spending limit exceeded for this sub-account',
          code: 'AI_SPENDING_LIMIT_EXCEEDED',
          spentMonthCents: budget.spentMonthCents,
          spendingLimitCents: budget.spendingLimitCents,
        });
        return;
      }
    }

    next();
  });
}
