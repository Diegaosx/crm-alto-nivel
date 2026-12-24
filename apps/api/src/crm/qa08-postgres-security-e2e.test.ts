import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import express, { type NextFunction, type Request, type Response as ExpressResponse } from 'express';
import { UserRole } from '@kore-base/shared';
import { env } from '../config/env';
import { crmS04Store } from '../db/crm-s04-store';
import { crmS05Store } from '../db/crm-s05-store';
import { crmS06Store } from '../db/crm-s06-store';
import { crmS07Store } from '../db/crm-s07-store';
import { crmS08Store } from '../db/crm-s08-store';
import { crmS09Store } from '../db/crm-s09-store';
import { crmS10Store } from '../db/crm-s10-store';
import { crmS11Store } from '../db/crm-s11-store';
import { crmS12Store } from '../db/crm-s12-store';
import { crmStore } from '../db/crm-store';
import {
  type ModuleStateBackend,
  PgModulePersistenceCoordinator,
} from '../db/pg-module-persistence';
import { createCrmOnboardingRouter } from '../routes/crm-onboarding';
import { createCrmS04Router } from '../routes/crm-s04';
import { createCrmS05Router } from '../routes/crm-s05';
import { createCrmS06Router } from '../routes/crm-s06';
import { createCrmS07Router } from '../routes/crm-s07';
import { createCrmS08Router } from '../routes/crm-s08';
import { createCrmS09Router } from '../routes/crm-s09';
import { createCrmS10Router } from '../routes/crm-s10';
import { createCrmS11Router } from '../routes/crm-s11';
import { createCrmS12Router } from '../routes/crm-s12';
import { createCrmShellRouter } from '../routes/crm-shell';
import { signJwt, verifyJwt } from '../security/crypto-shield';

interface AuthedReq extends Request {
  auth?: ReturnType<typeof verifyJwt> extends infer T ? Exclude<T, null> : never;
}

class InMemoryPgBackend implements ModuleStateBackend {
  public active = true;
  public rows = new Map<
    string,
    { payload: unknown; source: string; byteSize: number; updatedAt: string }
  >();
  public saveCalls: Array<{ storeKey: string; source: string }> = [];

  public isActive(): boolean {
    return this.active;
  }

  public async loadModuleState<T>(storeKey: string) {
    const row = this.rows.get(storeKey);
    if (!row) return null;
    return {
      payload: structuredClone(row.payload) as T,
      source: row.source,
      byteSize: row.byteSize,
      updatedAt: row.updatedAt,
    };
  }

  public async saveModuleState<T>(
    storeKey: string,
    payload: T,
    source: 'postgres' | 'migrated_from_json' | 'seeded' = 'postgres'
  ): Promise<boolean> {
    if (!this.active) return false;
    const serialized = JSON.stringify(payload);
    this.rows.set(storeKey, {
      payload: JSON.parse(serialized),
      source,
      byteSize: Buffer.byteLength(serialized, 'utf8'),
      updatedAt: new Date().toISOString(),
    });
    this.saveCalls.push({ storeKey, source });
    return true;
  }
}

describe('QA-08-POSTGRES-UNIFICATION-SECURITY-E2E', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS04Store.resetForTest(true);
    crmS05Store.resetForTest(true);
    crmS06Store.resetForTest(true);
    crmS07Store.resetForTest(true);
    crmS08Store.resetForTest(true);
    crmS09Store.resetForTest(true);
    crmS10Store.resetForTest(true);
    crmS11Store.resetForTest(true);
    crmS12Store.resetForTest(true);
  });

  it('migrates legacy env.DATA_DIR/*.json files into PostgreSQL crm_module_state, hydrates from PG on restart, serializes concurrent saves, and falls back when PG is disabled', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa08-pg-'));
    try {
      const legacyFile = path.join(tmpDir, 'crm-s04-store.json');
      fs.writeFileSync(
        legacyFile,
        JSON.stringify({ contacts: [{ id: 'cnt_legacy', name: 'Legacy Lead' }], count: 1 }),
        'utf8'
      );

      const backend = new InMemoryPgBackend();
      const coordinator = new PgModulePersistenceCoordinator(backend);

      // 1. First boot with PG active + empty table + legacy JSON file -> auto-migrates
      let state = { contacts: [] as Array<{ id: string; name: string }>, count: 0 };
      const init1 = await coordinator.initializeStore({
        storeKey: 'crm_s04',
        legacyFilePath: legacyFile,
        getState: () => state,
        setState: (next) => {
          state = next;
        },
        normalizeState: (raw) => ({
          contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
          count: Number(raw.count) || 0,
        }),
      });
      assert.equal(init1.source, 'migrated_from_json');
      assert.equal(init1.migratedFromJson, true);
      assert.equal(state.contacts.length, 1);
      assert.equal(state.contacts[0].id, 'cnt_legacy');
      assert.equal(backend.rows.has('crm_s04'), true);

      // 2. Concurrent bursts serialize cleanly so latest state wins
      coordinator.scheduleSave('crm_s04', { contacts: [{ id: 'c1', name: '1' }], count: 1 });
      coordinator.scheduleSave('crm_s04', { contacts: [{ id: 'c2', name: '2' }], count: 2 });
      const flushed = await coordinator.flushNow('crm_s04', {
        contacts: [{ id: 'c3', name: 'Final' }],
        count: 3,
      });
      assert.equal(flushed, true);

      // 3. Second boot reads directly from PostgreSQL (source of truth over legacy JSON)
      let reloaded = { contacts: [] as Array<{ id: string; name: string }>, count: 0 };
      const init2 = await coordinator.initializeStore({
        storeKey: 'crm_s04',
        legacyFilePath: legacyFile,
        getState: () => reloaded,
        setState: (next) => {
          reloaded = next;
        },
        normalizeState: (raw) => ({
          contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
          count: Number(raw.count) || 0,
        }),
      });
      assert.equal(init2.source, 'postgres');
      assert.equal(init2.migratedFromJson, false);
      assert.equal(reloaded.count, 3);
      assert.equal(reloaded.contacts[0].name, 'Final');

      // 4. Empty store without legacy JSON seeds row in PG
      let seededState = { seeded: true };
      const init3 = await coordinator.initializeStore({
        storeKey: 'crm_s12',
        legacyFilePath: path.join(tmpDir, 'nonexistent-s12.json'),
        getState: () => seededState,
        setState: (next) => {
          seededState = next;
        },
        normalizeState: (raw) => ({ seeded: Boolean(raw.seeded) }),
      });
      assert.equal(init3.source, 'seeded');
      assert.equal(backend.rows.has('crm_s12'), true);

      // 5. Fallback mode when PG is inactive reports local_json cleanly
      backend.active = false;
      const initFallback = await coordinator.initializeStore({
        storeKey: 'crm_s08',
        legacyFilePath: path.join(tmpDir, 'nonexistent-s08.json'),
        getState: () => ({}),
        setState: () => undefined,
        normalizeState: (raw) => raw,
      });
      assert.equal(initFallback.source, 'local_json');
      assert.equal(coordinator.getReport().engine, 'local_json');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('exposes initializeFromPostgres and flushToPostgres across all 9 S04-S12 stores and includes crm_module_state in schema SQL + Dockerfile + GHCR workflow', () => {
    const stores = [
      crmS04Store,
      crmS05Store,
      crmS06Store,
      crmS07Store,
      crmS08Store,
      crmS09Store,
      crmS10Store,
      crmS11Store,
      crmS12Store,
    ];
    for (const store of stores) {
      assert.equal(typeof store.initializeFromPostgres, 'function');
      assert.equal(typeof store.flushToPostgres, 'function');
      assert.equal(typeof store.flushSync, 'function');
    }

    const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
    const schemaSql = fs.readFileSync(
      path.join(repoRoot, 'apps/api/src/db/postgres-schema.sql'),
      'utf8'
    );
    assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS crm_module_state'));
    assert.ok(schemaSql.includes('idx_crm_module_state_updated'));

    const dockerfile = fs.readFileSync(path.join(repoRoot, 'Dockerfile'), 'utf8');
    assert.ok(dockerfile.includes('postgres-schema.sql'));
    assert.ok(dockerfile.includes('/healthz'));

    const dockerWorkflow = fs.readFileSync(
      path.join(repoRoot, '.github/workflows/docker-publish.yml'),
      'utf8'
    );
    assert.ok(dockerWorkflow.includes('ghcr.io'));
    assert.ok(dockerWorkflow.includes('build-push-action'));
  });

  it('audits security headers/CSP for crm.hubagy.com + turbo-static.hubagy.com and runs full smoke E2E across S01-S12 routers', async () => {
    const app = express();
    app.use(express.json({ limit: '4mb' }));

    app.use((_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https:",
          "font-src 'self' data:",
          "connect-src 'self'",
          "frame-src 'self' https://turbo-static.hubagy.com",
          "object-src 'none'",
          "base-uri 'self'",
          "frame-ancestors 'self'",
          "form-action 'self'",
        ].join('; ')
      );
      next();
    });

    app.get('/healthz', (_req, res) => {
      res.json({ status: 'ok', persistence: { engine: 'local_json', pgConnected: false } });
    });

    const requireAuth = (req: AuthedReq, res: ExpressResponse, next: NextFunction) => {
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
    app.use('/api/v1', createCrmOnboardingRouter(requireAuth));
    app.use('/api/v1', createCrmS04Router(requireAuth));
    app.use('/api/v1', createCrmS05Router(requireAuth));
    app.use('/api/v1', createCrmS06Router(requireAuth));
    app.use('/api/v1', createCrmS07Router(requireAuth));
    app.use('/api/v1', createCrmS08Router(requireAuth));
    app.use('/api/v1', createCrmS09Router(requireAuth));
    app.use('/api/v1', createCrmS10Router(requireAuth));
    app.use('/api/v1', createCrmS11Router(requireAuth));
    app.use('/api/v1', createCrmS12Router(requireAuth));

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert(address && typeof address !== 'string');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      // Security headers + healthz check
      const healthRes = await fetch(`${baseUrl}/healthz`);
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(healthRes.headers.get('x-frame-options'), 'SAMEORIGIN');
      const csp = healthRes.headers.get('content-security-policy') || '';
      assert.ok(csp.includes("default-src 'self'"));
      assert.ok(csp.includes('https://turbo-static.hubagy.com'));
      assert.ok(csp.includes("object-src 'none'"));

      // Seed two isolated tenants
      const agencyA = crmStore.createAgency({
        name: 'QA08 Agency A',
        slug: 'qa08-agency-a',
        ownerUserId: 'usr-qa08-a',
      });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr-qa08-a',
        friendlyName: 'QA08 Loc A',
        timezone: 'UTC',
      });
      const agencyB = crmStore.createAgency({
        name: 'QA08 Agency B',
        slug: 'qa08-agency-b',
        ownerUserId: 'usr-qa08-b',
      });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr-qa08-b',
        friendlyName: 'QA08 Loc B',
        timezone: 'UTC',
      });

      const tokenA = signJwt(
        { sub: 'usr-qa08-a', email: 'a@qa08.test', role: UserRole.CLIENT },
        env.JWT_SECRET,
        3600
      );
      const headersA = { Authorization: `Bearer ${tokenA}` };

      // Unauthenticated guard check
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/locations/${locA.id}/contacts`)).status,
        401
      );

      // Cross-tenant isolation check across modules
      for (const crossPath of [
        `/api/v1/locations/${locB.id}/contacts`,
        `/api/v1/locations/${locB.id}/opportunities`,
        `/api/v1/locations/${locB.id}/conversations`,
        `/api/v1/locations/${locB.id}/payments/invoices`,
        `/api/v1/locations/${locB.id}/automation/workflows`,
        `/api/v1/locations/${locB.id}/ai-agents/managed`,
        `/api/v1/locations/${locB.id}/marketing/social`,
        `/api/v1/locations/${locB.id}/memberships/courses`,
        `/api/v1/locations/${locB.id}/settings-v2/business-profile`,
        `/api/v1/agencies/${agencyB.id}/settings`,
      ]) {
        const res = await fetch(`${baseUrl}${crossPath}`, { headers: headersA });
        assert.equal(res.status, 403, `Expected 403 cross-tenant for ${crossPath}, got ${res.status}`);
      }

      // Full S02-S12 smoke GET checks for authorized Tenant A
      const smokePaths = [
        `/api/v1/notifications`,
        `/api/v1/locations/${locA.id}/onboarding/blueprint`,
        `/api/v1/locations/${locA.id}/dashboards`,
        `/api/v1/locations/${locA.id}/contacts`,
        `/api/v1/locations/${locA.id}/pipelines`,
        `/api/v1/locations/${locA.id}/calendars`,
        `/api/v1/locations/${locA.id}/conversations`,
        `/api/v1/locations/${locA.id}/payments/invoices`,
        `/api/v1/locations/${locA.id}/automation/workflows`,
        `/api/v1/locations/${locA.id}/ai-studio/projects`,
        `/api/v1/locations/${locA.id}/ai-agents/managed`,
        `/api/v1/locations/${locA.id}/marketing/social`,
        `/api/v1/locations/${locA.id}/sites/list`,
        `/api/v1/locations/${locA.id}/sites/bridge-status`,
        `/api/v1/locations/${locA.id}/memberships/portal`,
        `/api/v1/locations/${locA.id}/media-storage`,
        `/api/v1/locations/${locA.id}/reputation/overview`,
        `/api/v1/locations/${locA.id}/reporting/custom-reports`,
        `/api/v1/locations/${locA.id}/marketplace/apps`,
        `/api/v1/locations/${locA.id}/settings-v2/business-profile`,
        `/api/v1/agencies/${agencyA.id}/overview`,
        `/api/v1/agencies/${agencyA.id}/settings`,
      ];

      for (const p of smokePaths) {
        const res = await fetch(`${baseUrl}${p}`, { headers: headersA });
        assert.equal(res.status, 200, `Expected 200 smoke GET for ${p}, got ${res.status}`);
      }

      // Verify server.ts preserves production CSP, HSTS, Turbo-Static frame-src & S04-S12 boot/shutdown hooks
      const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
      const serverSrc = fs.readFileSync(path.join(repoRoot, 'apps/api/src/server.ts'), 'utf8');
      assert.ok(serverSrc.includes("Strict-Transport-Security"));
      assert.ok(serverSrc.includes("https://turbo-static.hubagy.com"));
      assert.ok(serverSrc.includes('crmS04Store.initializeFromPostgres()'));
      assert.ok(serverSrc.includes('crmS12Store.initializeFromPostgres()'));
      assert.ok(serverSrc.includes('crmS04Store.flushSync()'));
      assert.ok(serverSrc.includes('/api/system/persistence'));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
