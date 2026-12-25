import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { env } from '../config/env';

const { Pool } = pg;

const MIGRATION_VERSION = '2026_12_sec06_persistence_versioning';

export interface PostgresSslOptions {
  enabled: boolean;
  rejectUnauthorized: boolean;
  ca?: string;
}

export interface PostgresDriverInitializeOptions {
  enabled?: boolean;
  isProduction?: boolean;
  maxRetries?: number;
  retryBaseMs?: number;
  poolFactory?: (config: pg.PoolConfig) => pg.Pool;
  sleep?: (ms: number) => Promise<void>;
}

export interface LoadedModuleState<T> {
  payload: T;
  source: string;
  byteSize: number;
  updatedAt: string;
  version: number;
}

/**
 * Builds hardened PostgreSQL TLS options (`M-02`).
 * When SSL is enabled, `rejectUnauthorized` defaults to `true` (strict certificate verification).
 * Custom CA certificates can be provided via inline PEM or file path (`POSTGRES_SSL_CA`).
 */
export function buildPostgresSslConfig(
  options: PostgresSslOptions = {
    enabled: env.POSTGRES_SSL,
    rejectUnauthorized: env.POSTGRES_SSL_REJECT_UNAUTHORIZED,
    ca: env.POSTGRES_SSL_CA,
  }
): false | { rejectUnauthorized: boolean; ca?: string } {
  if (!options.enabled) return false;
  const sslConfig: { rejectUnauthorized: boolean; ca?: string } = {
    rejectUnauthorized: options.rejectUnauthorized,
  };
  const rawCa = (options.ca || '').trim();
  if (rawCa) {
    if (rawCa.includes('BEGIN CERTIFICATE')) {
      sslConfig.ca = rawCa.replace(/\\n/g, '\n');
    } else if (fs.existsSync(rawCa)) {
      sslConfig.ca = fs.readFileSync(rawCa, 'utf8');
    } else {
      sslConfig.ca = rawCa;
    }
  }
  return sslConfig;
}

function resolveSchemaSqlPath(): string {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(thisDir, 'postgres-schema.sql'),
    path.join(env.MONOREPO_ROOT, 'apps', 'api', 'src', 'db', 'postgres-schema.sql'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

export class NativePostgresDriver {
  private pool: pg.Pool | null = null;
  private connected = false;
  private readonly snapshotVersions = new Map<string, number>();
  private readonly moduleVersions = new Map<string, number>();
  private optimisticConflictCount = 0;

  public isActive(): boolean {
    return this.connected && this.pool !== null;
  }

  public getSnapshotVersion(id = 'primary'): number | null {
    return this.snapshotVersions.get(id) ?? null;
  }

  public getModuleVersion(storeKey: string): number | null {
    return this.moduleVersions.get(storeKey) ?? null;
  }

  public getOptimisticConflictCount(): number {
    return this.optimisticConflictCount;
  }

  /**
   * Attaches a pre-constructed pool (used by unit tests for deterministic PG behavior testing).
   */
  public attachPoolForTest(pool: pg.Pool | null): void {
    this.pool = pool;
    this.connected = pool !== null;
    this.snapshotVersions.clear();
    this.moduleVersions.clear();
    this.optimisticConflictCount = 0;
  }

  /**
   * Connects the native `pg.Pool` when `POSTGRES_ENABLED=true` using bounded exponential backoff
   * retries and executes `postgres-schema.sql` idempotently inside a transaction.
   *
   * - In production (`IS_PRODUCTION && POSTGRES_ENABLED`), throws on exhausted retries (fail-fast)
   *   so the server never boots silently on ephemeral disk storage (`High-7`).
   * - Outside production, falls back cleanly to local JSON storage.
   */
  public async initialize(options?: PostgresDriverInitializeOptions): Promise<boolean> {
    const enabled = options?.enabled ?? env.POSTGRES_ENABLED;
    if (!enabled) {
      return false;
    }

    const isProduction = options?.isProduction ?? env.IS_PRODUCTION;
    const maxRetries = Math.max(1, options?.maxRetries ?? env.POSTGRES_CONNECT_MAX_RETRIES);
    const retryBaseMs = Math.max(1, options?.retryBaseMs ?? env.POSTGRES_CONNECT_RETRY_BASE_MS);
    const poolFactory = options?.poolFactory ?? ((cfg: pg.PoolConfig) => new Pool(cfg));
    const sleep = options?.sleep ?? defaultSleep;

    const ssl = buildPostgresSslConfig();
    const poolConfig: pg.PoolConfig = env.DATABASE_URL
      ? {
          connectionString: env.DATABASE_URL,
          max: env.POSTGRES_POOL_MAX,
          ssl,
          connectionTimeoutMillis: 5000,
        }
      : {
          host: env.POSTGRES_HOST,
          port: env.POSTGRES_PORT,
          user: env.POSTGRES_USER,
          password: env.POSTGRES_PASSWORD,
          database: env.POSTGRES_DB,
          max: env.POSTGRES_POOL_MAX,
          ssl,
          connectionTimeoutMillis: 5000,
        };

    let lastError: unknown = null;

    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
      const candidatePool = poolFactory(poolConfig);
      candidatePool.on?.('error', (err: Error) => {
        console.error('[pg] Unexpected idle pool error:', err.message);
      });

      try {
        const client = await candidatePool.connect();
        try {
          await client.query('SELECT 1');
          const schemaPath = resolveSchemaSqlPath();
          if (fs.existsSync(schemaPath)) {
            const ddl = fs.readFileSync(schemaPath, 'utf8');
            const checksum = crypto.createHash('sha256').update(ddl).digest('hex');
            await client.query('BEGIN');
            await client.query(ddl);
            await client.query(
              `INSERT INTO schema_migrations (version, checksum, applied_at)
               VALUES ($1, $2, NOW())
               ON CONFLICT (version) DO UPDATE SET checksum = EXCLUDED.checksum, applied_at = NOW()`,
              [MIGRATION_VERSION, checksum]
            );
            await client.query('COMMIT');
          }
        } catch (migErr) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw migErr;
        } finally {
          client.release();
        }

        this.pool = candidatePool;
        this.connected = true;
        console.log(
          JSON.stringify({
            level: 'info',
            service: '@kore-base/api',
            msg: 'PostgreSQL native pool connected and SQL migrations verified',
            migrationVersion: MIGRATION_VERSION,
            attempt,
          })
        );
        return true;
      } catch (err) {
        lastError = err;
        await candidatePool.end().catch(() => undefined);
        this.pool = null;
        this.connected = false;

        if (attempt < maxRetries) {
          const delayMs = Math.min(10_000, retryBaseMs * 2 ** (attempt - 1));
          console.warn(
            JSON.stringify({
              level: 'warn',
              service: '@kore-base/api',
              msg: 'PostgreSQL connection attempt failed; retrying with exponential backoff',
              attempt,
              maxRetries,
              delayMs,
              error: err instanceof Error ? err.message : String(err),
            })
          );
          await sleep(delayMs);
        }
      }
    }

    const message = lastError instanceof Error ? lastError.message : String(lastError);
    if (isProduction) {
      throw new Error(
        `[pg] Fatal production startup error: unable to connect to PostgreSQL after ${maxRetries} attempts (${message}).`
      );
    }

    console.warn(
      `[pg] Could not connect to PostgreSQL after ${maxRetries} attempts (${message}). Falling back to atomic local store.`
    );
    return false;
  }

  /**
   * Loads the JSONB state snapshot from PostgreSQL.
   * Returns `null` ONLY when the row does not exist (`rows.length === 0`).
   * Propagates SQL/network errors (`Crit-4`) so callers never mistake a transient DB failure
   * for an empty database and overwrite production data with seed state.
   */
  public async loadSnapshot<T>(id = 'primary'): Promise<T | null> {
    if (!this.pool || !this.connected) return null;
    try {
      const res = await this.pool.query<{ payload: T; version?: number | string }>(
        `SELECT payload, version FROM kore_state_snapshots WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (!res.rows || res.rows.length === 0) return null;
      const row = res.rows[0];
      const ver = Number(row.version);
      if (Number.isFinite(ver) && ver > 0) {
        this.snapshotVersions.set(id, ver);
      }
      return row.payload ?? null;
    } catch (err) {
      console.error(
        `[pg] Failed to load state snapshot (${id}):`,
        err instanceof Error ? err.message : err
      );
      throw err;
    }
  }

  /**
   * Persists a JSONB state snapshot using optimistic version tracking (`High-6`).
   * Detects concurrent modifications from another replica, logs a structured warning,
   * and advances the monotonic `version` column.
   */
  public async saveSnapshot<T>(
    payload: T,
    id = 'primary',
    options?: { expectedVersion?: number; strictOptimistic?: boolean }
  ): Promise<boolean> {
    if (!this.pool || !this.connected) return false;
    const serialized = JSON.stringify(payload);
    const expectedVersion = options?.expectedVersion ?? this.snapshotVersions.get(id);

    try {
      if (typeof expectedVersion === 'number' && expectedVersion > 0) {
        const updateRes = await this.pool.query<{ version?: number | string }>(
          `UPDATE kore_state_snapshots
             SET payload = $2::jsonb,
                 version = version + 1,
                 updated_at = NOW()
           WHERE id = $1 AND version = $3
           RETURNING version`,
          [id, serialized, expectedVersion]
        );
        if ((updateRes.rowCount ?? updateRes.rows?.length ?? 0) > 0) {
          const nextVer = Number(updateRes.rows?.[0]?.version) || expectedVersion + 1;
          this.snapshotVersions.set(id, nextVer);
          return true;
        }

        // Optimistic lock mismatch: another writer updated or removed the row concurrently
        this.optimisticConflictCount += 1;
        console.warn(
          JSON.stringify({
            level: 'warn',
            service: '@kore-base/api',
            event: 'optimistic_version_conflict',
            table: 'kore_state_snapshots',
            id,
            expectedVersion,
            strictOptimistic: Boolean(options?.strictOptimistic),
          })
        );
        if (options?.strictOptimistic) {
          return false;
        }
      }

      const upsertRes = await this.pool.query<{ version?: number | string }>(
        `INSERT INTO kore_state_snapshots (id, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, NOW())
         ON CONFLICT (id) DO UPDATE SET
           payload = EXCLUDED.payload,
           version = kore_state_snapshots.version + 1,
           updated_at = NOW()
         RETURNING version`,
        [id, serialized]
      );
      const nextVer = Number(upsertRes.rows?.[0]?.version) || (expectedVersion ? expectedVersion + 1 : 1);
      this.snapshotVersions.set(id, nextVer);
      return true;
    } catch (err) {
      console.error(
        `[pg] Failed to save state snapshot (${id}):`,
        err instanceof Error ? err.message : err
      );
      return false;
    }
  }

  /**
   * Loads module state from `crm_module_state`.
   * Returns `null` ONLY when the row does not exist (`rows.length === 0`).
   * Propagates SQL/network errors (`Crit-4`) so boot/hydration fails safely instead of seeding over PG.
   */
  public async loadModuleState<T>(storeKey: string): Promise<LoadedModuleState<T> | null> {
    if (!this.pool || !this.connected) return null;
    try {
      const res = await this.pool.query<{
        payload: T;
        source: string;
        byte_size: number;
        updated_at: Date | string;
        version?: number | string;
      }>(
        `SELECT payload, source, byte_size, updated_at, version FROM crm_module_state WHERE store_key = $1 LIMIT 1`,
        [storeKey]
      );
      if (!res.rows || res.rows.length === 0) return null;
      const row = res.rows[0];
      const version = Number(row.version) > 0 ? Number(row.version) : 1;
      this.moduleVersions.set(storeKey, version);
      return {
        payload: row.payload,
        source: row.source,
        byteSize: Number(row.byte_size) || 0,
        updatedAt:
          row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
        version,
      };
    } catch (err) {
      console.error(
        `[pg] Failed to load module state (${storeKey}):`,
        err instanceof Error ? err.message : err
      );
      throw err;
    }
  }

  public async saveModuleState<T>(
    storeKey: string,
    payload: T,
    source: 'postgres' | 'migrated_from_json' | 'seeded' = 'postgres',
    options?: { expectedVersion?: number; strictOptimistic?: boolean }
  ): Promise<boolean> {
    if (!this.pool || !this.connected) return false;
    const serialized = JSON.stringify(payload);
    const byteSize = Buffer.byteLength(serialized, 'utf8');
    const expectedVersion = options?.expectedVersion ?? this.moduleVersions.get(storeKey);

    try {
      if (typeof expectedVersion === 'number' && expectedVersion > 0) {
        const updateRes = await this.pool.query<{ version?: number | string }>(
          `UPDATE crm_module_state
             SET payload = $2::jsonb,
                 byte_size = $3,
                 source = $4,
                 version = version + 1,
                 updated_at = NOW()
           WHERE store_key = $1 AND version = $5
           RETURNING version`,
          [storeKey, serialized, byteSize, source, expectedVersion]
        );
        if ((updateRes.rowCount ?? updateRes.rows?.length ?? 0) > 0) {
          const nextVer = Number(updateRes.rows?.[0]?.version) || expectedVersion + 1;
          this.moduleVersions.set(storeKey, nextVer);
          return true;
        }

        this.optimisticConflictCount += 1;
        console.warn(
          JSON.stringify({
            level: 'warn',
            service: '@kore-base/api',
            event: 'optimistic_version_conflict',
            table: 'crm_module_state',
            storeKey,
            expectedVersion,
            strictOptimistic: Boolean(options?.strictOptimistic),
          })
        );
        if (options?.strictOptimistic) {
          return false;
        }
      }

      const upsertRes = await this.pool.query<{ version?: number | string }>(
        `INSERT INTO crm_module_state (store_key, payload, byte_size, source, schema_version, version, updated_at)
         VALUES ($1, $2::jsonb, $3, $4, 'v2.2', 1, NOW())
         ON CONFLICT (store_key) DO UPDATE SET
           payload = EXCLUDED.payload,
           byte_size = EXCLUDED.byte_size,
           source = EXCLUDED.source,
           version = crm_module_state.version + 1,
           updated_at = NOW()
         RETURNING version`,
        [storeKey, serialized, byteSize, source]
      );
      const nextVer = Number(upsertRes.rows?.[0]?.version) || (expectedVersion ? expectedVersion + 1 : 1);
      this.moduleVersions.set(storeKey, nextVer);
      return true;
    } catch (err) {
      console.error(
        `[pg] Failed to save module state (${storeKey}):`,
        err instanceof Error ? err.message : err
      );
      return false;
    }
  }

  public async listModuleStateMetadata(): Promise<
    Array<{ storeKey: string; byteSize: number; source: string; updatedAt: string; version: number }>
  > {
    if (!this.pool || !this.connected) return [];
    try {
      const res = await this.pool.query<{
        store_key: string;
        byte_size: number;
        source: string;
        updated_at: Date | string;
        version?: number | string;
      }>(
        `SELECT store_key, byte_size, source, updated_at, version FROM crm_module_state ORDER BY store_key ASC`
      );
      return res.rows.map((row) => ({
        storeKey: row.store_key,
        byteSize: Number(row.byte_size) || 0,
        source: row.source,
        updatedAt:
          row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
        version: Number(row.version) > 0 ? Number(row.version) : 1,
      }));
    } catch {
      return [];
    }
  }

  public async ping(): Promise<boolean> {
    if (!this.pool || !this.connected) return false;
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  public async close(): Promise<void> {
    if (!this.pool) return;
    const activePool = this.pool;
    this.pool = null;
    this.connected = false;
    await activePool.end().catch(() => undefined);
  }
}

export const pgDriver = new NativePostgresDriver();
