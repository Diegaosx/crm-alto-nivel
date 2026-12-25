import fs from 'node:fs';
import { pgDriver } from './pg-driver';

export type ModulePersistenceSource =
  | 'postgres'
  | 'migrated_from_json'
  | 'seeded'
  | 'local_json';

export interface ModulePersistenceStatus {
  storeKey: string;
  source: ModulePersistenceSource;
  migratedFromJson: boolean;
  lastSavedAt: string | null;
  version?: number;
  retryCount?: number;
  lastError?: string | null;
}

export interface ModuleStateBackend {
  isActive(): boolean;
  loadModuleState<T>(
    storeKey: string
  ): Promise<{
    payload: T;
    source: string;
    byteSize: number;
    updatedAt: string;
    version?: number;
  } | null>;
  saveModuleState<T>(
    storeKey: string,
    payload: T,
    source?: 'postgres' | 'migrated_from_json' | 'seeded'
  ): Promise<boolean>;
}

export interface PgModuleCoordinatorOptions {
  maxRetries?: number;
  retryBaseMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

/**
 * Unified PostgreSQL persistence coordinator for CRM module stores (S04–S12).
 *
 * - When PostgreSQL is active (`POSTGRES_ENABLED=true` and connected), PostgreSQL
 *   table `crm_module_state` is the primary source of truth.
 * - Propagates SQL/network load errors (`Crit-4`) instead of overwriting existing data with seeds.
 * - Serializes writes strictly single-flight per `storeKey` (preventing concurrent double-drains)
 *   and re-enqueues failed writes with bounded exponential backoff retries (`High-8`).
 * - When PostgreSQL is inactive (local dev / unit tests), stores seamlessly use atomic JSON files.
 */
export class PgModulePersistenceCoordinator {
  private readonly backend: ModuleStateBackend;
  private readonly statuses = new Map<string, ModulePersistenceStatus>();
  private readonly inFlight = new Map<string, Promise<boolean>>();
  private readonly pendingPayload = new Map<string, unknown>();
  private readonly maxRetries: number;
  private readonly retryBaseMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(backend: ModuleStateBackend = pgDriver, options?: PgModuleCoordinatorOptions) {
    this.backend = backend;
    this.maxRetries = Math.max(0, options?.maxRetries ?? 3);
    this.retryBaseMs = Math.max(1, options?.retryBaseMs ?? 150);
    this.sleep = options?.sleep ?? defaultSleep;
  }

  public async initializeStore<T>(options: {
    storeKey: string;
    legacyFilePath: string;
    getState: () => T;
    setState: (next: T) => void;
    normalizeState: (raw: Partial<T>) => T;
  }): Promise<{ source: ModulePersistenceSource; migratedFromJson: boolean }> {
    const { storeKey, legacyFilePath, getState, setState, normalizeState } = options;

    if (!this.backend.isActive()) {
      this.statuses.set(storeKey, {
        storeKey,
        source: 'local_json',
        migratedFromJson: false,
        lastSavedAt: null,
        lastError: null,
      });
      return { source: 'local_json', migratedFromJson: false };
    }

    // Propagates SQL/network errors (Crit-4) — returns null only when no row exists in PG
    const existing = await this.backend.loadModuleState<Partial<T>>(storeKey);
    if (existing && existing.payload && typeof existing.payload === 'object') {
      setState(normalizeState(existing.payload));
      this.statuses.set(storeKey, {
        storeKey,
        source: 'postgres',
        migratedFromJson: false,
        lastSavedAt: existing.updatedAt,
        version: existing.version ?? 1,
        retryCount: 0,
        lastError: null,
      });
      return { source: 'postgres', migratedFromJson: false };
    }

    if (fs.existsSync(legacyFilePath)) {
      try {
        const rawText = fs.readFileSync(legacyFilePath, 'utf8');
        const parsed = JSON.parse(rawText) as Partial<T>;
        const normalized = normalizeState(parsed);
        setState(normalized);
        const saved = await this.backend.saveModuleState(
          storeKey,
          normalized,
          'migrated_from_json'
        );
        if (saved) {
          this.statuses.set(storeKey, {
            storeKey,
            source: 'migrated_from_json',
            migratedFromJson: true,
            lastSavedAt: new Date().toISOString(),
            version: 1,
            retryCount: 0,
            lastError: null,
          });
          console.log(
            JSON.stringify({
              level: 'info',
              service: '@kore-base/api',
              msg: 'Migrated legacy JSON module store into PostgreSQL',
              storeKey,
            })
          );
          return { source: 'migrated_from_json', migratedFromJson: true };
        }
      } catch (err) {
        console.warn(
          `[pg-module] Failed to migrate legacy file for ${storeKey}:`,
          err instanceof Error ? err.message : err
        );
      }
    }

    const current = getState();
    await this.backend.saveModuleState(storeKey, current, 'seeded');
    this.statuses.set(storeKey, {
      storeKey,
      source: 'seeded',
      migratedFromJson: false,
      lastSavedAt: new Date().toISOString(),
      version: 1,
      retryCount: 0,
      lastError: null,
    });
    return { source: 'seeded', migratedFromJson: false };
  }

  public scheduleSave<T>(storeKey: string, payload: T): void {
    if (!this.backend.isActive()) return;
    this.pendingPayload.set(storeKey, payload);
    if (this.inFlight.has(storeKey)) return;
    void this.drainQueue(storeKey);
  }

  /**
   * Flushes `payload` to PostgreSQL while guaranteeing strict single-flight queue draining
   * per `storeKey` (eliminates concurrent `drainQueue()` races when multiple callers flush).
   */
  public async flushNow<T>(storeKey: string, payload: T): Promise<boolean> {
    if (!this.backend.isActive()) return false;
    this.pendingPayload.set(storeKey, payload);

    while (this.inFlight.has(storeKey)) {
      const active = this.inFlight.get(storeKey);
      if (active) {
        await active;
      }
    }

    if (!this.pendingPayload.has(storeKey)) {
      const status = this.statuses.get(storeKey);
      return !status?.lastError;
    }

    return this.drainQueue(storeKey);
  }

  private drainQueue(storeKey: string): Promise<boolean> {
    const existing = this.inFlight.get(storeKey);
    if (existing) return existing;

    const run = async (): Promise<boolean> => {
      let lastResult = true;
      let consecutiveFailures = 0;

      while (this.pendingPayload.has(storeKey)) {
        const nextPayload = this.pendingPayload.get(storeKey);
        this.pendingPayload.delete(storeKey);

        let ok = false;
        let errorMessage: string | null = null;
        try {
          ok = await this.backend.saveModuleState(storeKey, nextPayload, 'postgres');
          if (!ok) {
            errorMessage = `saveModuleState returned false for ${storeKey}`;
          }
        } catch (err) {
          ok = false;
          errorMessage = err instanceof Error ? err.message : String(err);
        }

        lastResult = ok;
        const prev = this.statuses.get(storeKey);

        if (ok) {
          consecutiveFailures = 0;
          this.statuses.set(storeKey, {
            storeKey,
            source: 'postgres',
            migratedFromJson: prev?.migratedFromJson ?? false,
            lastSavedAt: new Date().toISOString(),
            version: (prev?.version ?? 0) + 1,
            retryCount: 0,
            lastError: null,
          });
        } else {
          consecutiveFailures += 1;
          this.statuses.set(storeKey, {
            storeKey,
            source: prev?.source ?? 'postgres',
            migratedFromJson: prev?.migratedFromJson ?? false,
            lastSavedAt: prev?.lastSavedAt ?? null,
            version: prev?.version,
            retryCount: consecutiveFailures,
            lastError: errorMessage,
          });

          if (consecutiveFailures <= this.maxRetries) {
            // Re-enqueue only if no newer mutation replaced the payload during the failed write
            if (!this.pendingPayload.has(storeKey)) {
              this.pendingPayload.set(storeKey, nextPayload);
            }
            const backoffMs = Math.min(5000, this.retryBaseMs * 2 ** (consecutiveFailures - 1));
            await this.sleep(backoffMs);
          } else {
            console.error(
              JSON.stringify({
                level: 'error',
                service: '@kore-base/api',
                msg: 'Exhausted retries persisting CRM module state to PostgreSQL',
                storeKey,
                attempts: consecutiveFailures,
                error: errorMessage,
              })
            );
            break;
          }
        }
      }
      return lastResult;
    };

    const promise = run().finally(() => {
      this.inFlight.delete(storeKey);
      // If a new write arrived in the microtask between loop exit and finally, drain it too
      if (this.pendingPayload.has(storeKey) && this.backend.isActive()) {
        const st = this.statuses.get(storeKey);
        if (!st?.lastError) {
          void this.drainQueue(storeKey);
        }
      }
    });
    this.inFlight.set(storeKey, promise);
    return promise;
  }

  public getReport(): {
    engine: 'postgresql' | 'local_json';
    pgConnected: boolean;
    stores: ModulePersistenceStatus[];
  } {
    const pgConnected = this.backend.isActive();
    return {
      engine: pgConnected ? 'postgresql' : 'local_json',
      pgConnected,
      stores: Array.from(this.statuses.values()).sort((a, b) =>
        a.storeKey.localeCompare(b.storeKey)
      ),
    };
  }
}

export const pgModulePersistence = new PgModulePersistenceCoordinator(pgDriver);
