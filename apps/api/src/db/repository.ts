import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  User,
  UserRole,
  UserStatus,
  Locale,
  AuditLog,
  DailyMetricPoint,
  DashboardSummary,
  OAuthProviderId,
  StoredFileRecord,
  DynamicSiteSettings,
  FeatureFlagsConfig,
  DeviceSessionView,
  Organization,
  OrganizationRole,
  OrganizationPlan,
  OrganizationMember,
  OrganizationInvite,
  ApiKeyScope,
  ApiKeyView,
  LLMProviderId,
  AiProviderProtocol,
  AiKeySource,
  SafePlatformAiSettings,
  PublicAiEngineSummary,
} from '@kore-base/shared';
import {
  hashPassword,
  hashPasswordSync,
  hashToken,
  verifyPassword,
  generateStrongPassword,
  generatePrefixedToken,
  generateScopedApiKey,
  parseDeviceLabel,
  encryptSecretAtRest,
  decryptSecretAtRest,
  timingSafeEqualHex,
} from '../security/crypto-shield';
import { env } from '../config/env';
import { pgDriver } from './pg-driver';

export interface StoredUser extends User {
  passwordHash: string;
  tokenVersion?: number;
  twoFactorSecretEnc?: string | null;
  twoFactorPendingSecretEnc?: string | null;
  twoFactorBackupHashes?: string[];
  twoFactorLastStep?: number | null;
}

export type OneTimeTokenPurpose = 'password_reset' | 'email_verification' | 'magic_link';

export interface PasswordResetRecord {
  id: string;
  userId: string;
  email: string;
  tokenHash: string;
  purpose?: OneTimeTokenPurpose;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface StoredDeviceSession {
  id: string;
  userId: string;
  refreshTokenHash: string;
  previousRefreshHash: string | null;
  previousRotatedAt?: string | null;
  deviceLabel: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface StoredOrganization {
  id: string;
  name: string;
  slug: string;
  plan: OrganizationPlan;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredOrganizationInvite extends OrganizationInvite {
  tokenHash: string;
}

export interface StoredApiKey extends ApiKeyView {
  keyHash: string;
}

export interface StoredPlatformAiSettings {
  activeProvider: LLMProviderId;
  fallbackProvider: LLMProviderId | 'none';
  allowUserProviderOverride: boolean;
  hubagy: {
    enabled: boolean;
    baseUrl: string;
    protocol: AiProviderProtocol;
    model: string;
    temperature: number;
    maxTokens: number;
    apiKeyEnc: string | null;
    apiKeyLast4: string | null;
  };
  openrouter: {
    enabled: boolean;
    baseUrl: string;
    model: string;
    siteTitle: string;
    temperature: number;
    maxTokens: number;
    apiKeyEnc: string | null;
    apiKeyLast4: string | null;
  };
  gemini: {
    enabled: boolean;
    model: string;
    apiKeyEnc: string | null;
    apiKeyLast4: string | null;
  };
  llama: {
    enabled: boolean;
    baseUrl: string;
    model: string;
    apiKeyEnc: string | null;
    apiKeyLast4: string | null;
  };
  updatedAt: string;
  updatedBy: string;
}

export interface PlatformAiSettingsPatch {
  activeProvider?: LLMProviderId;
  fallbackProvider?: LLMProviderId | 'none';
  allowUserProviderOverride?: boolean;
  hubagy?: {
    enabled?: boolean;
    baseUrl?: string;
    protocol?: AiProviderProtocol;
    model?: string;
    temperature?: number;
    maxTokens?: number;
    apiKey?: string | null;
  };
  openrouter?: {
    enabled?: boolean;
    baseUrl?: string;
    model?: string;
    siteTitle?: string;
    temperature?: number;
    maxTokens?: number;
    apiKey?: string | null;
  };
  gemini?: {
    enabled?: boolean;
    model?: string;
    apiKey?: string | null;
  };
  llama?: {
    enabled?: boolean;
    baseUrl?: string;
    model?: string;
    apiKey?: string | null;
  };
}

interface DatabaseSchemaState {
  users: StoredUser[];
  passwordResets: PasswordResetRecord[];
  auditLogs: AuditLog[];
  metricsDaily: DailyMetricPoint[];
  storedFiles: StoredFileRecord[];
  siteSettings: DynamicSiteSettings;
  platformAiSettings?: StoredPlatformAiSettings;
  userSessions: StoredDeviceSession[];
  organizations: StoredOrganization[];
  organizationMembers: OrganizationMember[];
  organizationInvites: StoredOrganizationInvite[];
  apiKeys: StoredApiKey[];
}

const DATA_DIR = env.DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'kore_postgres_store.json');
const PERSIST_DEBOUNCE_MS = 250;
const MAX_METRIC_DAYS = 400;

const DEMO_ADMIN_EMAIL = 'admin@kore.dev';
const DEMO_ADMIN_PASSWORD = 'Admin@123456';
const DEMO_CLIENT_PASSWORD = 'Cliente@123456';

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || `org-${crypto.randomBytes(3).toString('hex')}`
  );
}

function createDefaultSiteSettings(nowIso = new Date().toISOString()): DynamicSiteSettings {
  return {
    flags: {
      registrationEnabled: true,
      socialLoginEnabled: true,
      magicLinkEnabled: true,
      requireAdminMfa: false,
      maintenanceMode: false,
    },
    announcementBanner: '',
    publicHeadlinePt: '',
    publicHeadlineEs: '',
    publicHeadlineEn: '',
    supportEmail: 'support@kore.dev',
    updatedAt: nowIso,
    updatedBy: 'system',
  };
}

function createDefaultPlatformAiSettings(nowIso = new Date().toISOString()): StoredPlatformAiSettings {
  return {
    activeProvider: 'hubagy',
    fallbackProvider: 'openrouter',
    allowUserProviderOverride: true,
    hubagy: {
      enabled: true,
      baseUrl: env.HUBAGY_BASE_URL || 'https://ctrl.hubagy.com/v1',
      protocol: env.HUBAGY_PROTOCOL === 'anthropic' ? 'anthropic' : 'openai',
      model: env.HUBAGY_DEFAULT_MODEL || 'gemini-helium-low',
      temperature: 0.4,
      maxTokens: 1024,
      apiKeyEnc: null,
      apiKeyLast4: null,
    },
    openrouter: {
      enabled: true,
      baseUrl: env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
      model: env.OPENROUTER_DEFAULT_MODEL || 'meta-llama/llama-3.3-70b-instruct',
      siteTitle: 'CRM Alto Nível',
      temperature: 0.5,
      maxTokens: 1024,
      apiKeyEnc: null,
      apiKeyLast4: null,
    },
    gemini: {
      enabled: true,
      model: env.GEMINI_DEFAULT_MODEL || 'gemini-3.8-flash',
      apiKeyEnc: null,
      apiKeyLast4: null,
    },
    llama: {
      enabled: false,
      baseUrl: env.LLAMA_API_BASE_URL || 'https://api.groq.com/openai/v1',
      model: env.LLAMA_DEFAULT_MODEL || 'llama-3.3-70b-versatile',
      apiKeyEnc: null,
      apiKeyLast4: null,
    },
    updatedAt: nowIso,
    updatedBy: 'system',
  };
}

function normalizePlatformAiSettings(
  raw?: Partial<StoredPlatformAiSettings> | null
): StoredPlatformAiSettings {
  const def = createDefaultPlatformAiSettings();
  if (!raw || typeof raw !== 'object') return def;
  const validProviders: LLMProviderId[] = ['hubagy', 'openrouter', 'gemini', 'llama'];
  const activeProvider: LLMProviderId = validProviders.includes(raw.activeProvider as LLMProviderId)
    ? (raw.activeProvider as LLMProviderId)
    : def.activeProvider;
  const fallbackProvider: LLMProviderId | 'none' =
    raw.fallbackProvider === 'none'
      ? 'none'
      : validProviders.includes(raw.fallbackProvider as LLMProviderId)
        ? (raw.fallbackProvider as LLMProviderId)
        : def.fallbackProvider;

  return {
    activeProvider,
    fallbackProvider,
    allowUserProviderOverride:
      typeof raw.allowUserProviderOverride === 'boolean'
        ? raw.allowUserProviderOverride
        : def.allowUserProviderOverride,
    hubagy: {
      enabled: typeof raw.hubagy?.enabled === 'boolean' ? raw.hubagy.enabled : def.hubagy.enabled,
      baseUrl: (raw.hubagy?.baseUrl || def.hubagy.baseUrl).trim().replace(/\/+$/, ''),
      protocol: raw.hubagy?.protocol === 'openai' ? 'openai' : 'anthropic',
      model: (raw.hubagy?.model || def.hubagy.model).trim() || 'gemini-helium-low',
      temperature: Number.isFinite(Number(raw.hubagy?.temperature))
        ? Math.min(1.5, Math.max(0, Number(raw.hubagy?.temperature)))
        : def.hubagy.temperature,
      maxTokens: Number.isFinite(Number(raw.hubagy?.maxTokens))
        ? Math.min(8192, Math.max(128, Math.round(Number(raw.hubagy?.maxTokens))))
        : def.hubagy.maxTokens,
      apiKeyEnc: raw.hubagy?.apiKeyEnc ? String(raw.hubagy.apiKeyEnc) : null,
      apiKeyLast4: raw.hubagy?.apiKeyLast4 ? String(raw.hubagy.apiKeyLast4) : null,
    },
    openrouter: {
      enabled:
        typeof raw.openrouter?.enabled === 'boolean'
          ? raw.openrouter.enabled
          : def.openrouter.enabled,
      baseUrl: (raw.openrouter?.baseUrl || def.openrouter.baseUrl).trim().replace(/\/+$/, ''),
      model: (raw.openrouter?.model || def.openrouter.model).trim() || def.openrouter.model,
      siteTitle: (raw.openrouter?.siteTitle || def.openrouter.siteTitle).trim() || def.openrouter.siteTitle,
      temperature: Number.isFinite(Number(raw.openrouter?.temperature))
        ? Math.min(1.5, Math.max(0, Number(raw.openrouter?.temperature)))
        : def.openrouter.temperature,
      maxTokens: Number.isFinite(Number(raw.openrouter?.maxTokens))
        ? Math.min(8192, Math.max(128, Math.round(Number(raw.openrouter?.maxTokens))))
        : def.openrouter.maxTokens,
      apiKeyEnc: raw.openrouter?.apiKeyEnc ? String(raw.openrouter.apiKeyEnc) : null,
      apiKeyLast4: raw.openrouter?.apiKeyLast4 ? String(raw.openrouter.apiKeyLast4) : null,
    },
    gemini: {
      enabled: typeof raw.gemini?.enabled === 'boolean' ? raw.gemini.enabled : def.gemini.enabled,
      model: (raw.gemini?.model || def.gemini.model).trim() || def.gemini.model,
      apiKeyEnc: raw.gemini?.apiKeyEnc ? String(raw.gemini.apiKeyEnc) : null,
      apiKeyLast4: raw.gemini?.apiKeyLast4 ? String(raw.gemini.apiKeyLast4) : null,
    },
    llama: {
      enabled: typeof raw.llama?.enabled === 'boolean' ? raw.llama.enabled : def.llama.enabled,
      baseUrl: (raw.llama?.baseUrl || def.llama.baseUrl).trim().replace(/\/+$/, ''),
      model: (raw.llama?.model || def.llama.model).trim() || def.llama.model,
      apiKeyEnc: raw.llama?.apiKeyEnc ? String(raw.llama.apiKeyEnc) : null,
      apiKeyLast4: raw.llama?.apiKeyLast4 ? String(raw.llama.apiKeyLast4) : null,
    },
    updatedAt: raw.updatedAt || def.updatedAt,
    updatedBy: raw.updatedBy || def.updatedBy,
  };
}

function normalizeStoredUser(
  raw: Partial<StoredUser> & Pick<StoredUser, 'id' | 'name' | 'email' | 'passwordHash'>
): StoredUser {
  const nowIso = new Date().toISOString();
  return {
    role: UserRole.CLIENT,
    status: UserStatus.ACTIVE,
    locale: 'pt-BR',
    department: 'General',
    emailVerified: false,
    twoFactorEnabled: false,
    oauthProviders: [],
    avatarUrl: null,
    lastLoginAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    tokenVersion: 0,
    twoFactorSecretEnc: null,
    twoFactorPendingSecretEnc: null,
    twoFactorBackupHashes: [],
    twoFactorLastStep: null,
    ...raw,
  };
}

function formatDateKey(date: Date): { date: string; label: string } {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return {
    date: `${yyyy}-${mm}-${dd}`,
    label: `${dd}/${mm}`,
  };
}

function buildMetricsSeries(now: Date, userCount: number, demo: boolean): DailyMetricPoint[] {
  const metricsDaily: DailyMetricPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const { date, label } = formatDateKey(d);
    if (!demo) {
      metricsDaily.push({ date, label, usersCount: userCount, loginsCount: 0, actionsCount: 0 });
      continue;
    }
    const dayIndex = 29 - i;
    const wave = Math.sin(dayIndex * 0.45);
    const progressiveUsers = Math.min(
      userCount,
      Math.max(1, Math.ceil(((dayIndex + 1) / 30) * userCount))
    );
    metricsDaily.push({
      date,
      label,
      usersCount: i === 0 ? userCount : progressiveUsers,
      loginsCount: Math.max(8, Math.round(18 + dayIndex * 1.4 + wave * 6)),
      actionsCount: Math.max(25, Math.round(64 + dayIndex * 4.8 + wave * 18)),
    });
  }
  return metricsDaily;
}

function createDemoSeed(): DatabaseSchemaState {
  const now = new Date();
  const nowIso = now.toISOString();
  const adminHash = hashPasswordSync(DEMO_ADMIN_PASSWORD);
  const clientHash = hashPasswordSync(DEMO_CLIENT_PASSWORD);

  const initialUsers: StoredUser[] = [
    normalizeStoredUser({
      id: 'usr_admin_01',
      name: 'Rafael Araujo',
      email: DEMO_ADMIN_EMAIL,
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      department: 'Platform Architecture',
      emailVerified: true,
      lastLoginAt: nowIso,
      createdAt: new Date(now.getTime() - 28 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
    normalizeStoredUser({
      id: 'usr_client_01',
      name: 'Beatriz Monteiro',
      email: 'cliente@kore.dev',
      passwordHash: clientHash,
      department: 'Operations',
      emailVerified: true,
      lastLoginAt: new Date(now.getTime() - 2 * 3600000).toISOString(),
      createdAt: new Date(now.getTime() - 24 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
    normalizeStoredUser({
      id: 'usr_client_02',
      name: 'Carlos Méndez',
      email: 'carlos.mendez@kore.dev',
      passwordHash: clientHash,
      locale: 'es',
      department: 'Finance',
      emailVerified: true,
      lastLoginAt: new Date(now.getTime() - 14 * 3600000).toISOString(),
      createdAt: new Date(now.getTime() - 19 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
    normalizeStoredUser({
      id: 'usr_admin_02',
      name: 'Elena Rostova',
      email: 'elena.rostova@kore.dev',
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      locale: 'en',
      department: 'Security & Compliance',
      emailVerified: true,
      lastLoginAt: new Date(now.getTime() - 6 * 3600000).toISOString(),
      createdAt: new Date(now.getTime() - 15 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
    normalizeStoredUser({
      id: 'usr_client_03',
      name: 'Lucas Ferreira',
      email: 'lucas.ferreira@kore.dev',
      passwordHash: clientHash,
      status: UserStatus.SUSPENDED,
      department: 'External Partner',
      emailVerified: false,
      lastLoginAt: new Date(now.getTime() - 7 * 86400000).toISOString(),
      createdAt: new Date(now.getTime() - 12 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
  ];

  const defaultOrg: StoredOrganization = {
    id: 'org_kore_hq',
    name: 'Kore Enterprise HQ',
    slug: 'kore-hq',
    plan: 'enterprise',
    ownerId: 'usr_admin_01',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const defaultMembers: OrganizationMember[] = [
    {
      organizationId: 'org_kore_hq',
      userId: 'usr_admin_01',
      userName: 'Rafael Araujo',
      userEmail: DEMO_ADMIN_EMAIL,
      role: 'owner',
      joinedAt: nowIso,
    },
    {
      organizationId: 'org_kore_hq',
      userId: 'usr_admin_02',
      userName: 'Elena Rostova',
      userEmail: 'elena.rostova@kore.dev',
      role: 'admin',
      joinedAt: nowIso,
    },
    {
      organizationId: 'org_kore_hq',
      userId: 'usr_client_01',
      userName: 'Beatriz Monteiro',
      userEmail: 'cliente@kore.dev',
      role: 'member',
      joinedAt: nowIso,
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'log_seed_01',
      timestamp: new Date(now.getTime() - 45 * 60000).toISOString(),
      actorId: 'usr_admin_01',
      actorEmail: DEMO_ADMIN_EMAIL,
      actorRole: UserRole.ADMIN,
      action: 'SYSTEM_BOOT_CHECKS',
      category: 'security',
      resource: '/api/infra/status',
      status: 'success',
      ipAddress: '10.24.0.1',
      latencyMs: 2,
      metadata: { jwtAlg: 'HS256', multiTenant: 'active', apiKeys: 'scoped' },
    },
  ];

  return {
    users: initialUsers,
    passwordResets: [],
    auditLogs,
    metricsDaily: buildMetricsSeries(now, initialUsers.length, true),
    storedFiles: [],
    siteSettings: createDefaultSiteSettings(nowIso),
    platformAiSettings: createDefaultPlatformAiSettings(nowIso),
    userSessions: [],
    organizations: [defaultOrg],
    organizationMembers: defaultMembers,
    organizationInvites: [],
    apiKeys: [],
  };
}

function createBootstrapSeed(): DatabaseSchemaState {
  const email = env.ADMIN_BOOTSTRAP_EMAIL;
  const password = env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!email || password.length < env.PASSWORD_MIN_LENGTH) {
    throw new Error(
      '[db] Empty database and no valid bootstrap administrator. Set ADMIN_BOOTSTRAP_EMAIL and ' +
        `ADMIN_BOOTSTRAP_PASSWORD (min ${env.PASSWORD_MIN_LENGTH} chars), or SEED_DEMO_DATA=true outside production.`
    );
  }
  const now = new Date();
  const nowIso = now.toISOString();
  const adminId = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const admin = normalizeStoredUser({
    id: adminId,
    name: env.ADMIN_BOOTSTRAP_NAME,
    email,
    passwordHash: hashPasswordSync(password),
    role: UserRole.ADMIN,
    status: UserStatus.ACTIVE,
    locale: env.DEFAULT_LOCALE,
    department: 'Administration',
    emailVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  const orgId = `org_${crypto.randomBytes(6).toString('hex')}`;
  return {
    users: [admin],
    passwordResets: [],
    auditLogs: [],
    metricsDaily: buildMetricsSeries(now, 1, false),
    storedFiles: [],
    siteSettings: createDefaultSiteSettings(nowIso),
    platformAiSettings: createDefaultPlatformAiSettings(nowIso),
    userSessions: [],
    organizations: [
      {
        id: orgId,
        name: 'Primary Organization',
        slug: 'primary-org',
        plan: 'enterprise',
        ownerId: adminId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    organizationMembers: [
      {
        organizationId: orgId,
        userId: adminId,
        userName: admin.name,
        userEmail: admin.email,
        role: 'owner',
        joinedAt: nowIso,
      },
    ],
    organizationInvites: [],
    apiKeys: [],
  };
}

function createInitialSeed(): DatabaseSchemaState {
  return env.SEED_DEMO_DATA ? createDemoSeed() : createBootstrapSeed();
}

function normalizeLoadedState(parsed: Partial<DatabaseSchemaState>): DatabaseSchemaState {
  const defaults = createDefaultSiteSettings();
  return {
    users: (parsed.users || []).map((u) => normalizeStoredUser(u)),
    passwordResets: parsed.passwordResets ?? [],
    auditLogs: parsed.auditLogs ?? [],
    metricsDaily: parsed.metricsDaily ?? [],
    storedFiles: parsed.storedFiles ?? [],
    siteSettings: {
      ...defaults,
      ...(parsed.siteSettings || {}),
      flags: {
        ...defaults.flags,
        ...(parsed.siteSettings?.flags || {}),
      },
    },
    platformAiSettings: normalizePlatformAiSettings(parsed.platformAiSettings),
    userSessions: parsed.userSessions ?? [],
    organizations: parsed.organizations ?? [],
    organizationMembers: parsed.organizationMembers ?? [],
    organizationInvites: parsed.organizationInvites ?? [],
    apiKeys: parsed.apiKeys ?? [],
  };
}

export class PostgresRepository {
  private _state: DatabaseSchemaState | null = null;
  private persistTimer: NodeJS.Timeout | null = null;
  private writing: Promise<void> = Promise.resolve();
  private dirty = false;

  constructor() {
    // SEC-06 (Crit-3): Defer local disk load / bootstrap seed until either
    // `initializeExternalDrivers()` hydrates from PostgreSQL or the first sync access occurs.
  }

  private get state(): DatabaseSchemaState {
    if (!this._state) {
      this._state = this.loadOrInitializeLocal();
      this.assertNoDemoCredentialsInProduction();
    }
    return this._state;
  }

  private set state(next: DatabaseSchemaState) {
    this._state = next;
  }

  /**
   * Returns `true` if state has been hydrated from PostgreSQL or loaded locally.
   */
  public isStateLoaded(): boolean {
    return this._state !== null;
  }

  /**
   * Connects the real PostgreSQL pool (`pgDriver`) when `POSTGRES_ENABLED=true`,
   * executes SQL migrations, and hydrates or seeds the primary state in PostgreSQL.
   * Propagates SQL/network load errors (`Crit-4`) so transient failures never overwrite PG with seed.
   */
  public async initializeExternalDrivers(): Promise<void> {
    const pgConnected = await pgDriver.initialize();
    if (!pgConnected) {
      // Dev/local fallback: hydrate from local JSON or bootstrap seed now
      void this.state;
      return;
    }

    const remoteSnapshot = await pgDriver.loadSnapshot<Partial<DatabaseSchemaState>>();
    if (remoteSnapshot && Array.isArray(remoteSnapshot.users) && remoteSnapshot.users.length > 0) {
      this._state = normalizeLoadedState(remoteSnapshot);
      this.assertNoDemoCredentialsInProduction();
    } else {
      const initial = this.loadOrInitializeLocal();
      this._state = initial;
      this.assertNoDemoCredentialsInProduction();
      await pgDriver.saveSnapshot(this._state);
    }
  }

  public isNativePostgresConnected(): boolean {
    return pgDriver.isActive();
  }

  private loadOrInitializeLocal(): DatabaseSchemaState {
    fs.mkdirSync(DATA_DIR, { recursive: true });

    if (fs.existsSync(DB_FILE)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<DatabaseSchemaState>;
        if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
          return normalizeLoadedState(parsed);
        }
      } catch (err) {
        const backup = path.join(DATA_DIR, `kore_postgres_store.corrupt-${Date.now()}.json`);
        fs.copyFileSync(DB_FILE, backup);
        console.error(`[db] Store file is corrupted. Backup saved to ${backup}.`, err);
      }
    }

    const seed = createInitialSeed();
    if (!pgDriver.isActive()) {
      this.writeAtomicSync(seed);
    }
    return seed;
  }

  private assertNoDemoCredentialsInProduction(): void {
    if (!env.IS_PRODUCTION || !this._state) return;
    const demoAdmin = this._state.users.find((u) => u.email === DEMO_ADMIN_EMAIL);
    if (!demoAdmin) return;
    const [, salt, hex] = demoAdmin.passwordHash.split('$');
    if (!salt || !hex) return;
    const derived = crypto.scryptSync(DEMO_ADMIN_PASSWORD, salt, Buffer.from(hex, 'hex').length, {
      N: 16384,
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024,
    });
    if (crypto.timingSafeEqual(derived, Buffer.from(hex, 'hex'))) {
      throw new Error(
        `[db] Demo account ${DEMO_ADMIN_EMAIL} still uses the public default password. ` +
          'Remove .data/kore_postgres_store.json or change the password before running in production.'
      );
    }
  }

  private writeAtomicSync(state: DatabaseSchemaState): void {
    const tmp = `${DB_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, DB_FILE);
  }

  private persist(): void {
    this.dirty = true;
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.writing = this.writing.then(() => this.flushAsync()).catch(() => undefined);
    }, PERSIST_DEBOUNCE_MS);
    this.persistTimer.unref?.();
  }

  private async flushAsync(): Promise<void> {
    if (!this.dirty || !this._state) return;
    this.dirty = false;
    try {
      if (pgDriver.isActive()) {
        const ok = await pgDriver.saveSnapshot(this._state);
        if (!ok) {
          this.dirty = true;
        }
        return;
      }
      const tmp = `${DB_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      const serialized = JSON.stringify(this._state);
      await fs.promises.writeFile(tmp, serialized, { encoding: 'utf8', mode: 0o600 });
      await fs.promises.rename(tmp, DB_FILE);
    } catch (err) {
      this.dirty = true;
      console.error('[db] Failed to persist store', err);
    }
  }

  public async flushToPostgres(): Promise<boolean> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    await this.writing.catch(() => undefined);
    if (!pgDriver.isActive() || !this._state) return false;
    const ok = await pgDriver.saveSnapshot(this._state);
    if (ok) {
      this.dirty = false;
    }
    return ok;
  }

  public flushSync(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (!this.dirty || !this._state) return;
    try {
      if (pgDriver.isActive()) {
        void pgDriver.saveSnapshot(this._state);
      } else {
        this.writeAtomicSync(this._state);
      }
      this.dirty = false;
    } catch (err) {
      console.error('[db] Failed to flush store on shutdown', err);
    }
  }

  public toPublicUser(user: StoredUser): User {
    const {
      passwordHash: _hash,
      tokenVersion: _tv,
      twoFactorSecretEnc: _sec,
      twoFactorPendingSecretEnc: _psec,
      twoFactorBackupHashes: _bak,
      twoFactorLastStep: _step,
      ...publicUser
    } = user;
    return publicUser;
  }

  private bumpTokenVersion(user: StoredUser): void {
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    const nowIso = new Date().toISOString();
    for (const s of this.state.userSessions) {
      if (s.userId === user.id && s.revokedAt === null) {
        s.revokedAt = nowIso;
      }
    }
  }

  public incrementTodayMetric(field: 'loginsCount' | 'actionsCount' | 'usersCount'): void {
    const { date, label } = formatDateKey(new Date());
    let todayPoint = this.state.metricsDaily.find((m) => m.date === date);
    if (!todayPoint) {
      todayPoint = {
        date,
        label,
        usersCount: this.state.users.length,
        loginsCount: 0,
        actionsCount: 0,
      };
      this.state.metricsDaily.push(todayPoint);
      if (this.state.metricsDaily.length > MAX_METRIC_DAYS) {
        this.state.metricsDaily = this.state.metricsDaily.slice(-MAX_METRIC_DAYS);
      }
    }
    if (field === 'usersCount') {
      todayPoint.usersCount = this.state.users.length;
    } else {
      todayPoint[field] += 1;
    }
    this.persist();
  }

  public listUsers(): User[] {
    return this.state.users.map((u) => this.toPublicUser(u));
  }

  public findUserById(id: string): User | null {
    const found = this.state.users.find((u) => u.id === id);
    return found ? this.toPublicUser(found) : null;
  }

  public findStoredUserById(id: string): StoredUser | null {
    return this.state.users.find((u) => u.id === id) || null;
  }

  public findStoredUserByEmail(email: string): StoredUser | null {
    const clean = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === clean) || null;
  }

  public getTokenVersion(id: string): number {
    return this.findStoredUserById(id)?.tokenVersion ?? 0;
  }

  public countActiveAdmins(excludeId?: string): number {
    return this.state.users.filter(
      (u) => u.role === UserRole.ADMIN && u.status === UserStatus.ACTIVE && u.id !== excludeId
    ).length;
  }

  public countMfaEnabledUsers(): number {
    return this.state.users.filter((u) => u.twoFactorEnabled).length;
  }

  public async verifyPasswordFor(user: StoredUser, passwordPlain: string): Promise<boolean> {
    return verifyPassword(passwordPlain, user.passwordHash);
  }

  public recordSuccessfulLogin(id: string): User | null {
    const stored = this.findStoredUserById(id);
    if (!stored) return null;
    stored.lastLoginAt = new Date().toISOString();
    this.incrementTodayMetric('loginsCount');
    return this.toPublicUser(stored);
  }

  // ==========================================================================
  // DEVICE SESSIONS & ROTATING REFRESH TOKENS (WITH REUSE DETECTION)
  // ==========================================================================
  public createDeviceSession(params: {
    userId: string;
    ipAddress: string;
    userAgent: string | undefined;
    expiresInDays?: number;
  }): { sessionId: string; rawRefreshToken: string } {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const { rawToken, tokenHash } = generatePrefixedToken('rt');
    const sessionId = `ses_${crypto.randomBytes(8).toString('hex')}`;
    const rawUa = String(params.userAgent || '').slice(0, 240);

    const session: StoredDeviceSession = {
      id: sessionId,
      userId: params.userId,
      refreshTokenHash: tokenHash,
      previousRefreshHash: null,
      deviceLabel: parseDeviceLabel(rawUa),
      userAgent: rawUa || 'API Client',
      ipAddress: params.ipAddress,
      createdAt: nowIso,
      lastActiveAt: nowIso,
      expiresAt: new Date(
        now + (params.expiresInDays ?? env.REFRESH_TOKEN_EXPIRES_DAYS) * 86400000
      ).toISOString(),
      revokedAt: null,
    };

    // Prune expired/revoked sessions and cap active sessions per user at 20
    this.state.userSessions = this.state.userSessions.filter(
      (s) => s.revokedAt === null && new Date(s.expiresAt).getTime() > now
    );
    const ownSessions = this.state.userSessions.filter((s) => s.userId === params.userId);
    if (ownSessions.length >= 20) {
      const oldest = ownSessions[ownSessions.length - 1];
      if (oldest) oldest.revokedAt = nowIso;
    }

    this.state.userSessions.unshift(session);
    this.persist();
    return { sessionId, rawRefreshToken: rawToken };
  }

  public validateAndTouchSession(sessionId: string, userId: string): boolean {
    const session = this.state.userSessions.find(
      (s) => s.id === sessionId && s.userId === userId
    );
    if (!session || session.revokedAt !== null) return false;
    const now = Date.now();
    if (new Date(session.expiresAt).getTime() <= now) return false;

    if (now - new Date(session.lastActiveAt).getTime() > 60_000) {
      session.lastActiveAt = new Date(now).toISOString();
      this.persist();
    }
    return true;
  }

  public rotateRefreshSession(
    rawRefreshToken: string,
    ipAddress: string
  ):
    | { status: 'rotated'; session: StoredDeviceSession; newRawRefreshToken: string }
    | { status: 'grace_reuse'; session: StoredDeviceSession }
    | { status: 'reuse_detected'; session: StoredDeviceSession }
    | { status: 'invalid' } {
    if (!rawRefreshToken) return { status: 'invalid' };
    const digest = hashToken(rawRefreshToken.trim());
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    const reused = this.state.userSessions.find((s) =>
      timingSafeEqualHex(s.previousRefreshHash, digest)
    );
    if (reused) {
      const rotatedMs = reused.previousRotatedAt ? new Date(reused.previousRotatedAt).getTime() : 0;
      const withinGraceWindow =
        reused.revokedAt === null &&
        rotatedMs > 0 &&
        now - rotatedMs <= 10_000 &&
        reused.ipAddress === ipAddress &&
        new Date(reused.expiresAt).getTime() > now;
      if (withinGraceWindow) {
        return { status: 'grace_reuse', session: reused };
      }
      reused.revokedAt = nowIso;
      this.persist();
      return { status: 'reuse_detected', session: reused };
    }

    const active = this.state.userSessions.find(
      (s) =>
        timingSafeEqualHex(s.refreshTokenHash, digest) &&
        s.revokedAt === null &&
        new Date(s.expiresAt).getTime() > now
    );
    if (!active) return { status: 'invalid' };

    const { rawToken: newRawRefreshToken, tokenHash: nextHash } = generatePrefixedToken('rt');
    active.previousRefreshHash = active.refreshTokenHash;
    active.previousRotatedAt = nowIso;
    active.refreshTokenHash = nextHash;
    active.lastActiveAt = nowIso;
    active.ipAddress = ipAddress;
    this.persist();

    return { status: 'rotated', session: active, newRawRefreshToken };
  }

  public listUserSessions(userId: string, currentSessionId?: string): DeviceSessionView[] {
    const now = Date.now();
    return this.state.userSessions
      .filter(
        (s) =>
          s.userId === userId &&
          s.revokedAt === null &&
          new Date(s.expiresAt).getTime() > now
      )
      .map((s) => ({
        id: s.id,
        userId: s.userId,
        deviceLabel: s.deviceLabel,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt,
        expiresAt: s.expiresAt,
        isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
      }));
  }

  public revokeSessionById(userId: string, sessionId: string): boolean {
    const session = this.state.userSessions.find(
      (s) => s.id === sessionId && s.userId === userId && s.revokedAt === null
    );
    if (!session) return false;
    session.revokedAt = new Date().toISOString();
    this.persist();
    return true;
  }

  public revokeOtherSessions(userId: string, keepSessionId?: string): number {
    let count = 0;
    const nowIso = new Date().toISOString();
    for (const s of this.state.userSessions) {
      if (s.userId === userId && s.revokedAt === null && s.id !== keepSessionId) {
        s.revokedAt = nowIso;
        count += 1;
      }
    }
    if (count > 0) this.persist();
    return count;
  }

  // ==========================================================================
  // USERS CRUD
  // ==========================================================================
  public async createUser(params: {
    name: string;
    email: string;
    passwordPlain: string;
    role: UserRole;
    status?: UserStatus;
    locale?: Locale;
    department?: string;
    emailVerified?: boolean;
    oauthProviders?: OAuthProviderId[];
    avatarUrl?: string | null;
  }): Promise<User> {
    if (this.findStoredUserByEmail(params.email)) {
      throw new Error('E-mail already registered');
    }
    const passwordHash = await hashPassword(params.passwordPlain);
    if (this.findStoredUserByEmail(params.email)) {
      throw new Error('E-mail already registered');
    }
    const nowIso = new Date().toISOString();
    const newUser = normalizeStoredUser({
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      name: params.name.trim(),
      email: params.email.trim().toLowerCase(),
      passwordHash,
      role: params.role,
      status: params.status || UserStatus.ACTIVE,
      locale: params.locale || 'pt-BR',
      department: params.department?.trim() || 'General',
      emailVerified: params.emailVerified ?? false,
      oauthProviders: params.oauthProviders ?? [],
      avatarUrl: params.avatarUrl ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    this.state.users.unshift(newUser);
    this.incrementTodayMetric('usersCount');
    return this.toPublicUser(newUser);
  }

  public async findOrLinkOAuthUser(params: {
    provider: OAuthProviderId;
    email: string;
    name: string;
    avatarUrl: string | null;
    allowCreate: boolean;
  }): Promise<{ stored: StoredUser; created: boolean } | null> {
    const cleanEmail = params.email.trim().toLowerCase();
    const existing = this.findStoredUserByEmail(cleanEmail);
    if (existing) {
      if (!existing.oauthProviders.includes(params.provider)) {
        existing.oauthProviders = [...existing.oauthProviders, params.provider];
      }
      existing.emailVerified = true;
      if (!existing.avatarUrl && params.avatarUrl) {
        existing.avatarUrl = params.avatarUrl;
      }
      existing.updatedAt = new Date().toISOString();
      this.persist();
      return { stored: existing, created: false };
    }

    if (!params.allowCreate) {
      return null;
    }

    const createdPublic = await this.createUser({
      name: params.name,
      email: cleanEmail,
      passwordPlain: generateStrongPassword(24),
      role: UserRole.CLIENT,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      oauthProviders: [params.provider],
      avatarUrl: params.avatarUrl,
      department: 'External',
    });
    const stored = this.findStoredUserById(createdPublic.id)!;
    return { stored, created: true };
  }

  public async updateUser(
    id: string,
    updates: {
      name?: string;
      email?: string;
      role?: UserRole;
      status?: UserStatus;
      locale?: Locale;
      department?: string;
      passwordPlain?: string;
      avatarUrl?: string | null;
      emailVerified?: boolean;
    }
  ): Promise<User> {
    const target = this.findStoredUserById(id);
    if (!target) {
      throw new Error('User not found');
    }
    const newHash = updates.passwordPlain ? await hashPassword(updates.passwordPlain) : null;

    if (updates.email && updates.email.toLowerCase() !== target.email.toLowerCase()) {
      const duplicate = this.findStoredUserByEmail(updates.email);
      if (duplicate && duplicate.id !== id) {
        throw new Error('E-mail already in use by another account');
      }
      target.email = updates.email.trim().toLowerCase();
      target.emailVerified = false;
      this.bumpTokenVersion(target);
    }
    if (updates.name !== undefined) target.name = updates.name.trim();
    if (updates.role !== undefined && updates.role !== target.role) {
      target.role = updates.role;
      this.bumpTokenVersion(target);
    }
    if (updates.status !== undefined && updates.status !== target.status) {
      target.status = updates.status;
      this.bumpTokenVersion(target);
    }
    if (updates.locale !== undefined) target.locale = updates.locale;
    if (updates.department !== undefined) target.department = updates.department.trim();
    if (updates.avatarUrl !== undefined) target.avatarUrl = updates.avatarUrl;
    if (updates.emailVerified !== undefined) target.emailVerified = updates.emailVerified;
    if (newHash) {
      target.passwordHash = newHash;
      this.bumpTokenVersion(target);
    }
    target.updatedAt = new Date().toISOString();
    this.persist();
    return this.toPublicUser(target);
  }

  // ==========================================================================
  // TOTP 2FA / MFA PERSISTENCE
  // ==========================================================================
  public savePendingTotpSecret(userId: string, secretEnc: string): void {
    const target = this.findStoredUserById(userId);
    if (!target) throw new Error('User not found');
    target.twoFactorPendingSecretEnc = secretEnc;
    this.persist();
  }

  public activateTotpMfa(
    userId: string,
    secretEnc: string,
    backupHashes: string[],
    matchedStep: number
  ): User {
    const target = this.findStoredUserById(userId);
    if (!target) throw new Error('User not found');
    target.twoFactorEnabled = true;
    target.twoFactorSecretEnc = secretEnc;
    target.twoFactorPendingSecretEnc = null;
    target.twoFactorBackupHashes = backupHashes;
    target.twoFactorLastStep = matchedStep;
    target.updatedAt = new Date().toISOString();
    this.bumpTokenVersion(target);
    this.persist();
    return this.toPublicUser(target);
  }

  public recordTotpStepUsed(userId: string, matchedStep: number): void {
    const target = this.findStoredUserById(userId);
    if (!target) return;
    target.twoFactorLastStep = matchedStep;
    this.persist();
  }

  public consumeBackupCode(userId: string, codeHash: string): boolean {
    const target = this.findStoredUserById(userId);
    if (!target || !Array.isArray(target.twoFactorBackupHashes)) return false;
    const idx = target.twoFactorBackupHashes.findIndex((h) => timingSafeEqualHex(h, codeHash));
    if (idx === -1) return false;
    target.twoFactorBackupHashes.splice(idx, 1);
    target.updatedAt = new Date().toISOString();
    this.persist();
    return true;
  }

  public disableTotpMfa(userId: string): User {
    const target = this.findStoredUserById(userId);
    if (!target) throw new Error('User not found');
    target.twoFactorEnabled = false;
    target.twoFactorSecretEnc = null;
    target.twoFactorPendingSecretEnc = null;
    target.twoFactorBackupHashes = [];
    target.twoFactorLastStep = null;
    target.updatedAt = new Date().toISOString();
    this.bumpTokenVersion(target);
    this.persist();
    return this.toPublicUser(target);
  }

  public revokeSessions(id: string): void {
    const target = this.findStoredUserById(id);
    if (!target) return;
    this.bumpTokenVersion(target);
    this.persist();
  }

  public deleteUser(id: string): boolean {
    const index = this.state.users.findIndex((u) => u.id === id);
    if (index === -1) return false;
    this.state.users.splice(index, 1);
    this.state.passwordResets = this.state.passwordResets.filter((r) => r.userId !== id);
    this.state.userSessions = this.state.userSessions.filter((s) => s.userId !== id);
    this.state.organizationMembers = this.state.organizationMembers.filter((m) => m.userId !== id);
    this.state.apiKeys = this.state.apiKeys.filter((k) => k.ownerId !== id);
    this.incrementTodayMetric('usersCount');
    return true;
  }

  // ==========================================================================
  // MULTI-TENANT ORGANIZATIONS, TEAM MEMBERS & INVITATIONS
  // ==========================================================================
  public listOrganizationsForUser(userId: string, includeAll = false): Organization[] {
    const myMemberships = new Map(
      this.state.organizationMembers
        .filter((m) => m.userId === userId)
        .map((m) => [m.organizationId, m.role] as const)
    );

    const visible = includeAll
      ? this.state.organizations
      : this.state.organizations.filter((o) => myMemberships.has(o.id));

    return visible.map((org) => ({
      ...org,
      membersCount: this.state.organizationMembers.filter((m) => m.organizationId === org.id)
        .length,
      myRole: myMemberships.get(org.id),
    }));
  }

  public findOrganizationById(orgId: string): StoredOrganization | null {
    return this.state.organizations.find((o) => o.id === orgId) || null;
  }

  public getOrganizationRole(orgId: string, userId: string): OrganizationRole | null {
    const found = this.state.organizationMembers.find(
      (m) => m.organizationId === orgId && m.userId === userId
    );
    return found?.role ?? null;
  }

  public createOrganization(params: {
    name: string;
    plan: OrganizationPlan;
    owner: User;
  }): Organization {
    const baseSlug = slugify(params.name);
    let uniqueSlug = baseSlug;
    let suffix = 1;
    while (this.state.organizations.some((o) => o.slug === uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${suffix++}`;
    }

    const nowIso = new Date().toISOString();
    const orgId = `org_${crypto.randomBytes(6).toString('hex')}`;
    const org: StoredOrganization = {
      id: orgId,
      name: params.name.trim(),
      slug: uniqueSlug,
      plan: params.plan,
      ownerId: params.owner.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.organizations.unshift(org);
    this.state.organizationMembers.push({
      organizationId: orgId,
      userId: params.owner.id,
      userName: params.owner.name,
      userEmail: params.owner.email,
      role: 'owner',
      joinedAt: nowIso,
    });
    this.persist();
    return {
      ...org,
      membersCount: 1,
      myRole: 'owner',
    };
  }

  public listOrganizationMembers(orgId: string): {
    members: OrganizationMember[];
    invites: OrganizationInvite[];
  } {
    const now = Date.now();
    const members = this.state.organizationMembers.filter((m) => m.organizationId === orgId);
    const invites = this.state.organizationInvites
      .filter(
        (i) =>
          i.organizationId === orgId &&
          i.acceptedAt === null &&
          new Date(i.expiresAt).getTime() > now
      )
      .map(({ tokenHash: _th, ...publicInvite }) => publicInvite);
    return { members, invites };
  }

  public createOrganizationInvite(params: {
    orgId: string;
    email: string;
    role: OrganizationRole;
    invitedByEmail: string;
  }): { invite: OrganizationInvite; rawToken: string } {
    const org = this.findOrganizationById(params.orgId);
    if (!org) throw new Error('Organization not found');
    const cleanEmail = params.email.trim().toLowerCase();

    const { rawToken, tokenHash } = generatePrefixedToken('oi');
    const now = Date.now();
    this.state.organizationInvites = this.state.organizationInvites.filter(
      (i) =>
        !(i.organizationId === params.orgId && i.email === cleanEmail && i.acceptedAt === null)
    );

    const storedInvite: StoredOrganizationInvite = {
      id: `inv_${crypto.randomBytes(6).toString('hex')}`,
      organizationId: org.id,
      organizationName: org.name,
      email: cleanEmail,
      role: params.role === 'owner' ? 'admin' : params.role,
      tokenHash,
      invitedByEmail: params.invitedByEmail,
      expiresAt: new Date(now + 7 * 86400000).toISOString(),
      acceptedAt: null,
      createdAt: new Date(now).toISOString(),
    };
    this.state.organizationInvites.unshift(storedInvite);
    this.persist();

    const { tokenHash: _th, ...publicInvite } = storedInvite;
    return { invite: publicInvite, rawToken };
  }

  public acceptOrganizationInvite(params: {
    rawToken: string;
    user: User;
  }): Organization | null {
    const digest = hashToken(params.rawToken.trim());
    const now = Date.now();
    const invite = this.state.organizationInvites.find(
      (i) =>
        timingSafeEqualHex(i.tokenHash, digest) &&
        i.acceptedAt === null &&
        new Date(i.expiresAt).getTime() > now
    );
    if (!invite) return null;
    if (invite.email.toLowerCase() !== params.user.email.toLowerCase()) {
      return null;
    }

    const org = this.findOrganizationById(invite.organizationId);
    if (!org) return null;

    const nowIso = new Date(now).toISOString();
    invite.acceptedAt = nowIso;

    const existingMember = this.state.organizationMembers.find(
      (m) => m.organizationId === org.id && m.userId === params.user.id
    );
    if (!existingMember) {
      this.state.organizationMembers.push({
        organizationId: org.id,
        userId: params.user.id,
        userName: params.user.name,
        userEmail: params.user.email,
        role: invite.role,
        joinedAt: nowIso,
      });
    }
    this.persist();

    const membersCount = this.state.organizationMembers.filter(
      (m) => m.organizationId === org.id
    ).length;
    return {
      ...org,
      membersCount,
      myRole: existingMember?.role ?? invite.role,
    };
  }

  public removeOrganizationMember(orgId: string, targetUserId: string): boolean {
    const idx = this.state.organizationMembers.findIndex(
      (m) => m.organizationId === orgId && m.userId === targetUserId
    );
    if (idx === -1) return false;
    const member = this.state.organizationMembers[idx];
    if (member.role === 'owner') {
      const ownersCount = this.state.organizationMembers.filter(
        (m) => m.organizationId === orgId && m.role === 'owner'
      ).length;
      if (ownersCount <= 1) {
        throw new Error('Cannot remove the sole owner of an organization');
      }
    }
    this.state.organizationMembers.splice(idx, 1);
    this.persist();
    return true;
  }

  // ==========================================================================
  // SCOPED MACHINE API KEYS (kb_live_...)
  // ==========================================================================
  private toPublicApiKey(stored: StoredApiKey): ApiKeyView {
    const { keyHash: _kh, ...view } = stored;
    return view;
  }

  public createApiKey(params: {
    name: string;
    ownerId: string;
    ownerEmail: string;
    organizationId: string | null;
    scopes: ApiKeyScope[];
    expiresInDays?: number | null;
  }): { apiKey: ApiKeyView; rawKey: string } {
    const { rawKey, keyPrefix, keyHash } = generateScopedApiKey();
    const now = Date.now();
    const expiresAt =
      params.expiresInDays && params.expiresInDays > 0
        ? new Date(now + params.expiresInDays * 86400000).toISOString()
        : null;

    const record: StoredApiKey = {
      id: `key_${crypto.randomBytes(8).toString('hex')}`,
      name: params.name.trim(),
      keyPrefix,
      keyHash,
      ownerId: params.ownerId,
      ownerEmail: params.ownerEmail,
      organizationId: params.organizationId,
      scopes: params.scopes,
      expiresAt,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: new Date(now).toISOString(),
    };
    this.state.apiKeys.unshift(record);
    this.persist();
    return { apiKey: this.toPublicApiKey(record), rawKey };
  }

  public listApiKeys(ownerId?: string): ApiKeyView[] {
    const items = ownerId
      ? this.state.apiKeys.filter((k) => k.ownerId === ownerId)
      : this.state.apiKeys;
    return items.map((k) => this.toPublicApiKey(k));
  }

  public findApiKeyById(id: string): ApiKeyView | null {
    const found = this.state.apiKeys.find((k) => k.id === id);
    return found ? this.toPublicApiKey(found) : null;
  }

  public verifyScopedApiKey(rawKey: string): ApiKeyView | null {
    if (!rawKey || !rawKey.startsWith('kb_live_')) return null;
    const digest = hashToken(rawKey.trim());
    const now = Date.now();
    const found = this.state.apiKeys.find(
      (k) =>
        timingSafeEqualHex(k.keyHash, digest) &&
        k.revokedAt === null &&
        (k.expiresAt === null || new Date(k.expiresAt).getTime() > now)
    );
    if (!found) return null;

    if (!found.lastUsedAt || now - new Date(found.lastUsedAt).getTime() > 60_000) {
      found.lastUsedAt = new Date(now).toISOString();
      this.persist();
    }
    return this.toPublicApiKey(found);
  }

  public revokeApiKey(id: string): ApiKeyView | null {
    const found = this.state.apiKeys.find((k) => k.id === id && k.revokedAt === null);
    if (!found) return null;
    found.revokedAt = new Date().toISOString();
    this.persist();
    return this.toPublicApiKey(found);
  }

  // ==========================================================================
  // ONE-TIME AUTH TOKENS (PASSWORD RESET, EMAIL VERIFICATION, MAGIC LINK)
  // ==========================================================================
  public storeOneTimeToken(params: {
    userId: string;
    email: string;
    tokenHash: string;
    purpose: OneTimeTokenPurpose;
    expiresInMinutes?: number;
  }): PasswordResetRecord {
    const now = Date.now();
    this.state.passwordResets = this.state.passwordResets.filter(
      (r) =>
        !(r.userId === params.userId && (r.purpose ?? 'password_reset') === params.purpose) &&
        r.usedAt === null &&
        new Date(r.expiresAt).getTime() > now
    );
    const record: PasswordResetRecord = {
      id: `tok_${crypto.randomBytes(8).toString('hex')}`,
      userId: params.userId,
      email: params.email,
      tokenHash: params.tokenHash,
      purpose: params.purpose,
      expiresAt: new Date(now + (params.expiresInMinutes ?? 30) * 60000).toISOString(),
      usedAt: null,
      createdAt: new Date(now).toISOString(),
    };
    this.state.passwordResets.unshift(record);
    this.persist();
    return record;
  }

  public storePasswordReset(params: {
    userId: string;
    email: string;
    tokenHash: string;
    expiresInMinutes?: number;
  }): PasswordResetRecord {
    return this.storeOneTimeToken({ ...params, purpose: 'password_reset' });
  }

  private takeValidOneTimeRecord(
    rawToken: string,
    expectedPurpose: OneTimeTokenPurpose
  ): PasswordResetRecord | null {
    const digest = hashToken(rawToken.trim());
    const record = this.state.passwordResets.find(
      (r) =>
        timingSafeEqualHex(r.tokenHash, digest) &&
        (r.purpose ?? 'password_reset') === expectedPurpose &&
        r.usedAt === null
    );
    if (!record) return null;
    if (new Date(record.expiresAt).getTime() < Date.now()) return null;
    record.usedAt = new Date().toISOString();
    return record;
  }

  public async consumePasswordReset(rawToken: string, newPasswordPlain: string): Promise<User | null> {
    const record = this.takeValidOneTimeRecord(rawToken, 'password_reset');
    if (!record) return null;
    const user = this.findStoredUserById(record.userId);
    if (!user) return null;

    user.passwordHash = await hashPassword(newPasswordPlain);
    user.updatedAt = new Date().toISOString();
    this.bumpTokenVersion(user);
    this.persist();
    return this.toPublicUser(user);
  }

  public consumeEmailVerification(rawToken: string): User | null {
    const record = this.takeValidOneTimeRecord(rawToken, 'email_verification');
    if (!record) return null;
    const user = this.findStoredUserById(record.userId);
    if (!user) return null;
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    this.persist();
    return this.toPublicUser(user);
  }

  public consumeMagicLink(rawToken: string): StoredUser | null {
    const record = this.takeValidOneTimeRecord(rawToken, 'magic_link');
    if (!record) return null;
    const user = this.findStoredUserById(record.userId);
    if (!user || user.status === UserStatus.SUSPENDED) return null;
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    this.persist();
    return user;
  }

  // ==========================================================================
  // OBJECT STORAGE METADATA
  // ==========================================================================
  public recordStoredFile(params: Omit<StoredFileRecord, 'id' | 'createdAt'>): StoredFileRecord {
    const id = `fil_${crypto.randomBytes(8).toString('hex')}`;
    const publicUrl =
      params.scope === 'attachment' && !params.publicUrl
        ? `/api/storage/files/${id}/download`
        : params.publicUrl;
    const rec: StoredFileRecord = {
      id,
      createdAt: new Date().toISOString(),
      ...params,
      publicUrl,
    };
    this.state.storedFiles.unshift(rec);
    if (this.state.storedFiles.length > 1000) {
      this.state.storedFiles.length = 1000;
    }
    this.persist();
    return rec;
  }

  public listStoredFiles(ownerId?: string): StoredFileRecord[] {
    if (!ownerId) return [...this.state.storedFiles];
    return this.state.storedFiles.filter((f) => f.ownerId === ownerId);
  }

  public findStoredFileById(id: string): StoredFileRecord | null {
    return this.state.storedFiles.find((f) => f.id === id) || null;
  }

  public findStoredFileByKey(storageKey: string): StoredFileRecord | null {
    return this.state.storedFiles.find((f) => f.storageKey === storageKey) || null;
  }

  public deleteStoredFileRecord(id: string): StoredFileRecord | null {
    const idx = this.state.storedFiles.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    const [removed] = this.state.storedFiles.splice(idx, 1);
    this.persist();
    return removed;
  }

  public getStorageStats(): { count: number; totalBytes: number } {
    return {
      count: this.state.storedFiles.length,
      totalBytes: this.state.storedFiles.reduce((acc, f) => acc + f.sizeBytes, 0),
    };
  }

  // ==========================================================================
  // DYNAMIC SITE SETTINGS & FEATURE FLAGS
  // ==========================================================================
  public getSiteSettings(): DynamicSiteSettings {
    return {
      ...this.state.siteSettings,
      flags: { ...this.state.siteSettings.flags },
    };
  }

  public updateSiteSettings(
    updates: {
      flags?: Partial<FeatureFlagsConfig>;
      announcementBanner?: string;
      publicHeadlinePt?: string;
      publicHeadlineEs?: string;
      publicHeadlineEn?: string;
      supportEmail?: string;
    },
    actorEmail: string
  ): DynamicSiteSettings {
    const current = this.state.siteSettings;
    if (updates.flags) {
      current.flags = {
        registrationEnabled:
          typeof updates.flags.registrationEnabled === 'boolean'
            ? updates.flags.registrationEnabled
            : current.flags.registrationEnabled,
        socialLoginEnabled:
          typeof updates.flags.socialLoginEnabled === 'boolean'
            ? updates.flags.socialLoginEnabled
            : current.flags.socialLoginEnabled,
        magicLinkEnabled:
          typeof updates.flags.magicLinkEnabled === 'boolean'
            ? updates.flags.magicLinkEnabled
            : current.flags.magicLinkEnabled,
        requireAdminMfa:
          typeof updates.flags.requireAdminMfa === 'boolean'
            ? updates.flags.requireAdminMfa
            : current.flags.requireAdminMfa,
        maintenanceMode:
          typeof updates.flags.maintenanceMode === 'boolean'
            ? updates.flags.maintenanceMode
            : current.flags.maintenanceMode,
      };
    }
    if (updates.announcementBanner !== undefined) {
      current.announcementBanner = updates.announcementBanner;
    }
    if (updates.publicHeadlinePt !== undefined) current.publicHeadlinePt = updates.publicHeadlinePt;
    if (updates.publicHeadlineEs !== undefined) current.publicHeadlineEs = updates.publicHeadlineEs;
    if (updates.publicHeadlineEn !== undefined) current.publicHeadlineEn = updates.publicHeadlineEn;
    if (updates.supportEmail !== undefined) current.supportEmail = updates.supportEmail;
    current.updatedAt = new Date().toISOString();
    current.updatedBy = actorEmail;
    this.persist();
    return this.getSiteSettings();
  }

  // ==========================================================================
  // PLATFORM AI ENGINE SETTINGS (ADMIN-MANAGED, AES-256-GCM AT REST)
  // ==========================================================================
  public getStoredPlatformAiSettings(): StoredPlatformAiSettings {
    if (!this.state.platformAiSettings) {
      this.state.platformAiSettings = createDefaultPlatformAiSettings();
    }
    return normalizePlatformAiSettings(this.state.platformAiSettings);
  }

  public getSafePlatformAiSettings(): SafePlatformAiSettings {
    const cfg = this.getStoredPlatformAiSettings();
    const resolveSource = (
      hasAdmin: boolean,
      hasEnv: boolean
    ): AiKeySource => (hasAdmin ? 'admin' : hasEnv ? 'env' : 'none');

    const hubagyHasAdmin = Boolean(cfg.hubagy.apiKeyEnc && cfg.hubagy.apiKeyLast4);
    const hubagyHasEnv = Boolean(env.HUBAGY_API_KEY);
    const orHasAdmin = Boolean(cfg.openrouter.apiKeyEnc && cfg.openrouter.apiKeyLast4);
    const orHasEnv = Boolean(env.OPENROUTER_API_KEY);
    const gemHasAdmin = Boolean(cfg.gemini.apiKeyEnc && cfg.gemini.apiKeyLast4);
    const gemHasEnv = Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    const llamaHasAdmin = Boolean(cfg.llama.apiKeyEnc && cfg.llama.apiKeyLast4);
    const llamaHasEnv = Boolean(env.LLAMA_API_KEY);

    return {
      activeProvider: cfg.activeProvider,
      fallbackProvider: cfg.fallbackProvider,
      allowUserProviderOverride: cfg.allowUserProviderOverride,
      hubagy: {
        enabled: cfg.hubagy.enabled,
        baseUrl: cfg.hubagy.baseUrl,
        protocol: cfg.hubagy.protocol,
        model: cfg.hubagy.model,
        temperature: cfg.hubagy.temperature,
        maxTokens: cfg.hubagy.maxTokens,
        hasApiKey: hubagyHasAdmin,
        apiKeyLast4: cfg.hubagy.apiKeyLast4,
        hasEnvFallback: hubagyHasEnv,
        effectiveKeySource: resolveSource(hubagyHasAdmin, hubagyHasEnv),
      },
      openrouter: {
        enabled: cfg.openrouter.enabled,
        baseUrl: cfg.openrouter.baseUrl,
        model: cfg.openrouter.model,
        siteTitle: cfg.openrouter.siteTitle,
        temperature: cfg.openrouter.temperature,
        maxTokens: cfg.openrouter.maxTokens,
        hasApiKey: orHasAdmin,
        apiKeyLast4: cfg.openrouter.apiKeyLast4,
        hasEnvFallback: orHasEnv,
        effectiveKeySource: resolveSource(orHasAdmin, orHasEnv),
      },
      gemini: {
        enabled: cfg.gemini.enabled,
        model: cfg.gemini.model,
        hasApiKey: gemHasAdmin,
        apiKeyLast4: cfg.gemini.apiKeyLast4,
        hasEnvFallback: gemHasEnv,
        effectiveKeySource: resolveSource(gemHasAdmin, gemHasEnv),
      },
      llama: {
        enabled: cfg.llama.enabled,
        baseUrl: cfg.llama.baseUrl,
        model: cfg.llama.model,
        hasApiKey: llamaHasAdmin,
        apiKeyLast4: cfg.llama.apiKeyLast4,
        hasEnvFallback: llamaHasEnv,
        effectiveKeySource: resolveSource(llamaHasAdmin, llamaHasEnv),
      },
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    };
  }

  public getPublicAiEngineSummary(): PublicAiEngineSummary {
    const safe = this.getSafePlatformAiSettings();
    return {
      activeProvider: safe.activeProvider,
      fallbackProvider: safe.fallbackProvider,
      allowUserProviderOverride: safe.allowUserProviderOverride,
      providers: [
        {
          id: 'hubagy',
          label: 'HubAgy',
          enabled: safe.hubagy.enabled,
          configured: safe.hubagy.effectiveKeySource !== 'none',
          model: safe.hubagy.model,
          protocol: safe.hubagy.protocol,
        },
        {
          id: 'openrouter',
          label: 'OpenRouter',
          enabled: safe.openrouter.enabled,
          configured: safe.openrouter.effectiveKeySource !== 'none',
          model: safe.openrouter.model,
        },
        {
          id: 'gemini',
          label: 'Google Gemini',
          enabled: safe.gemini.enabled,
          configured: safe.gemini.effectiveKeySource !== 'none',
          model: safe.gemini.model,
        },
        {
          id: 'llama',
          label: 'Meta Llama',
          enabled: safe.llama.enabled,
          configured: safe.llama.effectiveKeySource !== 'none',
          model: safe.llama.model,
        },
      ],
    };
  }

  public decryptPlatformAiKey(provider: LLMProviderId): string | null {
    const cfg = this.getStoredPlatformAiSettings();
    const decryptOpts = { domain: 'llm', fallbackSecret: env.JWT_SECRET };
    if (provider === 'hubagy') {
      const dec = cfg.hubagy.apiKeyEnc
        ? decryptSecretAtRest(cfg.hubagy.apiKeyEnc, env.ENCRYPTION_MASTER_KEY, decryptOpts)
        : null;
      return dec || env.HUBAGY_API_KEY || null;
    }
    if (provider === 'openrouter') {
      const dec = cfg.openrouter.apiKeyEnc
        ? decryptSecretAtRest(cfg.openrouter.apiKeyEnc, env.ENCRYPTION_MASTER_KEY, decryptOpts)
        : null;
      return dec || env.OPENROUTER_API_KEY || null;
    }
    if (provider === 'gemini') {
      const dec = cfg.gemini.apiKeyEnc
        ? decryptSecretAtRest(cfg.gemini.apiKeyEnc, env.ENCRYPTION_MASTER_KEY, decryptOpts)
        : null;
      const envKey = env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' ? env.GEMINI_API_KEY : '';
      return dec || envKey || null;
    }
    const dec = cfg.llama.apiKeyEnc
      ? decryptSecretAtRest(cfg.llama.apiKeyEnc, env.ENCRYPTION_MASTER_KEY, decryptOpts)
      : null;
    return dec || env.LLAMA_API_KEY || null;
  }

  public updatePlatformAiSettings(
    patch: PlatformAiSettingsPatch,
    actorEmail: string
  ): SafePlatformAiSettings {
    const current = this.getStoredPlatformAiSettings();
    const validProviders: LLMProviderId[] = ['hubagy', 'openrouter', 'gemini', 'llama'];

    const applyKeyPatch = (
      existingEnc: string | null,
      existingLast4: string | null,
      keyPatch: string | null | undefined
    ): { apiKeyEnc: string | null; apiKeyLast4: string | null } => {
      if (keyPatch === undefined) {
        return { apiKeyEnc: existingEnc, apiKeyLast4: existingLast4 };
      }
      if (keyPatch === null || keyPatch.trim() === '') {
        return { apiKeyEnc: null, apiKeyLast4: null };
      }
      const clean = keyPatch.trim();
      return {
        apiKeyEnc: encryptSecretAtRest(clean, env.ENCRYPTION_MASTER_KEY, 'llm'),
        apiKeyLast4: clean.slice(-4),
      };
    };

    if (patch.activeProvider && validProviders.includes(patch.activeProvider)) {
      current.activeProvider = patch.activeProvider;
    }
    if (
      patch.fallbackProvider === 'none' ||
      (patch.fallbackProvider && validProviders.includes(patch.fallbackProvider))
    ) {
      current.fallbackProvider = patch.fallbackProvider;
    }
    if (typeof patch.allowUserProviderOverride === 'boolean') {
      current.allowUserProviderOverride = patch.allowUserProviderOverride;
    }

    if (patch.hubagy) {
      const k = applyKeyPatch(
        current.hubagy.apiKeyEnc,
        current.hubagy.apiKeyLast4,
        patch.hubagy.apiKey
      );
      current.hubagy = {
        enabled:
          typeof patch.hubagy.enabled === 'boolean'
            ? patch.hubagy.enabled
            : current.hubagy.enabled,
        baseUrl:
          patch.hubagy.baseUrl !== undefined
            ? patch.hubagy.baseUrl.trim().replace(/\/+$/, '') || 'https://ctrl.hubagy.com/v1'
            : current.hubagy.baseUrl,
        protocol:
          patch.hubagy.protocol === 'openai'
            ? 'openai'
            : patch.hubagy.protocol === 'anthropic'
              ? 'anthropic'
              : current.hubagy.protocol,
        model:
          patch.hubagy.model !== undefined
            ? patch.hubagy.model.trim() || 'gemini-helium-low'
            : current.hubagy.model,
        temperature:
          patch.hubagy.temperature !== undefined
            ? Math.min(1.5, Math.max(0, Number(patch.hubagy.temperature) || 0))
            : current.hubagy.temperature,
        maxTokens:
          patch.hubagy.maxTokens !== undefined
            ? Math.min(8192, Math.max(128, Math.round(Number(patch.hubagy.maxTokens) || 1024)))
            : current.hubagy.maxTokens,
        apiKeyEnc: k.apiKeyEnc,
        apiKeyLast4: k.apiKeyLast4,
      };
    }

    if (patch.openrouter) {
      const k = applyKeyPatch(
        current.openrouter.apiKeyEnc,
        current.openrouter.apiKeyLast4,
        patch.openrouter.apiKey
      );
      current.openrouter = {
        enabled:
          typeof patch.openrouter.enabled === 'boolean'
            ? patch.openrouter.enabled
            : current.openrouter.enabled,
        baseUrl:
          patch.openrouter.baseUrl !== undefined
            ? patch.openrouter.baseUrl.trim().replace(/\/+$/, '') || 'https://openrouter.ai/api/v1'
            : current.openrouter.baseUrl,
        model:
          patch.openrouter.model !== undefined
            ? patch.openrouter.model.trim() || 'meta-llama/llama-3.3-70b-instruct'
            : current.openrouter.model,
        siteTitle:
          patch.openrouter.siteTitle !== undefined
            ? patch.openrouter.siteTitle.trim().slice(0, 80) || 'CRM Alto Nível'
            : current.openrouter.siteTitle,
        temperature:
          patch.openrouter.temperature !== undefined
            ? Math.min(1.5, Math.max(0, Number(patch.openrouter.temperature) || 0))
            : current.openrouter.temperature,
        maxTokens:
          patch.openrouter.maxTokens !== undefined
            ? Math.min(8192, Math.max(128, Math.round(Number(patch.openrouter.maxTokens) || 1024)))
            : current.openrouter.maxTokens,
        apiKeyEnc: k.apiKeyEnc,
        apiKeyLast4: k.apiKeyLast4,
      };
    }

    if (patch.gemini) {
      const k = applyKeyPatch(
        current.gemini.apiKeyEnc,
        current.gemini.apiKeyLast4,
        patch.gemini.apiKey
      );
      current.gemini = {
        enabled:
          typeof patch.gemini.enabled === 'boolean'
            ? patch.gemini.enabled
            : current.gemini.enabled,
        model:
          patch.gemini.model !== undefined
            ? patch.gemini.model.trim() || 'gemini-3.8-flash'
            : current.gemini.model,
        apiKeyEnc: k.apiKeyEnc,
        apiKeyLast4: k.apiKeyLast4,
      };
    }

    if (patch.llama) {
      const k = applyKeyPatch(
        current.llama.apiKeyEnc,
        current.llama.apiKeyLast4,
        patch.llama.apiKey
      );
      current.llama = {
        enabled:
          typeof patch.llama.enabled === 'boolean' ? patch.llama.enabled : current.llama.enabled,
        baseUrl:
          patch.llama.baseUrl !== undefined
            ? patch.llama.baseUrl.trim().replace(/\/+$/, '') || 'https://api.groq.com/openai/v1'
            : current.llama.baseUrl,
        model:
          patch.llama.model !== undefined
            ? patch.llama.model.trim() || 'llama-3.3-70b-versatile'
            : current.llama.model,
        apiKeyEnc: k.apiKeyEnc,
        apiKeyLast4: k.apiKeyLast4,
      };
    }

    current.updatedAt = new Date().toISOString();
    current.updatedBy = actorEmail;
    this.state.platformAiSettings = current;
    this.persist();
    return this.getSafePlatformAiSettings();
  }

  // ==========================================================================
  // AUDIT LOGS & METRICS
  // ==========================================================================
  public appendAuditLog(entry: Omit<AuditLog, 'id' | 'timestamp'>): AuditLog {
    const metaLocationId =
      typeof entry.metadata?.locationId === 'string' && entry.metadata.locationId.trim()
        ? entry.metadata.locationId.trim()
        : null;
    const metaAgencyId =
      typeof entry.metadata?.agencyId === 'string' && entry.metadata.agencyId.trim()
        ? entry.metadata.agencyId.trim()
        : null;
    const urlLocationMatch = entry.resource.match(/\/locations\/([^/?#]+)/);
    const urlAgencyMatch = entry.resource.match(/\/agencies\/([^/?#]+)/);
    const locationId =
      entry.locationId !== undefined
        ? entry.locationId
        : metaLocationId ?? (urlLocationMatch ? urlLocationMatch[1] : null);
    const agencyId =
      entry.agencyId !== undefined
        ? entry.agencyId
        : metaAgencyId ?? (urlAgencyMatch ? urlAgencyMatch[1] : null);

    const fullLog: AuditLog = {
      id: `log_${crypto.randomBytes(8).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
      agencyId: agencyId ?? null,
      locationId: locationId ?? null,
    };
    this.state.auditLogs.unshift(fullLog);
    if (this.state.auditLogs.length > env.AUDIT_LOG_MAX_ENTRIES) {
      this.state.auditLogs.length = env.AUDIT_LOG_MAX_ENTRIES;
    }
    this.incrementTodayMetric('actionsCount');
    return fullLog;
  }

  public listAuditLogs(params?: {
    category?: string;
    search?: string;
    actorId?: string;
    locationId?: string;
    agencyId?: string;
    locationIds?: string[];
    limit?: number;
  }): AuditLog[] {
    const limit = Math.min(500, Math.max(1, params?.limit ?? 100));
    const q = params?.search?.toLowerCase().slice(0, 120);
    const allowedLocSet = params?.locationIds ? new Set(params.locationIds) : null;
    const results: AuditLog[] = [];
    for (const l of this.state.auditLogs) {
      if (params?.actorId && l.actorId !== params.actorId) continue;
      if (params?.locationId) {
        const entryLoc =
          l.locationId ??
          (typeof l.metadata?.locationId === 'string' ? l.metadata.locationId : null);
        if (entryLoc !== params.locationId) continue;
      }
      if (params?.agencyId) {
        const entryAgency =
          l.agencyId ??
          (typeof l.metadata?.agencyId === 'string' ? l.metadata.agencyId : null);
        const entryLoc =
          l.locationId ??
          (typeof l.metadata?.locationId === 'string' ? l.metadata.locationId : null);
        const matchesAgency = entryAgency === params.agencyId;
        const matchesAgencyLocation = Boolean(allowedLocSet && entryLoc && allowedLocSet.has(entryLoc));
        if (!matchesAgency && !matchesAgencyLocation) continue;
      }
      if (params?.category && params.category !== 'all' && l.category !== params.category) continue;
      if (
        q &&
        !(
          l.actorEmail.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.resource.toLowerCase().includes(q) ||
          l.ipAddress.toLowerCase().includes(q)
        )
      ) {
        continue;
      }
      results.push(l);
      if (results.length >= limit) break;
    }
    return results;
  }

  public getDashboardSummary(days = 30): DashboardSummary {
    const clampedDays = Math.min(30, Math.max(7, days));
    const series = this.state.metricsDaily.slice(-clampedDays);
    const totalUsers = this.state.users.length;
    const activeUsers = this.state.users.filter((u) => u.status === UserStatus.ACTIVE).length;

    const loginsLast30d = series.reduce((acc, item) => acc + item.loginsCount, 0);
    const actionsLast30d = series.reduce((acc, item) => acc + item.actionsCount, 0);

    return {
      totals: {
        totalUsers,
        activeUsers,
        loginsLast30d,
        actionsLast30d,
        usersDeltaPct: 14.2,
        loginsDeltaPct: 18.6,
        actionsDeltaPct: 24.1,
      },
      series,
    };
  }

  /**
   * Tenant/user-scoped dashboard metrics for non-ADMIN callers.
   * Never leaks platform-wide user counts, global logins, or other tenants' activity.
   */
  public getScopedDashboardSummary(userId: string, days = 30): DashboardSummary {
    const clampedDays = Math.min(30, Math.max(7, days));
    const user = this.state.users.find((u) => u.id === userId);
    const isActive = user?.status === UserStatus.ACTIVE ? 1 : 0;

    const now = new Date();
    const bucketMap = new Map<string, DailyMetricPoint>();
    const dates: string[] = [];
    for (let i = clampedDays - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setUTCDate(now.getUTCDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      dates.push(dateStr);
      bucketMap.set(dateStr, {
        date: dateStr,
        label,
        usersCount: user ? 1 : 0,
        loginsCount: 0,
        actionsCount: 0,
      });
    }

    for (const log of this.state.auditLogs) {
      if (log.actorId !== userId) continue;
      const day = log.timestamp.slice(0, 10);
      const point = bucketMap.get(day);
      if (!point) continue;
      point.actionsCount += 1;
      if (log.category === 'auth' && log.action.includes('LOGIN') && log.status === 'success') {
        point.loginsCount += 1;
      }
    }

    const series = dates.map((d) => bucketMap.get(d)!);
    const loginsLast30d = series.reduce((acc, item) => acc + item.loginsCount, 0);
    const actionsLast30d = series.reduce((acc, item) => acc + item.actionsCount, 0);

    return {
      totals: {
        totalUsers: user ? 1 : 0,
        activeUsers: isActive,
        loginsLast30d,
        actionsLast30d,
        usersDeltaPct: 0,
        loginsDeltaPct: 0,
        actionsDeltaPct: 0,
      },
      series,
    };
  }
}

export const dbRepo = new PostgresRepository();
