import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it, beforeEach } from 'node:test';
import express, { NextFunction, Request, Response } from 'express';
import {
  AGENCY_NAV_MODULES,
  AGENCY_SETTINGS_NAV,
  CRM_SHELL_TRANSLATIONS,
  QUICK_ACTION_KEYS,
  SUB_ACCOUNT_NAV_MODULES,
  SUB_ACCOUNT_SETTINGS_NAV,
  UserRole,
  isValidAdminSpaRoute,
  resolveAgencyRoute,
  resolveSubAccountRoute,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { signJwt, verifyJwt } from '../security/crypto-shield';
import { createCrmFoundationRouter } from '../routes/crm-foundation';
import { createCrmShellRouter } from '../routes/crm-shell';

interface AuthedReq extends Request {
  auth?: ReturnType<typeof verifyJwt> extends infer T ? Exclude<T, null> : never;
}

async function startTestApp() {
  const app = express();
  app.use(express.json());

  const requireAuth = (req: AuthedReq, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const claims = verifyJwt(authHeader.slice(7).trim(), env.JWT_SECRET);
    if (!claims) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    req.auth = claims;
    next();
  };

  app.use('/api/v1', createCrmShellRouter(requireAuth));
  app.use('/api/v1', createCrmFoundationRouter(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { server, baseUrl };
}

describe('S02-GLOBAL-SHELL — Navigation Registry, i18n, SPA Routing & Shell APIs', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
  });

  it('defines exact GoHighLevel v2 module and settings counts', () => {
    assert.equal(SUB_ACCOUNT_NAV_MODULES.length, 18);
    assert.equal(SUB_ACCOUNT_SETTINGS_NAV.length, 23);
    assert.equal(AGENCY_NAV_MODULES.length, 20);
    assert.equal(AGENCY_SETTINGS_NAV.length, 22);
    assert.equal(QUICK_ACTION_KEYS.length, 6);

    const uniqueSub = new Set(SUB_ACCOUNT_NAV_MODULES.map((m) => m.key));
    const uniqueSubSettings = new Set(SUB_ACCOUNT_SETTINGS_NAV.map((s) => s.key));
    const uniqueAgency = new Set(AGENCY_NAV_MODULES.map((m) => m.key));
    const uniqueAgencySettings = new Set(AGENCY_SETTINGS_NAV.map((s) => s.key));
    assert.equal(uniqueSub.size, 18);
    assert.equal(uniqueSubSettings.size, 23);
    assert.equal(uniqueAgency.size, 20);
    assert.equal(uniqueAgencySettings.size, 22);
  });

  it('maintains 100% pt-BR / es / en parity for shell dictionary', () => {
    const pt = CRM_SHELL_TRANSLATIONS['pt-BR'];
    const es = CRM_SHELL_TRANSLATIONS.es;
    const en = CRM_SHELL_TRANSLATIONS.en;

    const ptTopKeys = Object.keys(pt).sort();
    assert.deepEqual(Object.keys(es).sort(), ptTopKeys);
    assert.deepEqual(Object.keys(en).sort(), ptTopKeys);

    for (const loc of ['pt-BR', 'es', 'en'] as const) {
      const dict = CRM_SHELL_TRANSLATIONS[loc];
      assert.equal(Object.keys(dict.subAccountModules).length, 18);
      assert.equal(Object.keys(dict.agencyModules).length, 20);
      assert.equal(Object.keys(dict.subAccountSettings).length, 23);
      assert.equal(Object.keys(dict.agencySettings).length, 22);
      assert.equal(Object.keys(dict.quickActionCards).length, 6);
      for (const k of Object.keys(pt.subNav)) {
        assert.equal(typeof dict.subNav[k], 'string');
        assert.ok(dict.subNav[k].length > 0);
      }
    }
  });

  it('matches valid GHL v2 SPA routes and rejects invalid paths', () => {
    assert.equal(isValidAdminSpaRoute('/'), true);
    assert.equal(isValidAdminSpaRoute('/v2/location/diAa14bSgnmqrh5gxEml/dashboard'), true);
    assert.equal(isValidAdminSpaRoute('/v2/location/diAa14bSgnmqrh5gxEml/funnels-websites/funnels'), true);
    assert.equal(isValidAdminSpaRoute('/v2/location/diAa14bSgnmqrh5gxEml/settings/company'), true);
    assert.equal(isValidAdminSpaRoute('/v2/agency'), true);
    assert.equal(isValidAdminSpaRoute('/v2/agency/template-library'), true);
    assert.equal(isValidAdminSpaRoute('/v2/agency/settings/security'), true);
    assert.equal(isValidAdminSpaRoute('/unknown-page-xyz'), false);
    assert.equal(isValidAdminSpaRoute('/api/v1/unknown'), false);
  });

  it('QA-01: keeps single-view modules free of redundant header tabs and resolves all GHL aliases/prefixes', () => {
    const singleViewKeys = ['launchpad', 'dashboard', 'ai_studio', 'media_storage'];
    for (const key of singleViewKeys) {
      const mod = SUB_ACCOUNT_NAV_MODULES.find((m) => m.key === key);
      assert.ok(mod, `Expected module ${key}`);
      assert.equal(mod.tabs.length, 0, `Module ${key} must have 0 redundant header tabs`);
    }

    assert.deepEqual(resolveSubAccountRoute('/ai-studio'), {
      mode: 'sub_account',
      moduleKey: 'ai_studio',
      canonicalSubPath: '/vibe',
    });
    assert.deepEqual(resolveSubAccountRoute('/launchpad'), {
      mode: 'sub_account',
      moduleKey: 'launchpad',
      canonicalSubPath: '/ask-ai',
    });
    assert.deepEqual(resolveSubAccountRoute('/sites'), {
      mode: 'sub_account',
      moduleKey: 'sites',
      canonicalSubPath: '/funnels-websites/funnels',
    });
    assert.equal(resolveSubAccountRoute('/dashboard/system').moduleKey, 'dashboard');
    assert.equal(resolveSubAccountRoute('/ai-agents/get-started').moduleKey, 'ai_agents');
    assert.equal(resolveSubAccountRoute('/ai-agents/voice-ai').moduleKey, 'ai_agents');
    assert.equal(resolveSubAccountRoute('/memberships/client-portal').moduleKey, 'memberships');
    assert.equal(resolveSubAccountRoute('/memberships/client-portal/dashboard').moduleKey, 'memberships');
    assert.equal(resolveSubAccountRoute('/automation/workflows/settings').moduleKey, 'automation');
    assert.equal(resolveSubAccountRoute('/payments/settings/notifications').moduleKey, 'payments');
    assert.equal(resolveSubAccountRoute('/form-builder/list').moduleKey, 'sites');
    assert.equal(resolveSubAccountRoute('/tasks').moduleKey, 'contacts');
    assert.equal(resolveSubAccountRoute('/businesses').moduleKey, 'contacts');
    assert.equal(resolveSubAccountRoute('/integration').moduleKey, 'app_marketplace');
    assert.equal(resolveSubAccountRoute('/marketplace/installed').moduleKey, 'app_marketplace');

    const aiEngineSetting = resolveSubAccountRoute('/settings/ai-engine');
    assert.equal(aiEngineSetting.mode, 'sub_account_settings');
    assert.equal(aiEngineSetting.settingKey, 'ai_engine');

    const crmSettings = resolveSubAccountRoute('/crm-settings');
    assert.equal(crmSettings.mode, 'sub_account_settings');
    assert.equal(crmSettings.settingKey, 'opportunities_pipelines');

    const rootSettings = resolveSubAccountRoute('/settings');
    assert.equal(rootSettings.mode, 'sub_account_settings');
    assert.equal(rootSettings.settingKey, 'business_profile');

    // Agency route resolution
    assert.equal(resolveAgencyRoute('/ask-ai').moduleKey, 'ask_ai_agency');
    assert.equal(resolveAgencyRoute('/launchpad').moduleKey, 'launchpad');
    assert.equal(resolveAgencyRoute('/accounts').moduleKey, 'sub_accounts');
    assert.equal(resolveAgencyRoute('/template-library').moduleKey, 'template_library');

    const agencyReselling = resolveAgencyRoute('/settings/reselling');
    assert.equal(agencyReselling.mode, 'agency_settings');
    assert.equal(agencyReselling.settingKey, 'reselling');

    const agencyAiEngine = resolveAgencyRoute('/settings/ai-engine');
    assert.equal(agencyAiEngine.mode, 'agency_settings');
    assert.equal(agencyAiEngine.settingKey, 'ai_engine');
  });

  it('serves search, notifications, changelog, QR code, and pin/default preferences', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const admin = dbRepo.listUsers().find((u) => u.role === UserRole.ADMIN);
      assert.ok(admin, 'Expected seeded admin user');
      const token = signJwt(
        { sub: admin.id, email: admin.email, role: admin.role, tv: 0 },
        env.JWT_SECRET,
        600
      );
      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      const locId = 'diAa14bSgnmqrh5gxEml';

      // Search
      const searchRes = await fetch(
        `${baseUrl}/api/v1/locations/${locId}/search?q=funis&scope=all&locale=pt-BR`,
        { headers }
      );
      assert.equal(searchRes.status, 200);
      const searchJson = (await searchRes.json()) as { results: Array<{ title: string }> };
      assert.ok(searchJson.results.length > 0);

      const appsRes = await fetch(
        `${baseUrl}/api/v1/locations/${locId}/search?scope=apps&locale=en`,
        { headers }
      );
      assert.equal(appsRes.status, 200);
      const appsJson = (await appsRes.json()) as { results: Array<{ category: string }> };
      assert.ok(appsJson.results.every((r) => r.category === 'apps'));

      // Notifications + mark all read
      const notifRes = await fetch(`${baseUrl}/api/v1/notifications?locale=en`, { headers });
      assert.equal(notifRes.status, 200);
      const notifJson = (await notifRes.json()) as { unreadCount: number };
      assert.ok(notifJson.unreadCount > 0);

      const readRes = await fetch(`${baseUrl}/api/v1/notifications/read-all`, {
        method: 'POST',
        headers,
      });
      assert.equal(readRes.status, 200);
      const readJson = (await readRes.json()) as { unreadCount: number };
      assert.equal(readJson.unreadCount, 0);

      // Changelog
      const chgRes = await fetch(`${baseUrl}/api/v1/changelog?locale=es`, { headers });
      assert.equal(chgRes.status, 200);
      const chgJson = (await chgRes.json()) as { entries: Array<{ id: string }> };
      assert.ok(chgJson.entries.length >= 2);

      // Signed mobile QR code
      const qrRes = await fetch(`${baseUrl}/api/v1/profile/mobile-qr`, { headers });
      assert.equal(qrRes.status, 200);
      const qrJson = (await qrRes.json()) as { qrDataUrl: string; expiresInSeconds: number };
      assert.ok(qrJson.qrDataUrl.startsWith('data:image/png;base64,'));
      assert.equal(qrJson.expiresInSeconds, 300);

      // Pin & Default Home preferences
      const pinRes = await fetch(`${baseUrl}/api/v1/locations/${locId}/pin`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ pinned: true }),
      });
      assert.equal(pinRes.status, 200);

      const defRes = await fetch(`${baseUrl}/api/v1/locations/${locId}/default`, {
        method: 'PATCH',
        headers,
      });
      assert.equal(defRes.status, 200);

      const prefRes = await fetch(`${baseUrl}/api/v1/locations/preferences`, { headers });
      assert.equal(prefRes.status, 200);
      const prefJson = (await prefRes.json()) as {
        pinnedLocationIds: string[];
        defaultLocationId: string | null;
      };
      assert.ok(prefJson.pinnedLocationIds.includes(locId));
      assert.equal(prefJson.defaultLocationId, locId);
    } finally {
      server.close();
    }
  });

  it('enforces RBAC and writes audit log for Login As impersonation and exit', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const users = dbRepo.listUsers();
      const admin = users.find((u) => u.role === UserRole.ADMIN);
      const nonAdmin = users.find((u) => u.role !== UserRole.ADMIN);
      assert.ok(admin && nonAdmin, 'Expected seeded admin and non-admin users');

      const adminToken = signJwt(
        { sub: admin.id, email: admin.email, role: admin.role, tv: 0 },
        env.JWT_SECRET,
        600
      );
      const userToken = signJwt(
        { sub: nonAdmin.id, email: nonAdmin.email, role: nonAdmin.role, tv: 0 },
        env.JWT_SECRET,
        600
      );

      // Non-admin must be blocked with 403
      const blocked = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${userToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserId: admin.id }),
      });
      assert.equal(blocked.status, 403);

      // Admin impersonates non-admin
      const okRes = await fetch(`${baseUrl}/api/v1/auth/impersonate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          targetUserId: nonAdmin.id,
          locationId: 'diAa14bSgnmqrh5gxEml',
        }),
      });
      assert.equal(okRes.status, 200);
      const imp = (await okRes.json()) as {
        token: string;
        restoreToken: string;
        user: { id: string };
      };
      assert.equal(imp.user.id, nonAdmin.id);
      assert.ok(imp.restoreToken.length > 10);

      // Exit impersonation restores admin
      const exitRes = await fetch(`${baseUrl}/api/v1/auth/impersonate/exit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${imp.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ restoreToken: imp.restoreToken }),
      });
      assert.equal(exitRes.status, 200);
      const restored = (await exitRes.json()) as { user: { id: string } };
      assert.equal(restored.user.id, admin.id);

      const logs = dbRepo.listAuditLogs({ limit: 20 });
      assert.ok(logs.some((l) => l.action === 'USER_IMPERSONATED'));
      assert.ok(logs.some((l) => l.action === 'USER_IMPERSONATION_ENDED'));
      assert.ok(logs.some((l) => l.action === 'IMPERSONATION_DENIED'));
    } finally {
      server.close();
    }
  });
});
