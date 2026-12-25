export enum UserRole {
  ADMIN = 'admin',
  CLIENT = 'client',
}

export enum UserStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
}

export type Locale = 'pt-BR' | 'es' | 'en';

export type OAuthProviderId = 'google' | 'github';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  locale: Locale;
  department: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  oauthProviders: OAuthProviderId[];
  avatarUrl: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  category:
    | 'auth'
    | 'users'
    | 'profile'
    | 'security'
    | 'queue'
    | 'llm'
    | 'mail'
    | 'webhook'
    | 'storage'
    | 'settings'
    | 'organizations'
    | 'apikeys'
    | 'crm'
    | 'agency'
    | 'wallet'
    | 'turbo_static';
  resource: string;
  status: 'success' | 'warning' | 'error';
  ipAddress: string;
  latencyMs: number;
  agencyId?: string | null;
  locationId?: string | null;
  metadata: Record<string, string | number | boolean | null>;
}

export interface DailyMetricPoint {
  date: string;
  label: string;
  usersCount: number;
  loginsCount: number;
  actionsCount: number;
}

export interface DashboardSummary {
  totals: {
    totalUsers: number;
    activeUsers: number;
    loginsLast30d: number;
    actionsLast30d: number;
    usersDeltaPct: number;
    loginsDeltaPct: number;
    actionsDeltaPct: number;
  };
  series: DailyMetricPoint[];
}

export interface QueueJobRecord {
  id: string;
  queueName: 'email-dispatch' | 'audit-sync' | 'webhook-delivery' | 'llm-processing';
  name: string;
  status: 'waiting' | 'active' | 'completed' | 'failed';
  attempts: number;
  maxAttempts: number;
  payload: Record<string, unknown>;
  result?: string;
  createdAt: string;
  processedAt?: string;
}

export type LLMProviderId = 'hubagy' | 'openrouter' | 'gemini' | 'llama';

export type AiProviderProtocol = 'anthropic' | 'openai';

export type AiKeySource = 'admin' | 'env' | 'none';

export interface SafeHubagyProviderConfig {
  enabled: boolean;
  baseUrl: string;
  protocol: AiProviderProtocol;
  model: string;
  temperature: number;
  maxTokens: number;
  hasApiKey: boolean;
  apiKeyLast4: string | null;
  hasEnvFallback: boolean;
  effectiveKeySource: AiKeySource;
}

export interface SafeOpenRouterProviderConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  siteTitle: string;
  temperature: number;
  maxTokens: number;
  hasApiKey: boolean;
  apiKeyLast4: string | null;
  hasEnvFallback: boolean;
  effectiveKeySource: AiKeySource;
}

export interface SafeGeminiProviderConfig {
  enabled: boolean;
  model: string;
  hasApiKey: boolean;
  apiKeyLast4: string | null;
  hasEnvFallback: boolean;
  effectiveKeySource: AiKeySource;
}

export interface SafeLlamaProviderConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  apiKeyLast4: string | null;
  hasEnvFallback: boolean;
  effectiveKeySource: AiKeySource;
}

export interface SafePlatformAiSettings {
  activeProvider: LLMProviderId;
  fallbackProvider: LLMProviderId | 'none';
  allowUserProviderOverride: boolean;
  hubagy: SafeHubagyProviderConfig;
  openrouter: SafeOpenRouterProviderConfig;
  gemini: SafeGeminiProviderConfig;
  llama: SafeLlamaProviderConfig;
  updatedAt: string;
  updatedBy: string;
}

export interface PublicAiProviderSummary {
  id: LLMProviderId;
  label: string;
  enabled: boolean;
  configured: boolean;
  model: string;
  protocol?: AiProviderProtocol;
}

export interface PublicAiEngineSummary {
  activeProvider: LLMProviderId;
  fallbackProvider: LLMProviderId | 'none';
  allowUserProviderOverride: boolean;
  providers: PublicAiProviderSummary[];
}

export interface AiConnectionTestResult {
  ok: boolean;
  provider: LLMProviderId;
  model: string;
  latencyMs: number;
  models: string[];
  message: string;
}

export type StorageDriverId = 'local' | 's3';

export interface StoredFileRecord {
  id: string;
  ownerId: string;
  ownerEmail: string;
  scope: 'avatar' | 'attachment';
  originalName: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  driver: StorageDriverId;
  publicUrl: string;
  createdAt: string;
}

export interface FeatureFlagsConfig {
  registrationEnabled: boolean;
  socialLoginEnabled: boolean;
  magicLinkEnabled: boolean;
  requireAdminMfa: boolean;
  maintenanceMode: boolean;
}

export interface DynamicSiteSettings {
  flags: FeatureFlagsConfig;
  announcementBanner: string;
  publicHeadlinePt: string;
  publicHeadlineEs: string;
  publicHeadlineEn: string;
  supportEmail: string;
  updatedAt: string;
  updatedBy: string;
}

export interface PublicAuthConfig {
  flags: FeatureFlagsConfig;
  oauth: {
    google: { configured: boolean; devSandboxAvailable: boolean };
    github: { configured: boolean; devSandboxAvailable: boolean };
  };
}

// ============================================================================
// WAVE 2: DEVICE SESSIONS, MULTI-TENANT ORGANIZATIONS & SCOPED API KEYS
// ============================================================================
export interface DeviceSessionView {
  id: string;
  userId: string;
  deviceLabel: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export type OrganizationRole = 'owner' | 'admin' | 'member' | 'seller';
export type OrganizationPlan = 'free' | 'pro' | 'enterprise';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: OrganizationPlan;
  ownerId: string;
  membersCount: number;
  myRole?: OrganizationRole;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMember {
  organizationId: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: OrganizationRole;
  joinedAt: string;
}

export interface OrganizationInvite {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  role: OrganizationRole;
  invitedByEmail: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export type ApiKeyScope =
  | 'metrics:read'
  | 'users:read'
  | 'storage:write'
  | 'llm:execute'
  | 'webhooks:trigger';

export interface ApiKeyView {
  id: string;
  name: string;
  keyPrefix: string;
  ownerId: string;
  ownerEmail: string;
  organizationId: string | null;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface InfrastructureStatus {
  database: {
    engine: 'PostgreSQL';
    mode: 'native-pg-pool' | 'embedded-transactional-store';
    host: string;
    databaseName: string;
    poolMax: number;
    connected: boolean;
  };
  cacheAndQueue: {
    redisEnabled: boolean;
    bullmqEnabled: boolean;
    mode: 'redis-bullmq' | 'in-memory-fallback';
    redisHost: string;
    activeQueues: string[];
    cachedKeysCount: number;
    jobsSummary: {
      waiting: number;
      active: number;
      completed: number;
      failed: number;
    };
  };
  storage: {
    driver: StorageDriverId;
    bucket: string;
    endpoint: string;
    storedFilesCount: number;
    totalBytes: number;
  };
  llm: {
    geminiConfigured: boolean;
    geminiModel: string;
    openRouterConfigured: boolean;
    openRouterModel: string;
    llamaConfigured: boolean;
    llamaModel: string;
  };
  mail: {
    provider: 'resend' | 'smtp';
    fromAddress: string;
    resendConfigured: boolean;
    smtpConfigured: boolean;
    smtpHost: string;
    sentCount: number;
  };
  security: {
    jwtAlgorithm: 'HS256';
    jwtExpiresInSeconds: number;
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
    authRateLimitMax: number;
    webhookHmacEnabled: boolean;
    maxUploadSizeBytes: number;
    totpMfaEnabledUsers: number;
    oauthGoogleConfigured: boolean;
    oauthGithubConfigured: boolean;
  };
}

/**
 * Safe public snapshot exposed by `GET /api/public/status` for decoupled public frontends (`apps/web`).
 * Never contains secrets, internal hostnames, or user PII.
 */
export interface PublicPlatformStatus {
  name: string;
  version: string;
  status: 'operational' | 'maintenance';
  locales: Locale[];
  capabilities: string[];
  announcementBanner: string;
  headlines: Record<Locale, string>;
  supportEmail: string;
  updatedAt: string;
}

// ============================================================================
// CRM ALTO NIVEL — MULTI-TENANT FOUNDATION (SPRINT 01)
// ============================================================================

export type CrmAgencyRole = 'agency_owner' | 'agency_admin' | 'agency_user';
export type CrmLocationRole = 'ACCOUNT_ADMIN' | 'ACCOUNT_USER';
export type AgencyPlanTier = 'starter_97' | 'unlimited_297' | 'saas_pro_497';
export type CrmLocationStatus = 'active' | 'paused' | 'deleted';

export type CrmModuleKey =
  | 'launchpad'
  | 'dashboard'
  | 'conversations'
  | 'calendars'
  | 'contacts'
  | 'opportunities'
  | 'payments'
  | 'ai_studio'
  | 'ai_agents'
  | 'marketing'
  | 'automation'
  | 'sites'
  | 'memberships'
  | 'media_storage'
  | 'reputation'
  | 'reporting'
  | 'app_marketplace'
  | 'settings';

export type CrmPermissionAction = 'read' | 'write' | 'delete';

export interface CrmModulePermission {
  read: boolean;
  write: boolean;
  delete: boolean;
}

export type CrmModulePermissionsMap = Record<CrmModuleKey, CrmModulePermission>;

export type CrmAgencyModuleKey =
  | 'holiday_promos'
  | 'ai_suite'
  | 'ask_ai_agency'
  | 'launchpad'
  | 'agency_dashboard'
  | 'prospecting'
  | 'sub_accounts'
  | 'account_snapshots'
  | 'reselling'
  | 'add_ons'
  | 'affiliate_portal'
  | 'template_library'
  | 'partners'
  | 'university'
  | 'saas_education'
  | 'brand_store'
  | 'ideas'
  | 'mobile_app'
  | 'desktop_app'
  | 'app_marketplace';

export interface CrmAgency {
  id: string;
  name: string;
  slug: string;
  ownerUserId: string;
  logoUrl: string | null;
  whiteLabelDomain: string | null;
  apiDomain: string | null;
  customCss: string;
  customJs: string;
  planTier: AgencyPlanTier;
  resellingConfig: Record<string, unknown>;
  complianceFlags: Record<string, boolean>;
  desktopAppConfig: Record<string, unknown>;
  mobileAppConfig: Record<string, unknown>;
  hasStripeConnect: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmAgencyMember {
  id: string;
  agencyId: string;
  userId: string;
  role: CrmAgencyRole;
  createdAt: string;
  updatedAt: string;
}

export interface CrmLocationAddress {
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface CrmLocationGeneralFlags {
  allowDuplicateContact: boolean;
  allowDuplicateOpportunity: boolean;
  mergeFacebookContactsByName: boolean;
  disableContactTimezone: boolean;
  hardBounceInvalidEmail: boolean;
  validatePhoneOnSave: boolean;
}

export interface CrmLocation {
  id: string;
  agencyId: string;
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
  generalFlags: CrmLocationGeneralFlags;
  callVoicemail: Record<string, unknown>;
  missedCallTextback: Record<string, unknown>;
  turboStaticSiteId: string | null;
  status: CrmLocationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CrmLocationMember {
  id: string;
  locationId: string;
  userId: string;
  role: CrmLocationRole;
  permissions: CrmModulePermissionsMap;
  onlyAssignedData: boolean;
  extension: string | null;
  workingHours: Record<string, unknown>;
  emailSignature: string;
  isDefaultLocation: boolean;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CrmWalletTransactionType =
  | 'welcome_credit'
  | 'quick_win_bonus'
  | 'onboarding_call_bonus'
  | 'trial_skip_bonus'
  | 'topup'
  | 'sms_usage'
  | 'voice_usage'
  | 'email_usage'
  | 'ai_usage'
  | 'workflow_pro'
  | 'refund';

export type CrmAiPlan = 'pay_per_use' | 'unlimited';

export interface CrmWallet {
  id: string;
  agencyId: string;
  locationId: string | null;
  balanceCents: number;
  currency: string;
  autoRechargeEnabled: boolean;
  autoRechargeThresholdCents: number;
  autoRechargeAmountCents: number;
  aiSpendingLimitCents: number;
  aiSpentMonthCents: number;
  aiPlan: CrmAiPlan;
  createdAt: string;
  updatedAt: string;
}

export interface CrmWalletTransaction {
  id: string;
  walletId: string;
  agencyId: string;
  locationId: string | null;
  type: CrmWalletTransactionType;
  amountCents: number;
  markupCents: number;
  description: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CrmOnboardingQuickWins {
  contactDone: boolean;
  calendarDone: boolean;
  pipelineDone: boolean;
  walletStepsCompleted: string[];
}

export interface CrmOnboardingState {
  locationId: string;
  answers: Record<string, unknown>;
  provisionedAssets: Record<string, unknown>;
  quickWins: CrmOnboardingQuickWins;
  completedAt: string | null;
  updatedAt: string;
}

export interface CrmSnapshot {
  id: string;
  agencyId: string;
  name: string;
  description: string;
  version: number;
  category: string;
  assetsManifest: Record<string, unknown>;
  turboStaticManifest: Record<string, unknown> | null;
  checksumSha256: string;
  shareTokenHash: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmSnapshotDeployment {
  id: string;
  snapshotId: string;
  agencyId: string;
  targetLocationId: string;
  deployedByUserId: string;
  status: 'pending' | 'completed' | 'failed';
  summary: Record<string, unknown>;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

export type TurboStaticEventType =
  | 'form.submitted'
  | 'survey.submitted'
  | 'quiz.submitted'
  | 'webinar.registered'
  | 'chat.thread_message'
  | 'page.analytics_event'
  | 'qr.scanned'
  | 'checkout.step1_captured'
  | 'checkout.order_requested'
  | 'upsell.accepted'
  | 'site.published'
  | 'domain.verified';

export interface TurboStaticWebhookEnvelope {
  event_id: string;
  event_type: TurboStaticEventType;
  site_id: string;
  location_id: string;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface TurboStaticWebhookEventRecord {
  eventId: string;
  eventType: TurboStaticEventType;
  siteId: string;
  locationId: string;
  signature: string;
  status: 'received' | 'queued' | 'processed' | 'failed';
  payload: Record<string, unknown>;
  receivedAt: string;
  processedAt: string | null;
}
