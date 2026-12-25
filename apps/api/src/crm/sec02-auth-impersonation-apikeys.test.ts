import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, it } from 'node:test';
import express, { Response } from 'express';
import { UserRole, UserStatus } from '@kore-base/shared';
import { env } from '../config/env';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { createAuthMiddlewares, AuthenticatedRequest } from '../security/auth-middleware';
import { canAccessLocationModule } from '../security/crm-rbac';
import {
  encryptSecretAtRest,
  generateBackupCodes,
  generateTotpSecret,
  signJwt,
  verifyJwt,
} from '../security/crypto-shield';
import { createCrmFoundationRouter } from '../routes/crm-foundation';
import { createCrmShellRouter } from '../routes/crm-shell';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

async function startSec02TestApp() {
  const app = express();
  app.use(express.json());

  const {
    requireAuth,
    requireScopedAuth,
    requireInteractiveSession,
    requireNonImpersonatedSession,
    requireAdmin,
  } = createAuthMiddlewares({
    sessionCookieName: 'kore_session',
    parseCookies: () => ({}),
    clearSessionCookie: () => undefined,
    getClientIp: () => '127.0.0.1',
  });

  // Scoped API-key eligible endpoints
  app.get(
    '/api/dashboard/metrics',
    ...requireScopedAuth('metrics:read'),
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({ ok: true, endpoint: 'metrics' });
    }
  );
  app.post(
    '/api/storage/upload',
    ...requireScopedAuth('storage:write'),
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({ ok: true, endpoint: 'upload' });
    }
  );

  // Interactive-only + non-impersonated sensitive endpoints
  app.post(
    '/api/profile/password',
    requireAuth,
    requireInteractiveSession,
    requireNonImpersonatedSession,
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({ ok: true });
    }
  );
  app.patch(
    '/api/settings',
    requireAuth,
    requireInteractiveSession,
    requireNonImpersonatedSession,
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({ ok: true });
    }
  );
  app.get(
    '/api/logs',
    requireAuth,
    requireInteractiveSession,
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({ ok: true });
    }
  );

  app.use('/api/v1', createCrmShellRouter(requireAuth));
  app.use('/api/v1', createCrmFoundationRouter(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

describe('SEC-02 — Impersonation Hardening, API Key Deny-by-Default, 2FA Revocation, Pin Preferences & Sandbox Defaults', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
  });

  it('C-01: blocks agency_admin from impersonating system ADMIN, agency_owner, cross-tenant users, or omitting locationId; enforces act claim, exit binding, and replay guard', async () => {
    const { server, baseUrl } = await startSec02TestApp();
    try {
      const suffix = Date.now().toString(36);
      const sysAdmin = dbRepo.listUsers().find((u) => u.role === UserRole.ADMIN)!;
      assert.ok(sysAdmin);

      const agencyOwner = await dbRepo.createUser({
        name: 'Agency A Owner',
        email: `owner-a-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
        locale: 'pt-BR',
        department: 'Agency A',
      });
      const agencyAdmin = await dbRepo.createUser({
        name: 'Agency A Admin',
        email: `admin-a-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
        locale: 'pt-BR',
        department: 'Agency A',
      });
      const subUserA = await dbRepo.createUser({
        name: 'Sub User A',
        email: `sub-a-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
        locale: 'pt-BR',
        department: 'Agency A',
      });
      const outsiderB = await dbRepo.createUser({
        name: 'Outsider B',
        email: `outsider-b-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
        locale: 'pt-BR',
        department: 'Agency B',
      });

      const agencyA = crmStore.createAgency({
        name: `Agency A ${suffix}`,
        ownerUserId: agencyOwner.id,
      });
      crmStore.upsertAgencyMember(agencyA.id, agencyAdmin.id, 'agency_admin');
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: agencyOwner.id,
        friendlyName: 'Location A',
      });
      crmStore.upsertLocationMember({
        locationId: locA.id,
        userId: subUserA.id,
        role: 'ACCOUNT_USER',
      });

      const agencyB = crmStore.createAgency({
        name: `Agency B ${suffix}`,
        ownerUserId: outsiderB.id,
      });
      crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: outsiderB.id,
        friendlyName: 'Location B',
      });

      const agencyAdminToken = signJwt(
        {
          sub: agencyAdmin.id,
          email: agencyAdmin.email,
          role: agencyAdmin.role,
          tv: dbRepo.getTokenVersion(agencyAdmin.id),
        },
        env.JWT_SECRET,
        600
      );
      const outsiderToken = signJwt(
        {
          sub: outsiderB.id,
          email: outsiderB.email,
          role: outsiderB.role,
          tv: dbRepo.getTokenVersion(outsiderB.id),
        },
        env.JWT_SECRET,
        600
      );

      // 1. Omitting locationId as non-system admin must be blocked (403)
      const noLocRes = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${agencyAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserId: subUserA.id }),
      });
      assert.equal(noLocRes.status, 403);

      // 2. Impersonating system ADMIN must be strictly forbidden (403)
      const adminTargetRes = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${agencyAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserId: sysAdmin.id, locationId: locA.id }),
      });
      assert.equal(adminTargetRes.status, 403);

      // 3. Impersonating higher-privilege agency_owner must be blocked (403)
      const ownerTargetRes = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${agencyAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserId: agencyOwner.id, locationId: locA.id }),
      });
      assert.equal(ownerTargetRes.status, 403);

      // 4. Cross-tenant impersonation of Agency B user must be blocked (403)
      const crossTenantRes = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${agencyAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserId: outsiderB.id, locationId: locA.id }),
      });
      assert.equal(crossTenantRes.status, 403);

      // 5. Legitimate impersonation of same-location ACCOUNT_USER succeeds with `act` claim
      const okRes = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${agencyAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserId: subUserA.id, locationId: locA.id }),
      });
      assert.equal(okRes.status, 200);
      const impBody = (await okRes.json()) as {
        token: string;
        restoreToken: string;
        user: { id: string };
      };
      assert.equal(impBody.user.id, subUserA.id);
      const decodedImp = verifyJwt(impBody.token, env.JWT_SECRET);
      assert.ok(decodedImp?.act, 'impersonation JWT must include RFC 8693 act claim');
      assert.equal(decodedImp?.act?.sub, agencyAdmin.id);

      // 6. Sensitive credential mutation while impersonating must be blocked (403)
      const pwdWhileImp = await fetch(`${baseUrl}/api/profile/password`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${impBody.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ currentPassword: 'x', newPassword: 'y' }),
      });
      assert.equal(pwdWhileImp.status, 403);

      // 7. Nested impersonation must be blocked (403)
      const nestedRes = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${impBody.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserId: agencyOwner.id, locationId: locA.id }),
      });
      assert.equal(nestedRes.status, 403);

      // 8. Exit impersonation with mismatched user token must be blocked (403)
      const wrongUserExit = await fetch(`${baseUrl}/api/v1/auth/impersonate/exit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${outsiderToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ restoreToken: impBody.restoreToken }),
      });
      assert.equal(wrongUserExit.status, 403);

      // 9. Legitimate exit succeeds and issues tracked `sid` JWT
      const exitOk = await fetch(`${baseUrl}/api/v1/auth/impersonate/exit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${impBody.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ restoreToken: impBody.restoreToken }),
      });
      assert.equal(exitOk.status, 200);
      const exitBody = (await exitOk.json()) as { token: string; user: { id: string } };
      assert.equal(exitBody.user.id, agencyAdmin.id);
      const decodedRestored = verifyJwt(exitBody.token, env.JWT_SECRET);
      assert.ok(decodedRestored?.sid, 'restored JWT should include a tracked device session sid');

      // 10. Replaying the same restoreToken must be rejected (401)
      const replayExit = await fetch(`${baseUrl}/api/v1/auth/impersonate/exit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${impBody.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ restoreToken: impBody.restoreToken }),
      });
      assert.equal(replayExit.status, 401);
    } finally {
      server.close();
    }
  });

  it('C-02: enforces deny-by-default for kb_live_ API keys outside explicitly scoped endpoints', async () => {
    const { server, baseUrl } = await startSec02TestApp();
    try {
      const admin = dbRepo.listUsers().find((u) => u.role === UserRole.ADMIN)!;
      assert.ok(admin);

      const { rawKey } = dbRepo.createApiKey({
        name: 'Metrics Only Key',
        ownerId: admin.id,
        ownerEmail: admin.email,
        organizationId: null,
        scopes: ['metrics:read'],
        expiresInDays: 30,
      });

      // Allowed: explicitly scoped metrics:read route
      const allowedRes = await fetch(`${baseUrl}/api/dashboard/metrics`, {
        headers: { 'x-api-key': rawKey },
      });
      assert.equal(allowedRes.status, 200);

      // Blocked: scoped route requiring a different scope (storage:write)
      const wrongScopeRes = await fetch(`${baseUrl}/api/storage/upload`, {
        method: 'POST',
        headers: { 'x-api-key': rawKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(wrongScopeRes.status, 403);

      // Blocked by default: /api/v1/* CRM routes via x-api-key AND Bearer kb_live_
      const crmRes = await fetch(`${baseUrl}/api/v1/locations/preferences`, {
        headers: { 'x-api-key': rawKey },
      });
      assert.equal(crmRes.status, 403);

      const crmBearerRes = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${rawKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId: admin.id }),
      });
      assert.equal(crmBearerRes.status, 403);

      // Blocked by default: /api/profile/password, /api/settings, /api/logs
      for (const [method, url] of [
        ['POST', '/api/profile/password'],
        ['PATCH', '/api/settings'],
        ['GET', '/api/logs'],
      ] as const) {
        const res = await fetch(`${baseUrl}${url}`, {
          method,
          headers: { 'x-api-key': rawKey, 'Content-Type': 'application/json' },
          ...(method !== 'GET' ? { body: JSON.stringify({}) } : {}),
        });
        assert.equal(res.status, 403, `API key must be blocked on ${method} ${url}`);
      }
    } finally {
      server.close();
    }
  });

  it('H-05: activateTotpMfa and disableTotpMfa revoke all existing device sessions and refresh tokens', async () => {
    const suffix = Date.now().toString(36);
    const user = await dbRepo.createUser({
      name: 'MFA User',
      email: `mfa-${suffix}@test.local`,
      passwordPlain: 'StrongPass#1234',
      role: UserRole.CLIENT,
      status: UserStatus.ACTIVE,
      locale: 'pt-BR',
      department: 'Security',
    });

    const initialTv = dbRepo.getTokenVersion(user.id);
    const ses1 = dbRepo.createDeviceSession({
      userId: user.id,
      ipAddress: '127.0.0.1',
      userAgent: 'Chrome/130 Windows',
    });
    assert.equal(dbRepo.validateAndTouchSession(ses1.sessionId, user.id), true);

    const secretEnc = encryptSecretAtRest(generateTotpSecret(), env.JWT_SECRET);
    const { codeHashes } = generateBackupCodes(4);
    dbRepo.activateTotpMfa(user.id, secretEnc, codeHashes, Math.floor(Date.now() / 30000));

    assert.equal(dbRepo.getTokenVersion(user.id), initialTv + 1);
    assert.equal(
      dbRepo.validateAndTouchSession(ses1.sessionId, user.id),
      false,
      'activateTotpMfa must revoke existing device sessions'
    );
    assert.equal(
      dbRepo.rotateRefreshSession(ses1.rawRefreshToken, '127.0.0.1').status,
      'invalid',
      'revoked refresh token must not rotate after 2FA activation'
    );

    const ses2 = dbRepo.createDeviceSession({
      userId: user.id,
      ipAddress: '127.0.0.1',
      userAgent: 'Chrome/130 Windows',
    });
    assert.equal(dbRepo.validateAndTouchSession(ses2.sessionId, user.id), true);

    dbRepo.disableTotpMfa(user.id);
    assert.equal(dbRepo.getTokenVersion(user.id), initialTv + 2);
    assert.equal(
      dbRepo.validateAndTouchSession(ses2.sessionId, user.id),
      false,
      'disableTotpMfa must revoke existing device sessions'
    );

    // Static verification that server.ts issues sid + rotates both cookies on password/2FA changes
    const serverSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps', 'api', 'src', 'server.ts'),
      'utf8'
    );
    const passwordBlock = serverSrc.slice(
      serverSrc.indexOf("'/api/profile/password'"),
      serverSrc.indexOf("'/api/profile/2fa/setup'")
    );
    assert.match(passwordBlock, /requireInteractiveSession/);
    assert.match(passwordBlock, /requireNonImpersonatedSession/);
    assert.match(passwordBlock, /createDeviceSession/);
    assert.match(passwordBlock, /setRefreshCookie/);

    const mfaEnableBlock = serverSrc.slice(
      serverSrc.indexOf("'/api/profile/2fa/enable'"),
      serverSrc.indexOf("'/api/profile/2fa/disable'")
    );
    assert.match(mfaEnableBlock, /requireInteractiveSession/);
    assert.match(mfaEnableBlock, /requireNonImpersonatedSession/);
    assert.match(mfaEnableBlock, /createDeviceSession/);
    assert.match(mfaEnableBlock, /setRefreshCookie/);
  });

  it('M-05: pinning or setting default location never fabricates permanent ACCOUNT_ADMIN locationMembers', async () => {
    const suffix = Date.now().toString(36);
    const tempAgencyAdmin = await dbRepo.createUser({
      name: 'Temp Agency Admin',
      email: `temp-ag-${suffix}@test.local`,
      passwordPlain: 'StrongPass#1234',
      role: UserRole.CLIENT,
      status: UserStatus.ACTIVE,
      locale: 'pt-BR',
      department: 'Agency',
    });

    const agency = crmStore.createAgency({
      name: `Pin Guard Agency ${suffix}`,
      ownerUserId: 'usr_admin_01',
    });
    crmStore.upsertAgencyMember(agency.id, tempAgencyAdmin.id, 'agency_admin');
    const loc = crmStore.createLocation({
      agencyId: agency.id,
      ownerUserId: 'usr_admin_01',
      friendlyName: 'Protected Location',
    });

    assert.equal(crmStore.getLocationMember(loc.id, tempAgencyAdmin.id), null);

    // Pin and set default as agency_admin
    const pinPrefs = crmStore.toggleLocationPin(loc.id, tempAgencyAdmin.id, true);
    assert.ok(pinPrefs?.pinnedLocationIds.includes(loc.id));
    const defPrefs = crmStore.setDefaultLocation(loc.id, tempAgencyAdmin.id);
    assert.equal(defPrefs?.defaultLocationId, loc.id);

    // Must NOT have created a locationMembers record!
    assert.equal(
      crmStore.getLocationMember(loc.id, tempAgencyAdmin.id),
      null,
      'toggleLocationPin/setDefaultLocation must not fabricate a locationMembers ACCOUNT_ADMIN record'
    );

    const prefs = crmStore.getUserLocationPreferences(tempAgencyAdmin.id);
    assert.deepEqual(prefs.pinnedLocationIds, [loc.id]);
    assert.equal(prefs.defaultLocationId, loc.id);

    // Once removed from the agency (agencyMember === null), user retains ZERO access to the location
    const hasAccessAfterRemoval = canAccessLocationModule({
      actorSystemRole: UserRole.CLIENT,
      agencyMember: null,
      locationMember: crmStore.getLocationMember(loc.id, tempAgencyAdmin.id),
      module: 'contacts',
      action: 'read',
    });
    assert.equal(hasAccessAfterRemoval, false);
  });

  it('M-07-SANDBOX: AUTH_DEV_TOKEN_PREVIEW and OAUTH_DEV_SANDBOX default to false (opt-in)', () => {
    const envSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps', 'api', 'src', 'config', 'env.ts'),
      'utf8'
    );
    assert.match(
      envSrc,
      /AUTH_DEV_TOKEN_PREVIEW:\s*!IS_PRODUCTION\s*&&\s*parseBoolean\(process\.env\.AUTH_DEV_TOKEN_PREVIEW,\s*false\)/
    );
    assert.match(
      envSrc,
      /OAUTH_DEV_SANDBOX:\s*!IS_PRODUCTION\s*&&\s*parseBoolean\(process\.env\.OAUTH_DEV_SANDBOX,\s*false\)/
    );
  });
});
