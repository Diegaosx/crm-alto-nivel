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
}

export interface ModuleStateBackend {
  isActive(): boolean;
  loadModuleState<T>(
    storeKey: string
  ): Promise<{ payload: T; source: string; byteSize: number; updatedAt: string } | null>;
  saveModuleState<T>(
    storeKey: string,
    payload: T,
    source?: 'postgres' | 'migrated_from_json' | 'seeded'
  ): Promise<boolean>;
}

/**
 * Unified PostgreSQL persistence coordinator for CRM module stores (S04–S12).
 *
 * - When PostgreSQL is active (`POSTGRES_ENABLED=true` and connected), PostgreSQL
 *   table `crm_module_state` is the primary source of truth.
 * - On first boot with an empty row for a store, any existing legacy JSON file in
 *   `env.DATA_DIR/*.json` is automatically migrated into PostgreSQL (`source: 'migrated_from_json'`).
 * - Writes are serialized per store key so rapid bursts never drop or reorder state.
 * - When PostgreSQL is inactive (local dev / unit tests), stores seamlessly use atomic JSON files.
 */
export class PgModulePersistenceCoordinator {
  private readonly backend: ModuleStateBackend;
  private readonly statuses = new Map<string, ModulePersistenceStatus>();
  private readonly inFlight = new Map<string, Promise<boolean>>();
  private readonly pendingPayload = new Map<string, unknown>();

  constructor(backend: ModuleStateBackend = pgDriver) {
    this.backend = backend;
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
      });
      return { source: 'local_json', migratedFromJson: false };
    }

    const existing = await this.backend.loadModuleState<Partial<T>>(storeKey);
    if (existing && existing.payload && typeof existing.payload === 'object') {
      setState(normalizeState(existing.payload));
      this.statuses.set(storeKey, {
        storeKey,
        source: 'postgres',
        migratedFromJson: false,
        lastSavedAt: existing.updatedAt,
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
    });
    return { source: 'seeded', migratedFromJson: false };
  }

  public scheduleSave<T>(storeKey: string, payload: T): void {
    if (!this.backend.isActive()) return;
    this.pendingPayload.set(storeKey, payload);
    if (this.inFlight.has(storeKey)) return;
    void this.drainQueue(storeKey);
  }

  public async flushNow<T>(storeKey: string, payload: T): Promise<boolean> {
    if (!this.backend.isActive()) return false;
    this.pendingPayload.set(storeKey, payload);
    const active = this.inFlight.get(storeKey);
    if (active) {
      await active;
    }
    return this.drainQueue(storeKey);
  }

  private drainQueue(storeKey: string): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      let lastResult = true;
      while (this.pendingPayload.has(storeKey)) {
        const nextPayload = this.pendingPayload.get(storeKey);
        this.pendingPayload.delete(storeKey);
        const ok = await this.backend.saveModuleState(storeKey, nextPayload, 'postgres');
        lastResult = ok;
        if (ok) {
          const prev = this.statuses.get(storeKey);
          this.statuses.set(storeKey, {
            storeKey,
            source: 'postgres',
            migratedFromJson: prev?.migratedFromJson ?? false,
            lastSavedAt: new Date().toISOString(),
          });
        }
      }
      return lastResult;
    };

    const promise = run().finally(() => {
      this.inFlight.delete(storeKey);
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
