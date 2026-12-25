import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ApiKeyScope, ApiKeyView, UserRole, UserStatus } from '@kore-base/shared';
import { env } from '../config/env';
import { dbRepo } from '../db/repository';
import { canAccessResource, JwtClaims, verifyJwt } from './crypto-shield';

export interface AuthenticatedRequest extends Request {
  auth?: JwtClaims;
  apiKey?: ApiKeyView;
  authViaCookie?: boolean;
  rawBody?: Buffer;
  requestId?: string;
}

export interface AuthMiddlewareOptions {
  sessionCookieName: string;
  parseCookies: (cookieHeader: string | undefined) => Record<string, string>;
  clearSessionCookie: (res: Response) => void;
  getClientIp: (req: Request) => string;
}

/**
 * Builds deny-by-default authentication, scoped API key, interactive session,
 * anti-impersonation, and RBAC middlewares for Express routes.
 *
 * Security model (SEC-02 / C-01 & C-02):
 * - `requireAuth` rejects `kb_live_...` API keys by default so machine tokens
 *   can NEVER bypass scopes on `/api/v1/*`, `/api/profile/*`, `/api/users`
 *   mutations, `/api/settings`, `/api/admin/*`, `/api/logs`, etc.
 * - `requireScopedAuth(scope)` explicitly opts a route into `kb_live_...` API
 *   key authentication AND enforces the required least-privilege scope.
 * - `requireInteractiveSession` blocks `req.apiKey` (defense-in-depth).
 * - `requireNonImpersonatedSession` blocks JWTs carrying the `act` impersonation
 *   claim from performing credential, 2FA, session, API-key, or admin mutations.
 */
export function createAuthMiddlewares(options: AuthMiddlewareOptions) {
  const { sessionCookieName, parseCookies, clearSessionCookie, getClientIp } = options;

  const authenticateRequest =
    (allowApiKey: boolean): RequestHandler =>
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      const header = req.headers.authorization;
      const apiKeyHeader = req.headers['x-api-key'];
      const rawApiKeyCandidate =
        typeof apiKeyHeader === 'string' && apiKeyHeader.startsWith('kb_live_')
          ? apiKeyHeader.trim()
          : header && header.startsWith('Bearer kb_live_')
            ? header.slice('Bearer '.length).trim()
            : '';

      // Branch A: Scoped Machine API Key Authentication (`kb_live_...`)
      if (rawApiKeyCandidate) {
        if (!allowApiKey) {
          dbRepo.appendAuditLog({
            actorId: null,
            actorEmail: 'apikey',
            actorRole: 'apikey',
            action: 'API_KEY_ENDPOINT_DENIED',
            category: 'security',
            resource: req.originalUrl,
            status: 'warning',
            ipAddress: getClientIp(req),
            latencyMs: 1,
            metadata: { keyPrefix: `${rawApiKeyCandidate.slice(0, 16)}...` },
          });
          res.status(403).json({
            error:
              'API keys are not permitted on this endpoint; an interactive user session or explicit scope is required',
          });
          return;
        }

        const verifiedKey = dbRepo.verifyScopedApiKey(rawApiKeyCandidate);
        if (!verifiedKey) {
          res.status(401).json({ error: 'Invalid, expired, or revoked API key' });
          return;
        }
        const owner = dbRepo.findStoredUserById(verifiedKey.ownerId);
        if (!owner || owner.status === UserStatus.SUSPENDED) {
          res.status(403).json({ error: 'API key owner account is suspended or removed' });
          return;
        }
        req.apiKey = verifiedKey;
        req.auth = {
          sub: owner.id,
          email: owner.email,
          role: owner.role,
          tv: owner.tokenVersion ?? 0,
          iat: 0,
          exp: 0,
          iss: 'kore-api-key',
        };
        next();
        return;
      }

      // Branch B: Interactive User JWT (Bearer header or HttpOnly cookie)
      let token = '';
      let viaCookie = false;

      if (header && header.startsWith('Bearer ')) {
        token = header.slice('Bearer '.length).trim();
      } else {
        const cookies = parseCookies(req.headers.cookie);
        if (cookies[sessionCookieName]) {
          token = cookies[sessionCookieName];
          viaCookie = true;
        }
      }

      if (!token) {
        res.status(401).json({ error: 'Authentication token required' });
        return;
      }

      if (viaCookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        const fetchSite = req.headers['sec-fetch-site'];
        if (typeof fetchSite === 'string' && fetchSite !== 'same-origin' && fetchSite !== 'none') {
          res.status(403).json({ error: 'Cross-site cookie request blocked' });
          return;
        }
      }

      const claims = verifyJwt(token, env.JWT_SECRET);
      if (!claims) {
        if (viaCookie) clearSessionCookie(res);
        res.status(401).json({ error: 'Invalid or expired JWT token' });
        return;
      }

      const storedUser = dbRepo.findStoredUserById(claims.sub);
      if (!storedUser || storedUser.status === UserStatus.SUSPENDED) {
        if (viaCookie) clearSessionCookie(res);
        res.status(403).json({ error: 'Account suspended or removed' });
        return;
      }

      if ((storedUser.tokenVersion ?? 0) !== claims.tv) {
        if (viaCookie) clearSessionCookie(res);
        res.status(401).json({ error: 'Session revoked. Please sign in again.' });
        return;
      }

      if (claims.sid && !dbRepo.validateAndTouchSession(claims.sid, storedUser.id)) {
        if (viaCookie) clearSessionCookie(res);
        res.status(401).json({ error: 'Device session revoked or expired. Please sign in again.' });
        return;
      }

      req.authViaCookie = viaCookie;
      req.auth = {
        ...claims,
        role: storedUser.role,
        email: storedUser.email,
        tv: storedUser.tokenVersion ?? 0,
      };
      next();
    };

  /** Default authentication middleware: interactive user JWT only (API keys denied by default). */
  const requireAuth: RequestHandler = authenticateRequest(false);

  /** Blocks machine API keys from calling interactive account/credential management endpoints. */
  const requireInteractiveSession: RequestHandler = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    if (req.apiKey) {
      res.status(403).json({
        error: 'Interactive user session required (API keys cannot manage credentials or settings)',
      });
      return;
    }
    next();
  };

  /** Blocks impersonated sessions (`act` claim) from mutating credentials, 2FA, sessions, API keys or admin settings. */
  const requireNonImpersonatedSession: RequestHandler = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    if (req.auth?.act) {
      dbRepo.appendAuditLog({
        actorId: req.auth.act.sub,
        actorEmail: req.auth.act.email,
        actorRole: req.auth.act.role,
        action: 'IMPERSONATION_SENSITIVE_ACTION_BLOCKED',
        category: 'security',
        resource: req.originalUrl,
        status: 'warning',
        ipAddress: getClientIp(req),
        latencyMs: 1,
        metadata: { impersonatedUserId: req.auth.sub },
      });
      res.status(403).json({
        error: 'Sensitive credential, 2FA, and administrative mutations are blocked during impersonation',
      });
      return;
    }
    next();
  };

  /** Enforces least-privilege scope when authenticated via a `kb_live_...` API key. */
  const requireScope =
    (scope: ApiKeyScope): RequestHandler =>
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      if (!req.apiKey) {
        next();
        return;
      }
      if (!req.apiKey.scopes.includes(scope)) {
        dbRepo.appendAuditLog({
          actorId: req.auth?.sub || null,
          actorEmail: req.auth?.email || 'apikey',
          actorRole: 'apikey',
          action: 'API_KEY_SCOPE_DENIED',
          category: 'security',
          resource: req.originalUrl,
          status: 'warning',
          ipAddress: getClientIp(req),
          latencyMs: 1,
          metadata: { keyPrefix: req.apiKey.keyPrefix, requiredScope: scope },
        });
        res.status(403).json({ error: `API key lacks required scope: ${scope}` });
        return;
      }
      next();
    };

  /** Opts a route into `kb_live_...` API key auth and immediately enforces the required scope. */
  const requireScopedAuth = (scope: ApiKeyScope): RequestHandler[] => [
    authenticateRequest(true),
    requireScope(scope),
  ];

  const requireAdmin: RequestHandler = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    if (
      !req.auth ||
      !canAccessResource({
        actorRole: req.auth.role,
        actorId: req.auth.sub,
        requiredRole: UserRole.ADMIN,
      })
    ) {
      dbRepo.appendAuditLog({
        actorId: req.auth?.sub || null,
        actorEmail: req.auth?.email || 'unknown',
        actorRole: req.auth?.role || 'none',
        action: 'RBAC_ACCESS_DENIED',
        category: 'security',
        resource: req.originalUrl,
        status: 'error',
        ipAddress: getClientIp(req),
        latencyMs: 1,
        metadata: { requiredRole: UserRole.ADMIN },
      });
      res.status(403).json({ error: 'Forbidden: Administrator role required' });
      return;
    }
    next();
  };

  return {
    requireAuth,
    requireScopedAuth,
    requireInteractiveSession,
    requireNonImpersonatedSession,
    requireScope,
    requireAdmin,
  };
}
