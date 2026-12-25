import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type pg from 'pg';
import { env } from '../config/env';
import { buildPostgresSslConfig, NativePostgresDriver } from '../db/pg-driver';
import {
  ModuleStateBackend,
  PgModulePersistenceCoordinator,
} from '../db/pg-module-persistence';
import { PostgresRepository, dbRepo } from '../db/repository';
import { CrmMultiTenantStore, crmStore } from '../db/crm-store';
import { MAX_S04_ACTIVITIES, MAX_S04_BULK_ACTIONS } from '../db/crm-s04-store';
import { CrmS06Store } from '../db/crm-s06-store';
import { CrmS07Store } from '../db/crm-s07-store';
import { MAX_S08_ENROLLMENTS, MAX_S08_EXECUTION_LOGS } from '../db/crm-s08-store';
import { MAX_S09_EXECUTION_LOGS, MAX_S09_PROJECT_MESSAGES } from '../db/crm-s09-store';
import { MAX_S10_CAPTURE_SUBMISSIONS, MAX_S10_PROSPECT_AUDITS } from '../db/crm-s10-store';
import {
  CrmS11Store,
  MAX_S11_ATTRIBUTION_EVENTS,
  MAX_S11_REVIEW_REQUESTS,
  MAX_S11_REVIEWS,
} from '../db/crm-s11-store';

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('SEC-06 — PostgreSQL Persistence, Shutdown Reliability, Memory Caps & TLS', () => {
  it('Crit-2: preserves local disk data in CrmS06Store and CrmS07Store across initializeFromPostgres() restarts', async () => {
    const tmpDir = makeTempDir('sec06-crit2-');
    try {
      const s06File = path.join(tmpDir, 's06.json');
      const s07File = path.join(tmpDir, 's07.json');
      const locId = 'loc_sec06_crit2';

      const s06Writer = new CrmS06Store(s06File);
      const createdSnippet = s06Writer.createSnippet(locId, {
        name: 'SEC-06 Persisted Snippet',
        type: 'text',
        body: 'Must survive local_json restart',
      });
      assert.ok(fs.existsSync(s06File), 'S06 store file must be written to disk');

      const s06Reader = new CrmS06Store(s06File);
      const s06Init = await s06Reader.initializeFromPostgres();
      assert.equal(s06Init.source, 'local_json');
      const loadedSnippets = s06Reader.listSnippets(locId);
      assert.ok(
        loadedSnippets.some((s) => s.id === createdSnippet.id && s.name === 'SEC-06 Persisted Snippet'),
        'S06 persisted snippet must not be wiped on initializeFromPostgres()'
      );

      const s07Writer = new CrmS07Store(s07File);
      const createdCoupon = s07Writer.createCoupon(locId, {
        name: 'SEC-06 Persisted Coupon',
        code: 'SEC06SAFE',
        discountType: 'percent',
        discountValue: 15,
      });
      assert.ok(fs.existsSync(s07File), 'S07 store file must be written to disk');

      const s07Reader = new CrmS07Store(s07File);
      const s07Init = await s07Reader.initializeFromPostgres();
      assert.equal(s07Init.source, 'local_json');
      const loadedCoupons = s07Reader.listCoupons(locId);
      assert.ok(
        loadedCoupons.some((c) => c.id === createdCoupon.id && c.code === 'SEC06SAFE'),
        'S07 persisted coupon must not be wiped on initializeFromPostgres()'
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('Crit-3: defers local disk bootstrap in PostgresRepository and CrmMultiTenantStore until hydration or first access', () => {
    const repo = new PostgresRepository();
    assert.equal(
      repo.isStateLoaded(),
      false,
      'PostgresRepository must not eagerly load local disk or seed inside constructor'
    );

    const tenantStore = new CrmMultiTenantStore();
    assert.equal(
      (tenantStore as unknown as { _state: unknown })._state,
      null,
      'CrmMultiTenantStore must defer local load/seed until initialize() or first access'
    );
  });

  it('Crit-4: propagates SQL/network errors in loadSnapshot/loadModuleState and blocks seeding over PG', async () => {
    const driver = new NativePostgresDriver();
    const sqlError = new Error('connection terminated unexpectedly (ECONNRESET)');
    const failingPool = {
      query: async () => {
        throw sqlError;
      },
      end: async () => undefined,
    } as unknown as pg.Pool;

    driver.attachPoolForTest(failingPool);

    await assert.rejects(() => driver.loadSnapshot('primary'), /ECONNRESET/);
    await assert.rejects(() => driver.loadModuleState('crm_s06'), /ECONNRESET/);

    // Coordinator must propagate loadModuleState errors instead of saving seed over existing PG data
    let saveCalled = false;
    const coordinator = new PgModulePersistenceCoordinator({
      isActive: () => true,
      loadModuleState: () => driver.loadModuleState('crm_s06'),
      saveModuleState: async () => {
        saveCalled = true;
        return true;
      },
    });

    await assert.rejects(
      () =>
        coordinator.initializeStore({
          storeKey: 'crm_s06',
          legacyFilePath: '/nonexistent/path.json',
          getState: () => ({ threads: [] }),
          setState: () => undefined,
          normalizeState: (raw) => ({ threads: raw.threads ?? [] }),
        }),
      /ECONNRESET/
    );
    assert.equal(saveCalled, false, 'Must NEVER overwrite PG with seed after a SQL load error');

    // Legitimate empty result (0 rows) still returns null
    const emptyPool = {
      query: async () => ({ rows: [], rowCount: 0 }),
      end: async () => undefined,
    } as unknown as pg.Pool;
    driver.attachPoolForTest(emptyPool);

    assert.equal(await driver.loadSnapshot('primary'), null);
    assert.equal(await driver.loadModuleState('crm_s06'), null);
  });

  it('High-7: retries PG startup with exponential backoff, fails fast in production, and probes PG in /healthz + /readyz', async () => {
    // 1. Production exhausted retries -> fail-fast throw
    const prodDriver = new NativePostgresDriver();
    const prodDelays: number[] = [];
    let prodAttempts = 0;

    await assert.rejects(
      () =>
        prodDriver.initialize({
          enabled: true,
          isProduction: true,
          maxRetries: 3,
          retryBaseMs: 10,
          sleep: async (ms) => {
            prodDelays.push(ms);
          },
          poolFactory: () =>
            ({
              on: () => undefined,
              connect: async () => {
                prodAttempts += 1;
                throw new Error('ECONNREFUSED 127.0.0.1:5432');
              },
              end: async () => undefined,
            }) as unknown as pg.Pool,
        }),
      /Fatal production startup error/
    );
    assert.equal(prodAttempts, 3);
    assert.deepEqual(prodDelays, [10, 20]);
    assert.equal(prodDriver.isActive(), false);

    // 2. Transient startup failure recovered on attempt #2
    const recoveryDriver = new NativePostgresDriver();
    const executedSql: string[] = [];
    let recoveryAttempts = 0;

    const connected = await recoveryDriver.initialize({
      enabled: true,
      isProduction: true,
      maxRetries: 3,
      retryBaseMs: 5,
      sleep: async () => undefined,
      poolFactory: () =>
        ({
          on: () => undefined,
          connect: async () => {
            recoveryAttempts += 1;
            if (recoveryAttempts === 1) {
              throw new Error('temporary network blip');
            }
            return {
              query: async (sql: string) => {
                executedSql.push(sql.trim().split('\n')[0]);
                return { rows: [], rowCount: 0 };
              },
              release: () => undefined,
            };
          },
          query: async () => ({ rows: [{ ok: 1 }], rowCount: 1 }),
          end: async () => undefined,
        }) as unknown as pg.Pool,
    });
    assert.equal(connected, true);
    assert.equal(recoveryAttempts, 2);
    assert.equal(recoveryDriver.isActive(), true);
    assert.equal(await recoveryDriver.ping(), true);
    assert.ok(executedSql.includes('SELECT 1'));
    assert.ok(executedSql.includes('BEGIN'));
    assert.ok(executedSql.includes('COMMIT'));
    await recoveryDriver.close();

    // 3. Non-production exhausted retries -> graceful local fallback (returns false)
    const devDriver = new NativePostgresDriver();
    const devConnected = await devDriver.initialize({
      enabled: true,
      isProduction: false,
      maxRetries: 2,
      retryBaseMs: 5,
      sleep: async () => undefined,
      poolFactory: () =>
        ({
          on: () => undefined,
          connect: async () => {
            throw new Error('local postgres offline');
          },
          end: async () => undefined,
        }) as unknown as pg.Pool,
    });
    assert.equal(devConnected, false);
    assert.equal(devDriver.isActive(), false);

    // 4. Verify /healthz and /readyz implementations in server.ts
    const serverSrc = fs.readFileSync(
      path.join(env.MONOREPO_ROOT, 'apps', 'api', 'src', 'server.ts'),
      'utf8'
    );
    assert.match(serverSrc, /app\.get\('\/readyz',\s*readyHandler\)/);
    assert.match(serverSrc, /await pgDriver\.ping\(\)/);
    assert.match(serverSrc, /const healthy = !pgRequired \|\| pgConnected;/);
    assert.match(serverSrc, /res\.status\(healthy \? 200 : 503\)/);
  });

  it('High-8: enforces single-flight queue draining, retry/backoff, and shutdown flushToPostgres for dbRepo + crmStore', async () => {
    // 1. Single-flight concurrency guard + retry/backoff on transient failures
    let activeWrites = 0;
    let maxConcurrentWrites = 0;
    let writeCalls = 0;
    let lastPersistedValue: unknown = null;
    const retryDelays: number[] = [];

    const mockBackend: ModuleStateBackend = {
      isActive: () => true,
      loadModuleState: async () => null,
      saveModuleState: async (_key, payload) => {
        writeCalls += 1;
        activeWrites += 1;
        maxConcurrentWrites = Math.max(maxConcurrentWrites, activeWrites);
        await new Promise((r) => setTimeout(r, 8));
        activeWrites -= 1;
        // Fail first two attempts, succeed on 3rd+
        if (writeCalls <= 2) {
          throw new Error(`transient PG write error #${writeCalls}`);
        }
        lastPersistedValue = payload;
        return true;
      },
    };

    const coordinator = new PgModulePersistenceCoordinator(mockBackend, {
      maxRetries: 3,
      retryBaseMs: 5,
      sleep: async (ms) => {
        retryDelays.push(ms);
      },
    });

    const p1 = coordinator.flushNow('crm_s06', { seq: 1 });
    coordinator.scheduleSave('crm_s06', { seq: 2 });
    const p2 = coordinator.flushNow('crm_s06', { seq: 3 });

    const [ok1, ok2] = await Promise.all([p1, p2]);
    assert.equal(ok1, true);
    assert.equal(ok2, true);
    assert.equal(maxConcurrentWrites, 1, 'drainQueue() must never execute concurrent writes for same storeKey');
    assert.deepEqual(lastPersistedValue, { seq: 3 }, 'Latest mutation must win after retry recovery');
    assert.deepEqual(retryDelays, [5, 10]);

    const status = coordinator.getReport().stores.find((s) => s.storeKey === 'crm_s06');
    assert.ok(status);
    assert.equal(status.lastError, null);
    assert.equal(status.retryCount, 0);

    // 2. Verify dbRepo + crmStore expose flushToPostgres() and server shutdown awaits them
    assert.equal(typeof dbRepo.flushToPostgres, 'function');
    assert.equal(typeof crmStore.flushToPostgres, 'function');
    const serverSrc = fs.readFileSync(
      path.join(env.MONOREPO_ROOT, 'apps', 'api', 'src', 'server.ts'),
      'utf8'
    );
    assert.match(serverSrc, /dbRepo\.flushToPostgres\(\)/);
    assert.match(serverSrc, /crmStore\.flushToPostgres\(\)/);
    assert.match(serverSrc, /flushAllStoresPostgres\(\)/);
  });

  it('High-6: tracks optimistic version column and detects concurrent write conflicts on snapshots and module state', async () => {
    const schemaSql = fs.readFileSync(
      path.join(env.MONOREPO_ROOT, 'apps', 'api', 'src', 'db', 'postgres-schema.sql'),
      'utf8'
    );
    assert.match(
      schemaSql,
      /ALTER TABLE kore_state_snapshots\s+ADD COLUMN IF NOT EXISTS version BIGINT/i
    );
    assert.match(
      schemaSql,
      /ALTER TABLE crm_module_state\s+ADD COLUMN IF NOT EXISTS version BIGINT/i
    );

    const driver = new NativePostgresDriver();
    let simulatedDbVersion = 3;
    let simulateExternalBump = false;

    const mockPool = {
      query: async (sql: string, params: unknown[]) => {
        if (sql.includes('SELECT payload, version FROM kore_state_snapshots')) {
          return { rows: [{ payload: { users: [] }, version: simulatedDbVersion }], rowCount: 1 };
        }
        if (sql.includes('UPDATE kore_state_snapshots')) {
          const expected = Number(params[2]);
          if (simulateExternalBump || expected !== simulatedDbVersion) {
            return { rows: [], rowCount: 0 };
          }
          simulatedDbVersion += 1;
          return { rows: [{ version: simulatedDbVersion }], rowCount: 1 };
        }
        if (sql.includes('INSERT INTO kore_state_snapshots')) {
          simulatedDbVersion += 1;
          return { rows: [{ version: simulatedDbVersion }], rowCount: 1 };
        }
        if (sql.includes('SELECT payload, source, byte_size, updated_at, version FROM crm_module_state')) {
          return {
            rows: [
              {
                payload: { items: [] },
                source: 'postgres',
                byte_size: 12,
                updated_at: new Date().toISOString(),
                version: 7,
              },
            ],
            rowCount: 1,
          };
        }
        if (sql.includes('UPDATE crm_module_state')) {
          return { rows: [], rowCount: 0 }; // simulate conflict
        }
        return { rows: [{ version: 8 }], rowCount: 1 };
      },
      end: async () => undefined,
    } as unknown as pg.Pool;

    driver.attachPoolForTest(mockPool);

    await driver.loadSnapshot('primary');
    assert.equal(driver.getSnapshotVersion('primary'), 3);

    const cleanSave = await driver.saveSnapshot({ users: ['a'] }, 'primary');
    assert.equal(cleanSave, true);
    assert.equal(driver.getSnapshotVersion('primary'), 4);
    assert.equal(driver.getOptimisticConflictCount(), 0);

    // Simulate another replica bumping version concurrently
    simulateExternalBump = true;
    const strictRejected = await driver.saveSnapshot({ users: ['b'] }, 'primary', {
      strictOptimistic: true,
    });
    assert.equal(strictRejected, false);
    assert.equal(driver.getOptimisticConflictCount(), 1);

    // Module state conflict detection
    const mod = await driver.loadModuleState('crm_s04');
    assert.equal(mod?.version, 7);
    assert.equal(driver.getModuleVersion('crm_s04'), 7);
    const modStrict = await driver.saveModuleState('crm_s04', { items: [1] }, 'postgres', {
      strictOptimistic: true,
    });
    assert.equal(modStrict, false);
    assert.equal(driver.getOptimisticConflictCount(), 2);
  });

  it('High-10 & Med-13: protects crmS11Store.flushSync against disk errors, removes pretty-print, adds .unref(), and enforces ring-buffer caps', () => {
    const tmpDir = makeTempDir('sec06-s11-');
    try {
      // Passing a directory path as filePath causes fs.renameSync to fail — must be caught cleanly
      const blockedDir = path.join(tmpDir, 'as-directory');
      fs.mkdirSync(blockedDir);
      const s11 = new CrmS11Store(blockedDir);
      assert.doesNotThrow(() => s11.flushSync());

      // Ring-buffer cap enforcement in S11
      const realFile = path.join(tmpDir, 's11-caps.json');
      const s11Caps = new CrmS11Store(realFile);
      const internalState = (s11Caps as unknown as {
        state: {
          attributionEvents: Array<Record<string, unknown>>;
          reviewRequests: Array<Record<string, unknown>>;
          reviews: Array<Record<string, unknown>>;
        };
      }).state;
      for (let i = 0; i < MAX_S11_REVIEW_REQUESTS + 25; i += 1) {
        internalState.reviewRequests.push({ id: `rr_${i}` });
      }
      for (let i = 0; i < MAX_S11_ATTRIBUTION_EVENTS + 30; i += 1) {
        internalState.attributionEvents.push({ id: `ev_${i}` });
      }
      s11Caps.flushSync();
      assert.equal(internalState.reviewRequests.length, MAX_S11_REVIEW_REQUESTS);
      assert.equal(internalState.attributionEvents.length, MAX_S11_ATTRIBUTION_EVENTS);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // Verify all ring-buffer cap constants are bounded and sensible
    for (const cap of [
      MAX_S04_ACTIVITIES,
      MAX_S04_BULK_ACTIONS,
      MAX_S08_EXECUTION_LOGS,
      MAX_S08_ENROLLMENTS,
      MAX_S09_EXECUTION_LOGS,
      MAX_S09_PROJECT_MESSAGES,
      MAX_S10_CAPTURE_SUBMISSIONS,
      MAX_S10_PROSPECT_AUDITS,
      MAX_S11_ATTRIBUTION_EVENTS,
      MAX_S11_REVIEW_REQUESTS,
      MAX_S11_REVIEWS,
    ]) {
      assert.ok(Number.isFinite(cap) && cap > 0 && cap <= 10_000);
    }

    // Verify no store uses pretty-print JSON.stringify(..., null, 2) and S04/S05 timers call .unref?.()
    const dbDir = path.join(env.MONOREPO_ROOT, 'apps', 'api', 'src', 'db');
    for (const file of fs.readdirSync(dbDir).filter((f) => f.endsWith('.ts'))) {
      const content = fs.readFileSync(path.join(dbDir, file), 'utf8');
      assert.doesNotMatch(
        content,
        /JSON\.stringify\([^)]*,\s*null,\s*2\)/,
        `${file} must not use pretty-print JSON.stringify(..., null, 2)`
      );
    }
    const s04Src = fs.readFileSync(path.join(dbDir, 'crm-s04-store.ts'), 'utf8');
    const s05Src = fs.readFileSync(path.join(dbDir, 'crm-s05-store.ts'), 'utf8');
    assert.match(s04Src, /persistTimer\.unref\?\.\(\)/);
    assert.match(s05Src, /persistTimer\.unref\?\.\(\)/);
  });

  it('M-02: enforces strict PostgreSQL TLS (rejectUnauthorized: true by default) and supports inline/file CA', () => {
    assert.equal(env.POSTGRES_SSL_REJECT_UNAUTHORIZED, true);
    assert.equal(buildPostgresSslConfig({ enabled: false, rejectUnauthorized: true }), false);

    const defaultSsl = buildPostgresSslConfig({ enabled: true, rejectUnauthorized: true });
    assert.deepEqual(defaultSsl, { rejectUnauthorized: true });

    const inlinePem = '-----BEGIN CERTIFICATE-----\\nTESTCERT\\n-----END CERTIFICATE-----';
    const inlineSsl = buildPostgresSslConfig({
      enabled: true,
      rejectUnauthorized: true,
      ca: inlinePem,
    });
    assert.deepEqual(inlineSsl, {
      rejectUnauthorized: true,
      ca: '-----BEGIN CERTIFICATE-----\nTESTCERT\n-----END CERTIFICATE-----',
    });

    const tmpDir = makeTempDir('sec06-ca-');
    try {
      const caPath = path.join(tmpDir, 'ca.pem');
      const pemText = '-----BEGIN CERTIFICATE-----\nFILECERT\n-----END CERTIFICATE-----\n';
      fs.writeFileSync(caPath, pemText, 'utf8');
      const fileSsl = buildPostgresSslConfig({
        enabled: true,
        rejectUnauthorized: true,
        ca: caPath,
      });
      assert.deepEqual(fileSsl, { rejectUnauthorized: true, ca: pemText });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
