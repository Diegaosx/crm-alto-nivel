import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  AgencyPlanTier,
  CrmAgency,
  CrmAgencyMember,
  CrmAgencyRole,
  CrmLocation,
  CrmLocationAddress,
  CrmLocationGeneralFlags,
  CrmLocationMember,
  CrmLocationRole,
  CrmLocationStatus,
  CrmModuleKey,
  CrmModulePermissionsMap,
  CrmOnboardingQuickWins,
  CrmOnboardingState,
  CrmSnapshot,
  CrmSnapshotDeployment,
  CrmWallet,
  CrmWalletTransaction,
  CrmWalletTransactionType,
  Locale,
  TurboStaticEventType,
  TurboStaticWebhookEventRecord,
} from '@kore-base/shared';
import { env } from '../config/env';
import {
  decryptSecretAtRest,
  encryptSecretAtRest,
  generatePrefixedToken,
  sanitizeInput,
} from '../security/crypto-shield';
import { isSafeLogoUrl } from '../security/ssrf-guard';
import { pgDriver } from './pg-driver';

export const ALL_SUB_ACCOUNT_MODULES: CrmModuleKey[] = [
  'launchpad',
  'dashboard',
  'conversations',
  'calendars',
  'contacts',
  'opportunities',
  'payments',
  'ai_studio',
  'ai_agents',
  'marketing',
  'automation',
  'sites',
  'memberships',
  'media_storage',
  'reputation',
  'reporting',
  'app_marketplace',
  'settings',
];

export function buildDefaultLocationPermissions(role: CrmLocationRole): CrmModulePermissionsMap {
  const isAdmin = role === 'ACCOUNT_ADMIN';
  const out = {} as CrmModulePermissionsMap;
  for (const mod of ALL_SUB_ACCOUNT_MODULES) {
    if (isAdmin) {
      out[mod] = { read: true, write: true, delete: true };
    } else {
      const restrictedForUser = mod === 'settings' || mod === 'payments' || mod === 'app_marketplace';
      out[mod] = {
        read: !restrictedForUser,
        write: !restrictedForUser && mod !== 'reporting',
        delete: false,
      };
    }
  }
  return out;
}

export function buildDefaultLocationGeneralFlags(): CrmLocationGeneralFlags {
  return {
    allowDuplicateContact: false,
    allowDuplicateOpportunity: true,
    mergeFacebookContactsByName: false,
    disableContactTimezone: false,
    hardBounceInvalidEmail: true,
    validatePhoneOnSave: true,
  };
}

interface StoredAgencyRecord extends Omit<CrmAgency, 'hasStripeConnect'> {
  stripeConnectEncrypted: string | null;
}

interface UserLocationPreference {
  pinnedLocationIds: string[];
  defaultLocationId: string | null;
}

interface CrmDatabaseState {
  agencies: StoredAgencyRecord[];
  agencyMembers: CrmAgencyMember[];
  locations: CrmLocation[];
  locationMembers: CrmLocationMember[];
  userLocationPreferences: Record<string, UserLocationPreference>;
  wallets: CrmWallet[];
  walletTransactions: CrmWalletTransaction[];
  onboardingStates: CrmOnboardingState[];
  snapshots: CrmSnapshot[];
  snapshotDeployments: CrmSnapshotDeployment[];
  turboWebhookEvents: TurboStaticWebhookEventRecord[];
}

const CRM_DB_FILE = path.join(env.DATA_DIR, 'crm_multi_tenant_store.json');
const PG_SNAPSHOT_ID = 'crm_multi_tenant';
const DEFAULT_WELCOME_CREDIT_CENTS = 200; // $2.00 initial wallet credit
const DEFAULT_AI_SPENDING_LIMIT_CENTS = 15000; // $150.00 monthly cap
const MAX_WALLET_TRANSACTIONS = 5000;
const MAX_TURBO_EVENTS = 5000;

function slugifyAgency(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || `agency-${crypto.randomBytes(3).toString('hex')}`
  );
}

function generateId(prefix: string, bytes = 8): string {
  return `${prefix}_${crypto.randomBytes(bytes).toString('hex')}`;
}

function computeSnapshotChecksum(
  assetsManifest: Record<string, unknown>,
  turboStaticManifest: Record<string, unknown> | null
): string {
  const canonical = JSON.stringify({ assetsManifest, turboStaticManifest });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function toPublicAgency(rec: StoredAgencyRecord): CrmAgency {
  const { stripeConnectEncrypted, ...rest } = rec;
  return {
    ...rest,
    hasStripeConnect: Boolean(stripeConnectEncrypted),
  };
}

function createEmptyState(): CrmDatabaseState {
  return {
    agencies: [],
    agencyMembers: [],
    locations: [],
    locationMembers: [],
    userLocationPreferences: {},
    wallets: [],
    walletTransactions: [],
    onboardingStates: [],
    snapshots: [],
    snapshotDeployments: [],
    turboWebhookEvents: [],
  };
}

function createDemoSeedState(): CrmDatabaseState {
  const nowIso = new Date().toISOString();
  const agencyId = 'agn_default_01';
  const locationId = 'diAa14bSgnmqrh5gxEml';
  const walletId = 'wal_default_01';

  return {
    agencies: [
      {
        id: agencyId,
        name: 'CRM Alto Nivel Demo Agency',
        slug: 'crm-alto-nivel-demo',
        ownerUserId: 'usr_admin_01',
        logoUrl: null,
        whiteLabelDomain: null,
        apiDomain: null,
        customCss: '',
        customJs: '',
        planTier: 'saas_pro_497',
        stripeConnectEncrypted: null,
        resellingConfig: {
          smsMarkupPct: 0,
          emailMarkupPct: 0,
          aiMarkupPct: 0,
        },
        complianceFlags: {
          hipaaEnabled: false,
          gdprConsentEnabled: true,
          lgpdConsentEnabled: true,
        },
        desktopAppConfig: {},
        mobileAppConfig: {},
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    agencyMembers: [
      {
        id: 'agm_default_01',
        agencyId,
        userId: 'usr_admin_01',
        role: 'agency_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'agm_default_02',
        agencyId,
        userId: 'usr_admin_02',
        role: 'agency_admin',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    locations: [
      {
        id: locationId,
        agencyId,
        friendlyName: 'Demo Business Sub-Account',
        legalName: 'Demo Business LTDA',
        email: 'admin@kore.dev',
        phone: '+55 11 99999-0000',
        website: 'https://example.com',
        niche: 'Business, Coaching & Consulting',
        currency: 'USD',
        timezone: 'America/Sao_Paulo',
        platformLocale: 'pt-BR',
        outboundLocale: 'pt-BR',
        logoUrl: null,
        address: {
          street: '',
          city: 'Sao Paulo',
          state: 'SP',
          postalCode: '',
          country: 'BR',
        },
        authorizedRep: {},
        generalFlags: buildDefaultLocationGeneralFlags(),
        callVoicemail: {},
        missedCallTextback: { enabled: false, message: '' },
        turboStaticSiteId: null,
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    locationMembers: [
      {
        id: 'lcm_default_01',
        locationId,
        userId: 'usr_admin_01',
        role: 'ACCOUNT_ADMIN',
        permissions: buildDefaultLocationPermissions('ACCOUNT_ADMIN'),
        onlyAssignedData: false,
        extension: '101',
        workingHours: {},
        emailSignature: '',
        isDefaultLocation: true,
        isPinned: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'lcm_default_02',
        locationId,
        userId: 'usr_client_01',
        role: 'ACCOUNT_USER',
        permissions: buildDefaultLocationPermissions('ACCOUNT_USER'),
        onlyAssignedData: true,
        extension: '102',
        workingHours: {},
        emailSignature: '',
        isDefaultLocation: true,
        isPinned: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    userLocationPreferences: {
      usr_admin_01: {
        pinnedLocationIds: [locationId],
        defaultLocationId: locationId,
      },
      usr_client_01: {
        pinnedLocationIds: [],
        defaultLocationId: locationId,
      },
    },
    wallets: [
      {
        id: walletId,
        agencyId,
        locationId,
        balanceCents: DEFAULT_WELCOME_CREDIT_CENTS,
        currency: 'USD',
        autoRechargeEnabled: false,
        autoRechargeThresholdCents: 1000,
        autoRechargeAmountCents: 2500,
        aiSpendingLimitCents: DEFAULT_AI_SPENDING_LIMIT_CENTS,
        aiSpentMonthCents: 0,
        aiPlan: 'pay_per_use',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    walletTransactions: [
      {
        id: 'wtx_default_01',
        walletId,
        agencyId,
        locationId,
        type: 'welcome_credit',
        amountCents: DEFAULT_WELCOME_CREDIT_CENTS,
        markupCents: 0,
        description: 'Initial welcome credit',
        metadata: { source: 'onboarding_seed' },
        createdAt: nowIso,
      },
    ],
    onboardingStates: [
      {
        locationId,
        answers: {},
        provisionedAssets: {},
        quickWins: {
          contactDone: false,
          calendarDone: false,
          pipelineDone: false,
          walletStepsCompleted: ['welcome_credit'],
        },
        completedAt: null,
        updatedAt: nowIso,
      },
    ],
    snapshots: [],
    snapshotDeployments: [],
    turboWebhookEvents: [],
  };
}

export class CrmMultiTenantStore {
  private _state: CrmDatabaseState | null = null;
  private persistTimer: NodeJS.Timeout | null = null;
  private initialized = false;

  constructor() {
    // SEC-06: Defer local load/seed until `initialize()` hydrates from PostgreSQL or first sync access
  }

  private get state(): CrmDatabaseState {
    if (!this._state) {
      this._state = this.loadLocalOrSeed();
    }
    return this._state;
  }

  private set state(next: CrmDatabaseState) {
    this._state = next;
  }

  private loadLocalOrSeed(): CrmDatabaseState {
    try {
      if (fs.existsSync(CRM_DB_FILE)) {
        const raw = JSON.parse(fs.readFileSync(CRM_DB_FILE, 'utf8')) as Partial<CrmDatabaseState>;
        return {
          ...createEmptyState(),
          ...raw,
        };
      }
    } catch (err) {
      console.warn(
        '[crm-store] Failed to load local store, starting fresh:',
        err instanceof Error ? err.message : err
      );
    }
    return env.SEED_DEMO_DATA ? createDemoSeedState() : createEmptyState();
  }

  public async initialize(): Promise<void> {
    if (this.initialized) return;
    if (pgDriver.isActive()) {
      // Propagates SQL/network errors (Crit-4) instead of overwriting PG with empty/seed state
      const snapshot = await pgDriver.loadSnapshot<Partial<CrmDatabaseState>>(PG_SNAPSHOT_ID);
      if (snapshot && Array.isArray(snapshot.agencies)) {
        this._state = {
          ...createEmptyState(),
          ...snapshot,
        };
      } else {
        const local = this.loadLocalOrSeed();
        this._state = local;
        await pgDriver.saveSnapshot(this._state, PG_SNAPSHOT_ID);
      }
    } else {
      void this.state;
    }
    this.initialized = true;
  }

  /**
   * Ensures a fresh production deployment has at least one Agency and default Sub-Account
   * linked to the bootstrapped administrator so the GHL v2 shell works immediately after login.
   */
  public ensureInitialWorkspace(ownerUserId: string, ownerEmail: string): void {
    if (this.state.agencies.length > 0) return;
    const agency = this.createAgency({
      name: 'CRM Alto Nivel',
      slug: 'crm-alto-nivel',
      ownerUserId,
      planTier: 'saas_pro_497',
    });
    this.createLocation({
      agencyId: agency.id,
      ownerUserId,
      friendlyName: 'Principal',
      legalName: 'CRM Alto Nivel',
      email: ownerEmail,
      niche: 'Marketing Agency',
      currency: 'USD',
      timezone: 'America/Sao_Paulo',
      platformLocale: env.DEFAULT_LOCALE,
      outboundLocale: env.DEFAULT_LOCALE,
    });
  }

  private schedulePersist(): void {
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.flushSync();
    }, 200);
    this.persistTimer.unref?.();
  }

  public async flushToPostgres(): Promise<boolean> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (!pgDriver.isActive() || !this._state) return false;
    return pgDriver.saveSnapshot(this._state, PG_SNAPSHOT_ID);
  }

  public flushSync(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (!this._state) return;
    if (pgDriver.isActive()) {
      void pgDriver.saveSnapshot(this._state, PG_SNAPSHOT_ID);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(CRM_DB_FILE), { recursive: true });
      const tmpPath = `${CRM_DB_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this._state), 'utf8');
      fs.renameSync(tmpPath, CRM_DB_FILE);
    } catch (err) {
      console.error('[crm-store] Failed atomic persist:', err instanceof Error ? err.message : err);
    }
  }

  public resetForTest(seed = false): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    this._state = seed ? createDemoSeedState() : createEmptyState();
    this.initialized = true;
  }

  // ==========================================================================
  // AGENCIES & AGENCY MEMBERS
  // ==========================================================================
  public listAgenciesForUser(userId: string, isSystemAdmin: boolean): CrmAgency[] {
    if (isSystemAdmin) {
      return this.state.agencies.map(toPublicAgency);
    }
    const allowedAgencyIds = new Set(
      this.state.agencyMembers.filter((m) => m.userId === userId).map((m) => m.agencyId)
    );
    return this.state.agencies
      .filter((a) => allowedAgencyIds.has(a.id) || a.ownerUserId === userId)
      .map(toPublicAgency);
  }

  public getAgencyById(agencyId: string): CrmAgency | null {
    const found = this.state.agencies.find((a) => a.id === agencyId);
    return found ? toPublicAgency(found) : null;
  }

  public getAgencyStripeConnectSecret(agencyId: string): string | null {
    const found = this.state.agencies.find((a) => a.id === agencyId);
    if (!found?.stripeConnectEncrypted) return null;
    return decryptSecretAtRest(found.stripeConnectEncrypted, env.ENCRYPTION_MASTER_KEY, {
      domain: 'agency_stripe',
      fallbackSecret: env.JWT_SECRET,
    });
  }

  public createAgency(input: {
    name: string;
    slug?: string;
    ownerUserId: string;
    planTier?: AgencyPlanTier;
    whiteLabelDomain?: string | null;
    apiDomain?: string | null;
  }): CrmAgency {
    const nowIso = new Date().toISOString();
    const cleanName = sanitizeInput(input.name, 160) || 'New Agency';
    let slug = slugifyAgency(input.slug || cleanName);
    if (this.state.agencies.some((a) => a.slug === slug)) {
      slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const record: StoredAgencyRecord = {
      id: generateId('agn'),
      name: cleanName,
      slug,
      ownerUserId: input.ownerUserId,
      logoUrl: null,
      whiteLabelDomain: input.whiteLabelDomain ? sanitizeInput(input.whiteLabelDomain, 255) : null,
      apiDomain: input.apiDomain ? sanitizeInput(input.apiDomain, 255) : null,
      customCss: '',
      customJs: '',
      planTier: input.planTier ?? 'saas_pro_497',
      stripeConnectEncrypted: null,
      resellingConfig: {},
      complianceFlags: { gdprConsentEnabled: true, lgpdConsentEnabled: true },
      desktopAppConfig: {},
      mobileAppConfig: {},
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.agencies.push(record);
    this.state.agencyMembers.push({
      id: generateId('agm'),
      agencyId: record.id,
      userId: input.ownerUserId,
      role: 'agency_owner',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Provision agency-level wallet
    this.state.wallets.push({
      id: generateId('wal'),
      agencyId: record.id,
      locationId: null,
      balanceCents: 0,
      currency: 'USD',
      autoRechargeEnabled: false,
      autoRechargeThresholdCents: 1000,
      autoRechargeAmountCents: 2500,
      aiSpendingLimitCents: DEFAULT_AI_SPENDING_LIMIT_CENTS,
      aiSpentMonthCents: 0,
      aiPlan: 'pay_per_use',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    this.schedulePersist();
    return toPublicAgency(record);
  }

  public updateAgency(
    agencyId: string,
    patch: {
      name?: string;
      logoUrl?: string | null;
      whiteLabelDomain?: string | null;
      apiDomain?: string | null;
      customCss?: string;
      customJs?: string;
      planTier?: AgencyPlanTier;
      stripeConnectSecret?: string | null;
      resellingConfig?: Record<string, unknown>;
      complianceFlags?: Record<string, boolean>;
      desktopAppConfig?: Record<string, unknown>;
      mobileAppConfig?: Record<string, unknown>;
    }
  ): CrmAgency | null {
    const found = this.state.agencies.find((a) => a.id === agencyId);
    if (!found) return null;

    if (patch.name !== undefined) found.name = sanitizeInput(patch.name, 160) || found.name;
    if (patch.logoUrl !== undefined && isSafeLogoUrl(patch.logoUrl)) {
      found.logoUrl = patch.logoUrl ? String(patch.logoUrl).trim() : null;
    }
    if (patch.whiteLabelDomain !== undefined) {
      found.whiteLabelDomain = patch.whiteLabelDomain
        ? sanitizeInput(patch.whiteLabelDomain, 255)
        : null;
    }
    if (patch.apiDomain !== undefined) {
      found.apiDomain = patch.apiDomain ? sanitizeInput(patch.apiDomain, 255) : null;
    }
    if (patch.customCss !== undefined) found.customCss = String(patch.customCss).slice(0, 50000);
    if (patch.customJs !== undefined) found.customJs = String(patch.customJs).slice(0, 50000);
    if (patch.planTier !== undefined) found.planTier = patch.planTier;
    if (patch.stripeConnectSecret !== undefined) {
      found.stripeConnectEncrypted = patch.stripeConnectSecret
        ? encryptSecretAtRest(patch.stripeConnectSecret, env.ENCRYPTION_MASTER_KEY, 'agency_stripe')
        : null;
    }
    if (patch.resellingConfig !== undefined) found.resellingConfig = patch.resellingConfig;
    if (patch.complianceFlags !== undefined) found.complianceFlags = patch.complianceFlags;
    if (patch.desktopAppConfig !== undefined) found.desktopAppConfig = patch.desktopAppConfig;
    if (patch.mobileAppConfig !== undefined) found.mobileAppConfig = patch.mobileAppConfig;
    found.updatedAt = new Date().toISOString();

    this.schedulePersist();
    return toPublicAgency(found);
  }

  public getAgencyMember(agencyId: string, userId: string): CrmAgencyMember | null {
    return (
      this.state.agencyMembers.find((m) => m.agencyId === agencyId && m.userId === userId) ?? null
    );
  }

  public listAgencyMembers(agencyId: string): CrmAgencyMember[] {
    return this.state.agencyMembers.filter((m) => m.agencyId === agencyId);
  }

  public upsertAgencyMember(
    agencyId: string,
    userId: string,
    role: CrmAgencyRole
  ): CrmAgencyMember {
    const nowIso = new Date().toISOString();
    const existing = this.state.agencyMembers.find(
      (m) => m.agencyId === agencyId && m.userId === userId
    );
    if (existing) {
      existing.role = role;
      existing.updatedAt = nowIso;
      this.schedulePersist();
      return { ...existing };
    }
    const created: CrmAgencyMember = {
      id: generateId('agm'),
      agencyId,
      userId,
      role,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.agencyMembers.push(created);
    this.schedulePersist();
    return { ...created };
  }

  // ==========================================================================
  // LOCATIONS (SUB-ACCOUNTS)
  // ==========================================================================
  public listLocationsForUser(
    userId: string,
    isSystemAdmin: boolean,
    agencyId?: string
  ): CrmLocation[] {
    const activeLocations = this.state.locations.filter(
      (l) => l.status !== 'deleted' && (!agencyId || l.agencyId === agencyId)
    );
    if (isSystemAdmin) {
      return activeLocations.map((l) => ({ ...l }));
    }
    const adminAgencyIds = new Set(
      this.state.agencyMembers
        .filter(
          (m) => m.userId === userId && (m.role === 'agency_owner' || m.role === 'agency_admin')
        )
        .map((m) => m.agencyId)
    );
    const memberLocationIds = new Set(
      this.state.locationMembers.filter((m) => m.userId === userId).map((m) => m.locationId)
    );
    return activeLocations
      .filter((l) => adminAgencyIds.has(l.agencyId) || memberLocationIds.has(l.id))
      .map((l) => ({ ...l }));
  }

  public listLocationsByAgency(agencyId: string, includeDeleted = false): CrmLocation[] {
    return this.state.locations
      .filter((l) => l.agencyId === agencyId && (includeDeleted || l.status !== 'deleted'))
      .map((l) => ({ ...l }));
  }

  public getLocationById(locationId: string): CrmLocation | null {
    const found = this.state.locations.find((l) => l.id === locationId);
    return found ? { ...found } : null;
  }

  public createLocation(input: {
    id?: string;
    agencyId: string;
    ownerUserId: string;
    friendlyName: string;
    legalName?: string;
    email?: string;
    phone?: string;
    website?: string;
    niche?: string;
    currency?: string;
    timezone?: string;
    platformLocale?: Locale;
    outboundLocale?: Locale;
    address?: CrmLocationAddress;
    welcomeCreditCents?: number;
  }): CrmLocation {
    const nowIso = new Date().toISOString();
    const locationId = input.id && /^[A-Za-z0-9_-]{6,48}$/.test(input.id)
      ? input.id
      : generateId('loc');

    const location: CrmLocation = {
      id: locationId,
      agencyId: input.agencyId,
      friendlyName: sanitizeInput(input.friendlyName, 180) || 'New Sub-Account',
      legalName: sanitizeInput(input.legalName || input.friendlyName, 200),
      email: sanitizeInput(input.email || '', 255),
      phone: sanitizeInput(input.phone || '', 64),
      website: sanitizeInput(input.website || '', 255),
      niche: sanitizeInput(input.niche || '', 160),
      currency: (input.currency || 'USD').toUpperCase().slice(0, 8),
      timezone: sanitizeInput(input.timezone || 'America/Sao_Paulo', 64),
      platformLocale: input.platformLocale || 'pt-BR',
      outboundLocale: input.outboundLocale || input.platformLocale || 'pt-BR',
      logoUrl: null,
      address: input.address || {},
      authorizedRep: {},
      generalFlags: buildDefaultLocationGeneralFlags(),
      callVoicemail: {},
      missedCallTextback: { enabled: false, message: '' },
      turboStaticSiteId: null,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.locations.push(location);

    // Grant creator ACCOUNT_ADMIN membership
    this.state.locationMembers.push({
      id: generateId('lcm'),
      locationId: location.id,
      userId: input.ownerUserId,
      role: 'ACCOUNT_ADMIN',
      permissions: buildDefaultLocationPermissions('ACCOUNT_ADMIN'),
      onlyAssignedData: false,
      extension: null,
      workingHours: {},
      emailSignature: '',
      isDefaultLocation: false,
      isPinned: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Provision wallet with $2.00 welcome credit by default
    const welcomeCents =
      typeof input.welcomeCreditCents === 'number' && input.welcomeCreditCents >= 0
        ? Math.floor(input.welcomeCreditCents)
        : DEFAULT_WELCOME_CREDIT_CENTS;

    const wallet: CrmWallet = {
      id: generateId('wal'),
      agencyId: input.agencyId,
      locationId: location.id,
      balanceCents: welcomeCents,
      currency: location.currency,
      autoRechargeEnabled: false,
      autoRechargeThresholdCents: 1000,
      autoRechargeAmountCents: 2500,
      aiSpendingLimitCents: DEFAULT_AI_SPENDING_LIMIT_CENTS,
      aiSpentMonthCents: 0,
      aiPlan: 'pay_per_use',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.wallets.push(wallet);

    if (welcomeCents > 0) {
      this.state.walletTransactions.unshift({
        id: generateId('wtx'),
        walletId: wallet.id,
        agencyId: input.agencyId,
        locationId: location.id,
        type: 'welcome_credit',
        amountCents: welcomeCents,
        markupCents: 0,
        description: 'Welcome credit on sub-account creation',
        metadata: { source: 'location_create' },
        createdAt: nowIso,
      });
    }

    // Provision initial onboarding state
    this.state.onboardingStates.push({
      locationId: location.id,
      answers: {},
      provisionedAssets: {},
      quickWins: {
        contactDone: false,
        calendarDone: false,
        pipelineDone: false,
        walletStepsCompleted: welcomeCents > 0 ? ['welcome_credit'] : [],
      },
      completedAt: null,
      updatedAt: nowIso,
    });

    this.schedulePersist();
    return { ...location };
  }

  public updateLocation(
    locationId: string,
    patch: Partial<{
      friendlyName: string;
      legalName: string;
      email: string;
      phone: string;
      website: string;
      niche: string;
      currency: string;
      timezone: string;
      platformLocale: Locale;
      outboundLocale: Locale;
      logoUrl: string | null;
      address: CrmLocationAddress;
      authorizedRep: Record<string, unknown>;
      generalFlags: Partial<CrmLocationGeneralFlags>;
      callVoicemail: Record<string, unknown>;
      missedCallTextback: Record<string, unknown>;
      turboStaticSiteId: string | null;
      status: CrmLocationStatus;
    }>
  ): CrmLocation | null {
    const found = this.state.locations.find((l) => l.id === locationId);
    if (!found) return null;

    if (patch.friendlyName !== undefined) {
      found.friendlyName = sanitizeInput(patch.friendlyName, 180) || found.friendlyName;
    }
    if (patch.legalName !== undefined) found.legalName = sanitizeInput(patch.legalName, 200);
    if (patch.email !== undefined) found.email = sanitizeInput(patch.email, 255);
    if (patch.phone !== undefined) found.phone = sanitizeInput(patch.phone, 64);
    if (patch.website !== undefined) found.website = sanitizeInput(patch.website, 255);
    if (patch.niche !== undefined) found.niche = sanitizeInput(patch.niche, 160);
    if (patch.currency !== undefined) found.currency = patch.currency.toUpperCase().slice(0, 8);
    if (patch.timezone !== undefined) found.timezone = sanitizeInput(patch.timezone, 64);
    if (patch.platformLocale !== undefined) found.platformLocale = patch.platformLocale;
    if (patch.outboundLocale !== undefined) found.outboundLocale = patch.outboundLocale;
    if (patch.logoUrl !== undefined && isSafeLogoUrl(patch.logoUrl)) {
      found.logoUrl = patch.logoUrl ? String(patch.logoUrl).trim() : null;
    }
    if (patch.address !== undefined) found.address = { ...found.address, ...patch.address };
    if (patch.authorizedRep !== undefined) found.authorizedRep = patch.authorizedRep;
    if (patch.generalFlags !== undefined) {
      found.generalFlags = { ...found.generalFlags, ...patch.generalFlags };
    }
    if (patch.callVoicemail !== undefined) found.callVoicemail = patch.callVoicemail;
    if (patch.missedCallTextback !== undefined) found.missedCallTextback = patch.missedCallTextback;
    if (patch.turboStaticSiteId !== undefined) found.turboStaticSiteId = patch.turboStaticSiteId;
    if (patch.status !== undefined) found.status = patch.status;
    found.updatedAt = new Date().toISOString();

    this.schedulePersist();
    return { ...found };
  }

  public softDeleteLocation(locationId: string): boolean {
    const found = this.state.locations.find((l) => l.id === locationId);
    if (!found || found.status === 'deleted') return false;
    found.status = 'deleted';
    found.updatedAt = new Date().toISOString();
    this.schedulePersist();
    return true;
  }

  // ==========================================================================
  // LOCATION MEMBERS & GRANULAR RBAC
  // ==========================================================================
  public listLocationMembers(locationId: string): CrmLocationMember[] {
    return this.state.locationMembers
      .filter((m) => m.locationId === locationId)
      .map((m) => ({ ...m }));
  }

  public getLocationMember(locationId: string, userId: string): CrmLocationMember | null {
    const found = this.state.locationMembers.find(
      (m) => m.locationId === locationId && m.userId === userId
    );
    return found ? { ...found } : null;
  }

  public getLocationMemberById(locationId: string, memberId: string): CrmLocationMember | null {
    const found = this.state.locationMembers.find(
      (m) => m.locationId === locationId && m.id === memberId
    );
    return found ? { ...found } : null;
  }

  public upsertLocationMember(input: {
    locationId: string;
    userId: string;
    role: CrmLocationRole;
    permissions?: Partial<CrmModulePermissionsMap>;
    onlyAssignedData?: boolean;
    extension?: string | null;
    workingHours?: Record<string, unknown>;
    emailSignature?: string;
    isDefaultLocation?: boolean;
    isPinned?: boolean;
  }): CrmLocationMember {
    const nowIso = new Date().toISOString();
    const existing = this.state.locationMembers.find(
      (m) => m.locationId === input.locationId && m.userId === input.userId
    );
    if (existing) {
      existing.role = input.role;
      if (input.permissions) {
        const merged = { ...buildDefaultLocationPermissions(input.role), ...existing.permissions };
        for (const key of ALL_SUB_ACCOUNT_MODULES) {
          if (input.permissions[key]) {
            merged[key] = { ...merged[key], ...input.permissions[key] };
          }
        }
        existing.permissions = merged;
      }
      if (input.onlyAssignedData !== undefined) existing.onlyAssignedData = input.onlyAssignedData;
      if (input.extension !== undefined) existing.extension = input.extension;
      if (input.workingHours !== undefined) existing.workingHours = input.workingHours;
      if (input.emailSignature !== undefined) {
        existing.emailSignature = String(input.emailSignature).slice(0, 4000);
      }
      if (input.isDefaultLocation !== undefined) {
        existing.isDefaultLocation = input.isDefaultLocation;
      }
      if (input.isPinned !== undefined) existing.isPinned = input.isPinned;
      existing.updatedAt = nowIso;
      this.schedulePersist();
      return { ...existing };
    }

    const basePerms = buildDefaultLocationPermissions(input.role);
    if (input.permissions) {
      for (const key of ALL_SUB_ACCOUNT_MODULES) {
        if (input.permissions[key]) {
          basePerms[key] = { ...basePerms[key], ...input.permissions[key] };
        }
      }
    }

    const created: CrmLocationMember = {
      id: generateId('lcm'),
      locationId: input.locationId,
      userId: input.userId,
      role: input.role,
      permissions: basePerms,
      onlyAssignedData: input.onlyAssignedData ?? input.role === 'ACCOUNT_USER',
      extension: input.extension ?? null,
      workingHours: input.workingHours ?? {},
      emailSignature: input.emailSignature ? String(input.emailSignature).slice(0, 4000) : '',
      isDefaultLocation: input.isDefaultLocation ?? false,
      isPinned: input.isPinned ?? false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.locationMembers.push(created);
    this.schedulePersist();
    return { ...created };
  }

  public removeLocationMember(locationId: string, memberId: string): boolean {
    const idx = this.state.locationMembers.findIndex(
      (m) => m.locationId === locationId && m.id === memberId
    );
    if (idx === -1) return false;
    this.state.locationMembers.splice(idx, 1);
    this.schedulePersist();
    return true;
  }

  private ensureUserLocationPreference(userId: string): UserLocationPreference {
    if (!this.state.userLocationPreferences) {
      this.state.userLocationPreferences = {};
    }
    let pref = this.state.userLocationPreferences[userId];
    if (!pref) {
      // One-time migration from legacy locationMembers flags without creating any memberships.
      const pinnedLocationIds: string[] = [];
      let defaultLocationId: string | null = null;
      for (const m of this.state.locationMembers) {
        if (m.userId !== userId) continue;
        if (m.isPinned && !pinnedLocationIds.includes(m.locationId)) {
          pinnedLocationIds.push(m.locationId);
        }
        if (m.isDefaultLocation) defaultLocationId = m.locationId;
      }
      pref = { pinnedLocationIds, defaultLocationId };
      this.state.userLocationPreferences[userId] = pref;
    }
    return pref;
  }

  public toggleLocationPin(
    locationId: string,
    userId: string,
    pinned: boolean
  ): UserLocationPreference | null {
    const loc = this.state.locations.find((l) => l.id === locationId && l.status !== 'deleted');
    if (!loc) return null;

    const pref = this.ensureUserLocationPreference(userId);
    const exists = pref.pinnedLocationIds.includes(locationId);
    if (pinned && !exists) {
      pref.pinnedLocationIds.push(locationId);
    } else if (!pinned && exists) {
      pref.pinnedLocationIds = pref.pinnedLocationIds.filter((id) => id !== locationId);
    }

    // Keep existing membership display flag synchronized if present, but NEVER fabricate a membership row.
    const existingMember = this.state.locationMembers.find(
      (m) => m.locationId === locationId && m.userId === userId
    );
    if (existingMember) {
      existingMember.isPinned = pinned;
      existingMember.updatedAt = new Date().toISOString();
    }

    this.schedulePersist();
    return {
      pinnedLocationIds: [...pref.pinnedLocationIds],
      defaultLocationId: pref.defaultLocationId,
    };
  }

  public setDefaultLocation(locationId: string, userId: string): UserLocationPreference | null {
    const loc = this.state.locations.find((l) => l.id === locationId && l.status !== 'deleted');
    if (!loc) return null;

    const pref = this.ensureUserLocationPreference(userId);
    pref.defaultLocationId = locationId;

    // Keep existing membership display flags synchronized if present, without ever creating new memberships.
    const nowIso = new Date().toISOString();
    for (const m of this.state.locationMembers) {
      if (m.userId !== userId) continue;
      const shouldBeDefault = m.locationId === locationId;
      if (m.isDefaultLocation !== shouldBeDefault) {
        m.isDefaultLocation = shouldBeDefault;
        m.updatedAt = nowIso;
      }
    }

    this.schedulePersist();
    return {
      pinnedLocationIds: [...pref.pinnedLocationIds],
      defaultLocationId: pref.defaultLocationId,
    };
  }

  public getUserLocationPreferences(userId: string): {
    pinnedLocationIds: string[];
    defaultLocationId: string | null;
  } {
    const activeLocationIds = new Set(
      this.state.locations.filter((l) => l.status !== 'deleted').map((l) => l.id)
    );
    const pref = this.state.userLocationPreferences?.[userId];
    if (pref) {
      return {
        pinnedLocationIds: pref.pinnedLocationIds.filter((id) => activeLocationIds.has(id)),
        defaultLocationId:
          pref.defaultLocationId && activeLocationIds.has(pref.defaultLocationId)
            ? pref.defaultLocationId
            : null,
      };
    }

    const pinnedLocationIds: string[] = [];
    let defaultLocationId: string | null = null;
    for (const m of this.state.locationMembers) {
      if (m.userId !== userId || !activeLocationIds.has(m.locationId)) continue;
      if (m.isPinned) pinnedLocationIds.push(m.locationId);
      if (m.isDefaultLocation) defaultLocationId = m.locationId;
    }
    return { pinnedLocationIds, defaultLocationId };
  }

  // ==========================================================================
  // WALLETS & TRANSACTIONS
  // ==========================================================================
  public getOrCreateLocationWallet(locationId: string): CrmWallet | null {
    const loc = this.state.locations.find((l) => l.id === locationId);
    if (!loc) return null;
    let wallet = this.state.wallets.find((w) => w.locationId === locationId);
    if (!wallet) {
      const nowIso = new Date().toISOString();
      wallet = {
        id: generateId('wal'),
        agencyId: loc.agencyId,
        locationId: loc.id,
        balanceCents: 0,
        currency: loc.currency,
        autoRechargeEnabled: false,
        autoRechargeThresholdCents: 1000,
        autoRechargeAmountCents: 2500,
        aiSpendingLimitCents: DEFAULT_AI_SPENDING_LIMIT_CENTS,
        aiSpentMonthCents: 0,
        aiPlan: 'pay_per_use',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.state.wallets.push(wallet);
      this.schedulePersist();
    }
    return { ...wallet };
  }

  public updateWalletSettings(
    locationId: string,
    patch: Partial<{
      autoRechargeEnabled: boolean;
      autoRechargeThresholdCents: number;
      autoRechargeAmountCents: number;
      aiSpendingLimitCents: number;
      aiPlan: 'pay_per_use' | 'unlimited';
    }>
  ): CrmWallet | null {
    const wallet = this.state.wallets.find((w) => w.locationId === locationId);
    if (!wallet) return null;
    if (patch.autoRechargeEnabled !== undefined) {
      wallet.autoRechargeEnabled = Boolean(patch.autoRechargeEnabled);
    }
    if (
      patch.autoRechargeThresholdCents !== undefined &&
      Number.isFinite(patch.autoRechargeThresholdCents) &&
      patch.autoRechargeThresholdCents >= 0
    ) {
      wallet.autoRechargeThresholdCents = Math.floor(patch.autoRechargeThresholdCents);
    }
    if (
      patch.autoRechargeAmountCents !== undefined &&
      Number.isFinite(patch.autoRechargeAmountCents) &&
      patch.autoRechargeAmountCents >= 500
    ) {
      wallet.autoRechargeAmountCents = Math.floor(patch.autoRechargeAmountCents);
    }
    if (
      patch.aiSpendingLimitCents !== undefined &&
      Number.isFinite(patch.aiSpendingLimitCents) &&
      patch.aiSpendingLimitCents >= 0
    ) {
      wallet.aiSpendingLimitCents = Math.floor(patch.aiSpendingLimitCents);
    }
    if (patch.aiPlan === 'pay_per_use' || patch.aiPlan === 'unlimited') {
      wallet.aiPlan = patch.aiPlan;
    }
    wallet.updatedAt = new Date().toISOString();
    this.schedulePersist();
    return { ...wallet };
  }

  public recordWalletTransaction(input: {
    locationId: string;
    type: CrmWalletTransactionType;
    amountCents: number;
    markupCents?: number;
    description?: string;
    metadata?: Record<string, unknown>;
  }):
    | { ok: true; wallet: CrmWallet; transaction: CrmWalletTransaction }
    | { ok: false; code: 'WALLET_NOT_FOUND' | 'INSUFFICIENT_BALANCE' | 'AI_SPENDING_LIMIT_EXCEEDED' } {
    const ensured = this.getOrCreateLocationWallet(input.locationId);
    if (!ensured) return { ok: false, code: 'WALLET_NOT_FOUND' };
    const wallet = this.state.wallets.find((w) => w.id === ensured.id)!;

    const amount = Math.trunc(input.amountCents);
    const markup = Math.max(0, Math.trunc(input.markupCents ?? 0));

    if (amount < 0) {
      const debitAbs = Math.abs(amount);
      if (wallet.balanceCents < debitAbs) {
        return { ok: false, code: 'INSUFFICIENT_BALANCE' };
      }
      if (input.type === 'ai_usage' && wallet.aiPlan !== 'unlimited') {
        if (wallet.aiSpentMonthCents + debitAbs > wallet.aiSpendingLimitCents) {
          return { ok: false, code: 'AI_SPENDING_LIMIT_EXCEEDED' };
        }
        wallet.aiSpentMonthCents += debitAbs;
      }
    }

    wallet.balanceCents += amount;
    wallet.updatedAt = new Date().toISOString();

    const tx: CrmWalletTransaction = {
      id: generateId('wtx'),
      walletId: wallet.id,
      agencyId: wallet.agencyId,
      locationId: wallet.locationId,
      type: input.type,
      amountCents: amount,
      markupCents: markup,
      description: sanitizeInput(input.description || input.type, 240),
      metadata: input.metadata || {},
      createdAt: wallet.updatedAt,
    };

    this.state.walletTransactions.unshift(tx);
    if (this.state.walletTransactions.length > MAX_WALLET_TRANSACTIONS) {
      this.state.walletTransactions.length = MAX_WALLET_TRANSACTIONS;
    }

    this.schedulePersist();
    return { ok: true, wallet: { ...wallet }, transaction: { ...tx } };
  }

  /**
   * Enforces monthly `aiSpendingLimitCents` before executing an LLM/AI call.
   * - Unlimited plans (`aiPlan === 'unlimited'`) are always permitted.
   * - Pay-per-use plans fail closed with `AI_SPENDING_LIMIT_EXCEEDED` when `aiSpentMonthCents + costCents > aiSpendingLimitCents`.
   * - When allowed, records the AI spend (debiting wallet balance when available and always advancing `aiSpentMonthCents`).
   */
  public checkAndConsumeAiSpendingLimit(input: {
    locationId: string;
    costCents: number;
    description?: string;
    dryRun?: boolean;
  }):
    | { ok: true; spentMonthCents: number; spendingLimitCents: number; aiPlan: 'pay_per_use' | 'unlimited' }
    | { ok: false; code: 'AI_SPENDING_LIMIT_EXCEEDED'; spentMonthCents: number; spendingLimitCents: number } {
    const ensured = this.getOrCreateLocationWallet(input.locationId);
    if (!ensured) {
      return {
        ok: true,
        spentMonthCents: 0,
        spendingLimitCents: DEFAULT_AI_SPENDING_LIMIT_CENTS,
        aiPlan: 'pay_per_use',
      };
    }
    const wallet = this.state.wallets.find((w) => w.id === ensured.id)!;
    const cost = Math.max(1, Math.trunc(input.costCents));

    if (wallet.aiPlan !== 'unlimited' && wallet.aiSpentMonthCents + cost > wallet.aiSpendingLimitCents) {
      return {
        ok: false,
        code: 'AI_SPENDING_LIMIT_EXCEEDED',
        spentMonthCents: wallet.aiSpentMonthCents,
        spendingLimitCents: wallet.aiSpendingLimitCents,
      };
    }

    if (!input.dryRun) {
      if (wallet.balanceCents >= cost) {
        this.recordWalletTransaction({
          locationId: input.locationId,
          type: 'ai_usage',
          amountCents: -cost,
          description: input.description || 'AI Usage',
        });
      } else if (wallet.aiPlan !== 'unlimited') {
        wallet.aiSpentMonthCents += cost;
        wallet.updatedAt = new Date().toISOString();
        this.schedulePersist();
      }
    }

    return {
      ok: true,
      spentMonthCents: wallet.aiSpentMonthCents,
      spendingLimitCents: wallet.aiSpendingLimitCents,
      aiPlan: wallet.aiPlan,
    };
  }

  public listWalletTransactions(locationId: string, limit = 50): CrmWalletTransaction[] {
    const capped = Math.min(200, Math.max(1, limit));
    return this.state.walletTransactions
      .filter((t) => t.locationId === locationId)
      .slice(0, capped)
      .map((t) => ({ ...t }));
  }

  // ==========================================================================
  // ONBOARDING STATE
  // ==========================================================================
  public getOrCreateOnboardingState(locationId: string): CrmOnboardingState | null {
    if (!this.state.locations.some((l) => l.id === locationId)) return null;
    let found = this.state.onboardingStates.find((s) => s.locationId === locationId);
    if (!found) {
      found = {
        locationId,
        answers: {},
        provisionedAssets: {},
        quickWins: {
          contactDone: false,
          calendarDone: false,
          pipelineDone: false,
          walletStepsCompleted: [],
        },
        completedAt: null,
        updatedAt: new Date().toISOString(),
      };
      this.state.onboardingStates.push(found);
      this.schedulePersist();
    }
    return { ...found };
  }

  public updateOnboardingState(
    locationId: string,
    patch: {
      answers?: Record<string, unknown>;
      provisionedAssets?: Record<string, unknown>;
      quickWins?: Partial<CrmOnboardingQuickWins>;
      completedAt?: string | null;
    }
  ): CrmOnboardingState | null {
    const existing = this.getOrCreateOnboardingState(locationId);
    if (!existing) return null;
    const state = this.state.onboardingStates.find((s) => s.locationId === locationId)!;

    if (patch.answers !== undefined) state.answers = { ...state.answers, ...patch.answers };
    if (patch.provisionedAssets !== undefined) {
      state.provisionedAssets = { ...state.provisionedAssets, ...patch.provisionedAssets };
    }
    if (patch.quickWins !== undefined) {
      state.quickWins = { ...state.quickWins, ...patch.quickWins };
    }
    if (patch.completedAt !== undefined) state.completedAt = patch.completedAt;
    state.updatedAt = new Date().toISOString();

    this.schedulePersist();
    return { ...state };
  }

  // ==========================================================================
  // SNAPSHOTS & DEPLOYMENTS
  // ==========================================================================
  public listSnapshots(agencyId: string): CrmSnapshot[] {
    return this.state.snapshots
      .filter((s) => s.agencyId === agencyId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => ({ ...s }));
  }

  public getSnapshotById(snapshotId: string): CrmSnapshot | null {
    const found = this.state.snapshots.find((s) => s.id === snapshotId);
    return found ? { ...found } : null;
  }

  public createSnapshot(input: {
    agencyId: string;
    name: string;
    description?: string;
    category?: string;
    assetsManifest: Record<string, unknown>;
    turboStaticManifest?: Record<string, unknown> | null;
    createdByUserId: string;
    generateShareToken?: boolean;
  }): { snapshot: CrmSnapshot; rawShareToken?: string } {
    const nowIso = new Date().toISOString();
    const turboManifest = input.turboStaticManifest ?? null;
    const checksum = computeSnapshotChecksum(input.assetsManifest, turboManifest);

    let shareTokenHash: string | null = null;
    let rawShareToken: string | undefined;
    if (input.generateShareToken) {
      const generated = generatePrefixedToken('oi');
      shareTokenHash = generated.tokenHash;
      rawShareToken = generated.rawToken;
    }

    const snapshot: CrmSnapshot = {
      id: generateId('snp'),
      agencyId: input.agencyId,
      name: sanitizeInput(input.name, 180) || 'Snapshot',
      description: sanitizeInput(input.description || '', 1000),
      version: 1,
      category: sanitizeInput(input.category || 'general', 80),
      assetsManifest: input.assetsManifest,
      turboStaticManifest: turboManifest,
      checksumSha256: checksum,
      shareTokenHash,
      createdByUserId: input.createdByUserId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.snapshots.unshift(snapshot);
    this.schedulePersist();
    return { snapshot: { ...snapshot }, ...(rawShareToken ? { rawShareToken } : {}) };
  }

  public verifySnapshotChecksum(snapshot: CrmSnapshot): boolean {
    const expected = computeSnapshotChecksum(snapshot.assetsManifest, snapshot.turboStaticManifest);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(snapshot.checksumSha256, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  public recordSnapshotDeployment(input: {
    snapshotId: string;
    agencyId: string;
    targetLocationId: string;
    deployedByUserId: string;
    status: 'pending' | 'completed' | 'failed';
    summary?: Record<string, unknown>;
    errorMessage?: string | null;
  }): CrmSnapshotDeployment {
    const nowIso = new Date().toISOString();
    const deployment: CrmSnapshotDeployment = {
      id: generateId('sdp'),
      snapshotId: input.snapshotId,
      agencyId: input.agencyId,
      targetLocationId: input.targetLocationId,
      deployedByUserId: input.deployedByUserId,
      status: input.status,
      summary: input.summary || {},
      errorMessage: input.errorMessage ?? null,
      createdAt: nowIso,
      completedAt: input.status === 'pending' ? null : nowIso,
    };
    this.state.snapshotDeployments.unshift(deployment);
    this.schedulePersist();
    return { ...deployment };
  }

  public listSnapshotDeployments(locationId: string): CrmSnapshotDeployment[] {
    return this.state.snapshotDeployments
      .filter((d) => d.targetLocationId === locationId)
      .map((d) => ({ ...d }));
  }

  // ==========================================================================
  // TURBO-STATIC WEBHOOK IDEMPOTENCY REGISTRY
  // ==========================================================================
  public findTurboWebhookEvent(eventId: string): TurboStaticWebhookEventRecord | null {
    const found = this.state.turboWebhookEvents.find((e) => e.eventId === eventId);
    return found ? { ...found } : null;
  }

  public recordTurboWebhookEvent(input: {
    eventId: string;
    eventType: TurboStaticEventType;
    siteId: string;
    locationId: string;
    signature: string;
    status: TurboStaticWebhookEventRecord['status'];
    payload: Record<string, unknown>;
  }): { duplicate: boolean; record: TurboStaticWebhookEventRecord } {
    const existing = this.state.turboWebhookEvents.find((e) => e.eventId === input.eventId);
    if (existing) {
      return { duplicate: true, record: { ...existing } };
    }
    const nowIso = new Date().toISOString();
    const record: TurboStaticWebhookEventRecord = {
      eventId: input.eventId,
      eventType: input.eventType,
      siteId: input.siteId,
      locationId: input.locationId,
      signature: input.signature,
      status: input.status,
      payload: input.payload,
      receivedAt: nowIso,
      processedAt: input.status === 'processed' ? nowIso : null,
    };
    this.state.turboWebhookEvents.unshift(record);
    if (this.state.turboWebhookEvents.length > MAX_TURBO_EVENTS) {
      this.state.turboWebhookEvents.length = MAX_TURBO_EVENTS;
    }
    this.schedulePersist();
    return { duplicate: false, record: { ...record } };
  }

  public listTurboWebhookEvents(locationId?: string, limit = 50): TurboStaticWebhookEventRecord[] {
    const capped = Math.min(200, Math.max(1, limit));
    const filtered = locationId
      ? this.state.turboWebhookEvents.filter((e) => e.locationId === locationId)
      : this.state.turboWebhookEvents;
    return filtered.slice(0, capped).map((e) => ({ ...e }));
  }
}

export const crmStore = new CrmMultiTenantStore();
