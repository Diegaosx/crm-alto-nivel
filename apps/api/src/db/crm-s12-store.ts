import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CrmAgencyAnnouncement,
  CrmAgencyAskAiMessage,
  CrmAgencyAskAiThread,
  CrmAgencyLaunchpadState,
  CrmAgencySnapshotItem,
  CrmAgencySettingsState,
  CrmBusinessProfileSettings,
  CrmCustomFieldDef,
  CrmCustomMenuLink,
  CrmCustomObjectDef,
  CrmCustomValueDef,
  CrmDesktopAppConfig,
  CrmExternalTrackingConfig,
  CrmIdeaItem,
  CrmIntegrationItem,
  CrmLabFlag,
  CrmMobileAppConfig,
  CrmPrivateTokenView,
  CrmResellProduct,
  CrmScoringProfile,
  CrmTagDef,
  CrmTemplateLibraryItem,
  SNAPSHOT_ASSET_GROUPS,
  SnapshotAssetGroupKey,
  SnapshotTabKey,
  TEMPLATE_LIBRARY_CATEGORIES,
  TemplateLibraryTabKey,
} from '@kore-base/shared';
import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import {
  encryptSecretAtRest,
  sanitizeCsvCell as unifiedSanitizeCsvCell,
} from '../security/crypto-shield';
import { isSafeLogoUrl } from '../security/ssrf-guard';

const DATA_DIR = env.DATA_DIR;
const STORE_FILE = path.join(DATA_DIR, 'crm-s12-store.json');

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

export function sanitizeCsvCell(value: unknown): string {
  return unifiedSanitizeCsvCell(value);
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface StoredTokenRecord extends CrmPrivateTokenView {
  tokenHash: string;
}

interface StoredIntegrationState {
  connected: boolean;
  encryptedSecret: string | null;
  maskedHint: string | null;
}

interface S12PersistedState {
  businessProfiles: Record<string, CrmBusinessProfileSettings>;
  opportunitySettings: Record<
    string,
    {
      allowDifferentOwners: boolean;
      oppOwnerFollowsContact: boolean;
      contactOwnerFollowsOpp: boolean;
      lostReasons: string[];
    }
  >;
  emailServices: Record<string, { provider: string; dedicatedDomain: string; spfValid: boolean; dkimValid: boolean; dmarcValid: boolean }>;
  phoneSystems: Record<string, { activeNumber: string; a2pStatus: string; recordingEnabled: boolean; callTimeoutSec: number }>;
  whatsappSettings: Record<string, { subscribed: boolean; phoneNumber: string; qualityTier: string; templatesCount: number }>;
  customObjects: CrmCustomObjectDef[];
  customFields: CrmCustomFieldDef[];
  customValues: CrmCustomValueDef[];
  scoringProfiles: CrmScoringProfile[];
  tags: CrmTagDef[];
  tagCategories: Record<string, string[]>;
  labsByLocation: Record<string, CrmLabFlag[]>;
  externalTracking: Record<string, CrmExternalTrackingConfig>;
  privateTokens: Record<string, StoredTokenRecord[]>;
  integrations: Record<string, Record<string, StoredIntegrationState>>;

  // Agency View & Settings
  agencySettings: Record<string, CrmAgencySettingsState>;
  agencySnapshots: CrmAgencySnapshotItem[];
  agencyResellProducts: Record<string, CrmResellProduct[]>;
  agencyTemplates: CrmTemplateLibraryItem[];
  agencyIdeas: Record<string, CrmIdeaItem[]>;
  agencyDesktopApps: Record<string, CrmDesktopAppConfig>;
  agencyMobileApps: Record<string, CrmMobileAppConfig>;
  agencyAiDefaultLimitCents: Record<string, number>;
  agencyPrivateTokens: Record<string, StoredTokenRecord[]>;
  agencyEncryptedSecrets: Record<string, Record<string, string>>;
  agencyLaunchpad: Record<string, CrmAgencyLaunchpadState>;
  agencyAskAiThreads: CrmAgencyAskAiThread[];
}

const INTEGRATION_CATALOG = [
  { id: 'turbo_static', name: 'Turbo-Static Visual Builder', category: 'Sites & Funnels' },
  { id: 'google_calendar', name: 'Google Calendar', category: 'Calendars' },
  { id: 'google_suite', name: 'Google (Drive, Sheets, Ads)', category: 'Productivity' },
  { id: 'meta_suite', name: 'Facebook & Instagram', category: 'Social & Ads' },
  { id: 'stripe', name: 'Stripe Payments', category: 'Payments' },
  { id: 'slack', name: 'Slack', category: 'Communication' },
  { id: 'quickbooks', name: 'QuickBooks', category: 'Accounting' },
  { id: 'shopify', name: 'Shopify', category: 'Ecommerce' },
];

function emptyState(): S12PersistedState {
  return {
    businessProfiles: {},
    opportunitySettings: {},
    emailServices: {},
    phoneSystems: {},
    whatsappSettings: {},
    customObjects: [],
    customFields: [],
    customValues: [],
    scoringProfiles: [],
    tags: [],
    tagCategories: {},
    labsByLocation: {},
    externalTracking: {},
    privateTokens: {},
    integrations: {},
    agencySettings: {},
    agencySnapshots: [],
    agencyResellProducts: {},
    agencyTemplates: [],
    agencyIdeas: {},
    agencyDesktopApps: {},
    agencyMobileApps: {},
    agencyAiDefaultLimitCents: {},
    agencyPrivateTokens: {},
    agencyEncryptedSecrets: {},
    agencyLaunchpad: {},
    agencyAskAiThreads: [],
  };
}

class CrmS12Store {
  private state: S12PersistedState;
  private skipDisk = false;

  constructor() {
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): S12PersistedState {
    try {
      if (fs.existsSync(STORE_FILE)) {
        return { ...emptyState(), ...(JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Partial<S12PersistedState>) };
      }
    } catch {
      // Fallback to empty state
    }
    return emptyState();
  }

  public async initializeFromPostgres() {
    return pgModulePersistence.initializeStore<S12PersistedState>({
      storeKey: 'crm_s12',
      legacyFilePath: STORE_FILE,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({ ...emptyState(), ...parsed }),
    });
  }

  public async flushToPostgres(): Promise<boolean> {
    if (this.skipDisk) return false;
    return pgModulePersistence.flushNow('crm_s12', this.state);
  }

  public flushSync(): void {
    if (this.skipDisk) return;
    if (!pgDriver.isActive()) {
      try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        const tmp = `${STORE_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
        fs.renameSync(tmp, STORE_FILE);
      } catch {
        // Non-fatal in test mode
      }
    }
    pgModulePersistence.scheduleSave('crm_s12', this.state);
  }

  public resetForTest(skipDisk = true): void {
    this.skipDisk = skipDisk;
    this.state = emptyState();
  }

  private ensureLocationSeeded(locationId: string): void {
    if (this.state.businessProfiles[locationId]) return;
    const now = new Date().toISOString();

    this.state.businessProfiles[locationId] = {
      locationId,
      friendlyName: 'Alto Nivel Demo Location',
      legalName: 'Alto Nivel Digital LLC',
      email: 'contact@altonivel.local',
      phone: '+1-555-0100',
      website: 'https://altonivel.local',
      brandedDomain: `app-${locationId.slice(-6)}.altonivel.local`,
      niche: 'Marketing Agency',
      currency: 'USD',
      timezone: 'America/Sao_Paulo',
      platformLocale: 'pt-BR',
      outboundLocale: 'pt-BR',
      streetAddress: '100 Main Street',
      city: 'Austin',
      state: 'TX',
      postalCode: '78701',
      country: 'US',
      representativeName: 'Diego Owner',
      representativeEmail: 'owner@altonivel.local',
      representativeRole: 'Managing Partner',
      allowDuplicateContact: false,
      allowDuplicateOpportunity: true,
      mergeFacebookByName: true,
      disableContactTimezone: false,
      markHardBounceInvalid: true,
      validatePhoneFirstSms: true,
      makeSmsCompliant: true,
      makeEmailCompliant: true,
      incomingCallTimeoutSec: 30,
      missedCallTextBackEnabled: true,
      missedCallTextBackMessage: 'Hi! Sorry we missed your call. How can we help?',
      updatedAt: now,
    };

    this.state.opportunitySettings[locationId] = {
      allowDifferentOwners: true,
      oppOwnerFollowsContact: true,
      contactOwnerFollowsOpp: false,
      lostReasons: ['Price too high', 'Chose competitor', 'Timing not right', 'No response'],
    };

    this.state.emailServices[locationId] = {
      provider: 'LeadConnector Email',
      dedicatedDomain: `mg.${locationId.slice(-6)}.altonivel.local`,
      spfValid: true,
      dkimValid: true,
      dmarcValid: false,
    };

    this.state.phoneSystems[locationId] = {
      activeNumber: '+1-555-0199',
      a2pStatus: 'Verified',
      recordingEnabled: true,
      callTimeoutSec: 30,
    };

    this.state.whatsappSettings[locationId] = {
      subscribed: false,
      phoneNumber: '+55 11 99999-0000',
      qualityTier: 'Tier 1K (Green)',
      templatesCount: 3,
    };

    // Standard + 1 sample Custom Object
    this.state.customObjects.push(
      { id: makeId('obj'), locationId, singularLabel: 'Contact', pluralLabel: 'Contacts', key: 'contact', standard: true, fieldsCount: 16, associations: ['company', 'opportunity'], createdAt: now },
      { id: makeId('obj'), locationId, singularLabel: 'Opportunity', pluralLabel: 'Opportunities', key: 'opportunity', standard: true, fieldsCount: 10, associations: ['contact'], createdAt: now },
      { id: makeId('obj'), locationId, singularLabel: 'Company', pluralLabel: 'Companies', key: 'company', standard: true, fieldsCount: 12, associations: ['contact'], createdAt: now },
      { id: makeId('obj'), locationId, singularLabel: 'Property', pluralLabel: 'Properties', key: 'property', standard: false, fieldsCount: 6, associations: ['contact', 'opportunity'], createdAt: now }
    );

    // Exactly 38 Custom Fields (16 Contact + 10 Opportunity + 12 Company) matching spec verbatim
    const addFields = (scope: 'contact' | 'opportunity' | 'company', count: number, folder: string) => {
      for (let i = 1; i <= count; i++) {
        this.state.customFields.push({
          id: makeId('cf'),
          locationId,
          scope,
          folder,
          name: `${scope.charAt(0).toUpperCase() + scope.slice(1)} Field ${i}`,
          fieldKey: `${scope}.field_${i}`,
          fieldType: i % 3 === 0 ? 'Dropdown (Single)' : i % 2 === 0 ? 'Number' : 'Single Line',
          createdAt: now,
        });
      }
    };
    addFields('contact', 16, 'Contact Info');
    addFields('opportunity', 10, 'Deal Details');
    addFields('company', 12, 'Company Info');

    this.state.customValues.push(
      { id: makeId('cv'), locationId, folder: 'Marketing', name: 'New Booking Thank You Page URL', key: 'custom_values.booking_thank_you_url', value: 'https://altonivel.local/thank-you', syncedToTurboStatic: true, updatedAt: now },
      { id: makeId('cv'), locationId, folder: 'Marketing', name: 'Website Booking Page URL', key: 'custom_values.website_booking_url', value: 'https://altonivel.local/book', syncedToTurboStatic: true, updatedAt: now },
      { id: makeId('cv'), locationId, folder: 'Offers', name: 'Promotion Name', key: 'custom_values.promotion_name', value: 'Launch VIP 20%', syncedToTurboStatic: false, updatedAt: now }
    );

    this.state.scoringProfiles.push({
      id: makeId('scr'),
      locationId,
      name: 'Engagement Score',
      published: true,
      rules: [
        { id: makeId('sr'), action: 'Email Opened', calculation: 'add', points: 1 },
        { id: makeId('sr'), action: 'Appointment Status Confirmed', calculation: 'add', points: 5 },
        { id: makeId('sr'), action: 'Contact Reply + Has Tag warm lead', calculation: 'add', points: 3 },
      ],
      updatedAt: now,
    });

    this.state.tagCategories[locationId] = ['Lifecycle', 'Sales', 'Priority'];
    this.state.tags.push(
      { id: makeId('tag'), locationId, name: 'follow-up', description: 'Needs follow-up contact', category: 'Sales', createdAt: now, updatedAt: now },
      { id: makeId('tag'), locationId, name: 'warm lead', description: 'Engaged prospect', category: 'Lifecycle', createdAt: now, updatedAt: now },
      { id: makeId('tag'), locationId, name: 'high priority', description: 'Urgent executive deal', category: 'Priority', createdAt: now, updatedAt: now }
    );

    this.state.labsByLocation[locationId] = [
      { key: 'ai_canvas_v2', title: 'Workflow AI Canvas v2', description: 'Next-gen visual workflow suggestions with auto-routing.', daysUntilLive: 14, enabled: true },
      { key: 'unified_search_plus', title: 'Semantic Global Search', description: 'AI-powered search across contacts, notes and transcripts.', daysUntilLive: 28, enabled: false },
    ];

    const trackingId = `tk_${locationId.slice(-8)}`;
    this.state.externalTracking[locationId] = {
      locationId,
      trackingId,
      mode: 'html',
      enabled: true,
      snippet: `<script src="https://app.altonivel.local/js/external-tracking.js" data-tracking-id="${trackingId}" async></script>`,
      eventsCaptured: 142,
      formSubmissions: 19,
    };

    this.state.integrations[locationId] = {
      turbo_static: { connected: true, encryptedSecret: null, maskedHint: 'SSO Bridge Active' },
    };

    this.flushSync();
  }

  private ensureAgencySeeded(agencyId: string): void {
    if (this.state.agencySettings[agencyId]) return;
    const now = new Date().toISOString();

    this.state.agencySettings[agencyId] = {
      agencyId,
      companyName: 'Alto Nivel SaaS Agency',
      companyEmail: 'admin@altonivel.local',
      companyPhone: '+1-555-0140',
      companyWebsite: 'https://altonivel.local',
      whiteLabelDomain: 'app.altonivel.local',
      apiDomain: 'api.altonivel.local',
      termsUrl: 'https://altonivel.local/terms',
      privacyUrl: 'https://altonivel.local/privacy',
      customCss: '/* Custom white-label CSS */',
      customJs: '',
      stripeConnected: false,
      stripeAccountMasked: null,
      complianceHipaa: false,
      complianceLgpd: true,
      complianceGdpr: true,
      dpoEmail: 'dpo@altonivel.local',
      phoneProvider: 'LeadConnector / Twilio',
      phoneConfigured: true,
      emailProvider: 'Mailgun / SES',
      emailConfigured: true,
      requireAdmin2fa: true,
      maxSessionHours: 12,
      ipAllowlist: '',
      reviewsInConversations: true,
      workflowAlertEmail: 'alerts@altonivel.local',
      maxConcurrentWorkflows: 25,
      systemEmailTemplates: [
        { key: 'welcome_user', label: 'Welcome New User', subject: 'Welcome to {{agency.name}}', enabled: true },
        { key: 'forgot_password', label: 'Forgot Password', subject: 'Reset your password', enabled: true },
        { key: 'two_factor_code', label: '2FA Verification Code', subject: 'Your verification code', enabled: true },
        { key: 'payment_failed', label: 'Invoice / Payment Failed', subject: 'Action required: payment failed', enabled: true },
        { key: 'new_sub_account', label: 'New Sub-Account Created', subject: 'Your account is ready', enabled: true },
        { key: 'snapshot_loaded', label: 'Snapshot Loaded', subject: 'Snapshot deployment complete', enabled: true },
      ],
      announcements: [
        { id: makeId('ann'), title: 'Welcome to v2 Agency Suite', body: 'All 18 sub-account modules and Turbo-Static builder are live.', placement: 'changelog', createdAt: now },
      ],
      customMenuLinks: [
        { id: makeId('cml'), title: 'Status Page', url: 'https://status.altonivel.local', openMode: 'new_tab', visibility: 'all', enabled: true },
      ],
      labs: [
        { key: 'agency_ai_copilot', title: 'Agency AI Copilot', description: 'Cross-account @mentions in Ask AI Agency.', daysUntilLive: 7, enabled: true },
        { key: 'saas_auto_dunning', title: 'Smart SaaS Dunning', description: 'Automated SMS & email retries for failed rebills.', daysUntilLive: 21, enabled: false },
      ],
      updatedAt: now,
    };

    this.state.agencySnapshots.push(
      {
        id: makeId('snp'),
        agencyId,
        name: 'SaaS Growth Master Snapshot',
        kind: 'my_snapshots',
        assetGroups: [...SNAPSHOT_ASSET_GROUPS],
        includesTurboStatic: true,
        shareToken: null,
        version: 2,
        updatedAt: now,
      },
      {
        id: makeId('snp'),
        agencyId,
        name: 'Local Clinic Funnel Pack',
        kind: 'templates',
        assetGroups: ['calendars', 'pipelines', 'workflows', 'funnels_websites', 'review_settings'],
        includesTurboStatic: true,
        shareToken: null,
        version: 1,
        updatedAt: now,
      }
    );

    this.state.agencyResellProducts[agencyId] = [
      { key: 'ad_manager', name: 'Ad Manager', costCents: 4900, customerPriceCents: 9900, subAccountEnabled: true },
      { key: 'ai_employee', name: 'AI Employee Unlimited', costCents: 9700, customerPriceCents: 19700, subAccountEnabled: true },
      { key: 'branded_mobile_app', name: 'Branded Client Portal Mobile App', costCents: 9900, customerPriceCents: 19900, subAccountEnabled: false },
      { key: 'listings', name: 'Listings', costCents: 3000, customerPriceCents: 5900, subAccountEnabled: true },
      { key: 'prospecting', name: 'Prospecting', costCents: 2500, customerPriceCents: 4900, subAccountEnabled: true },
      { key: 'seo', name: 'SEO', costCents: 4000, customerPriceCents: 8900, subAccountEnabled: false },
      { key: 'whatsapp', name: 'WhatsApp', costCents: 1000, customerPriceCents: 2999, subAccountEnabled: true },
      { key: 'wordpress', name: 'WordPress Hosting', costCents: 1500, customerPriceCents: 3500, subAccountEnabled: false },
      { key: 'workflow_pro', name: 'Workflow Pro', costCents: 2000, customerPriceCents: 4900, subAccountEnabled: true },
    ];

    this.state.agencyTemplates.push(
      { id: makeId('tpl'), agencyId, title: 'High-Converting Agency Funnel', category: TEMPLATE_LIBRARY_CATEGORIES[2], type: 'Funnel', scope: 'all', status: 'published', clonesCount: 184, turboStaticSynced: true, updatedAt: now },
      { id: makeId('tpl'), agencyId, title: 'Dental Clinic Booking Site', category: TEMPLATE_LIBRARY_CATEGORIES[8], type: 'Website', scope: 'all', status: 'published', clonesCount: 112, turboStaticSynced: true, updatedAt: now },
      { id: makeId('tpl'), agencyId, title: 'SaaS Trial Onboarding Email', category: TEMPLATE_LIBRARY_CATEGORIES[11], type: 'Email', scope: 'mine', status: 'published', clonesCount: 64, turboStaticSynced: false, updatedAt: now }
    );

    this.state.agencyIdeas[agencyId] = [
      { id: makeId('ida'), board: 'AI Employee', title: 'Multi-language voice transfer rules', status: 'in_progress', votes: 84, voted: false },
      { id: makeId('ida'), board: 'Automations', title: 'Visual diff viewer for workflow versions', status: 'planned', votes: 52, voted: false },
      { id: makeId('ida'), board: 'Client Portal', title: 'Custom SSO domains per course bundle', status: 'complete', votes: 129, voted: true },
    ];

    this.state.agencyDesktopApps[agencyId] = {
      agencyId,
      preset: 'ghl_blue',
      bgColor: '#0f172a',
      textColor: '#ffffff',
      buttonColor: '#2563eb',
      buttonTextColor: '#ffffff',
      appName: 'Alto Nivel Desktop',
      title: 'All the sales & marketing tools you need, under one roof',
      subtitle: 'Manage CRM, funnels, automations and AI agents in one workspace.',
      buildStatus: 'ready',
      updatedAt: now,
    };

    this.state.agencyMobileApps[agencyId] = {
      agencyId,
      appName: 'Alto Nivel Mobile',
      primaryColor: '#2563eb',
      secondaryColor: '#0f172a',
      enabledModules: ['dashboard', 'conversations', 'contacts', 'opportunities', 'calendars'],
      customTabUrl: 'https://altonivel.local/portal',
      pwaManifestReady: true,
      updatedAt: now,
    };

    this.state.agencyAiDefaultLimitCents[agencyId] = 15000;
    this.flushSync();
  }

  // ---- Sub-Account Settings Methods ----
  public getBusinessProfile(locationId: string): CrmBusinessProfileSettings {
    this.ensureLocationSeeded(locationId);
    return this.state.businessProfiles[locationId];
  }

  public updateBusinessProfile(locationId: string, patch: Partial<CrmBusinessProfileSettings>): CrmBusinessProfileSettings {
    this.ensureLocationSeeded(locationId);
    const next = { ...this.state.businessProfiles[locationId], ...patch, locationId, updatedAt: new Date().toISOString() };
    this.state.businessProfiles[locationId] = next;
    this.flushSync();
    return next;
  }

  public getServicesState(locationId: string) {
    this.ensureLocationSeeded(locationId);
    return {
      opportunitySettings: this.state.opportunitySettings[locationId],
      emailServices: this.state.emailServices[locationId],
      phoneSystem: this.state.phoneSystems[locationId],
      whatsapp: this.state.whatsappSettings[locationId],
    };
  }

  public updateWhatsapp(locationId: string, patch: Partial<{ subscribed: boolean; phoneNumber: string }>) {
    this.ensureLocationSeeded(locationId);
    this.state.whatsappSettings[locationId] = { ...this.state.whatsappSettings[locationId], ...patch };
    this.flushSync();
    return this.state.whatsappSettings[locationId];
  }

  public listCustomObjects(locationId: string): CrmCustomObjectDef[] {
    this.ensureLocationSeeded(locationId);
    return this.state.customObjects.filter((o) => o.locationId === locationId);
  }

  public createCustomObject(locationId: string, input: { singularLabel: string; pluralLabel: string }): CrmCustomObjectDef {
    this.ensureLocationSeeded(locationId);
    const key = input.singularLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'object';
    const obj: CrmCustomObjectDef = {
      id: makeId('obj'),
      locationId,
      singularLabel: input.singularLabel.trim(),
      pluralLabel: input.pluralLabel.trim(),
      key,
      standard: false,
      fieldsCount: 0,
      associations: ['contact'],
      createdAt: new Date().toISOString(),
    };
    this.state.customObjects.push(obj);
    this.flushSync();
    return obj;
  }

  public updateCustomObject(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmCustomObjectDef, 'singularLabel' | 'pluralLabel'>>
  ): CrmCustomObjectDef | null {
    const obj = this.state.customObjects.find((o) => o.locationId === locationId && o.id === id);
    if (!obj) return null;
    if (typeof patch.singularLabel === 'string' && patch.singularLabel.trim()) {
      obj.singularLabel = patch.singularLabel.trim();
    }
    if (typeof patch.pluralLabel === 'string' && patch.pluralLabel.trim()) {
      obj.pluralLabel = patch.pluralLabel.trim();
    }
    this.flushSync();
    return obj;
  }

  public deleteCustomObject(locationId: string, id: string): { deleted: boolean; reason?: 'not_found' | 'standard' } {
    const idx = this.state.customObjects.findIndex((o) => o.locationId === locationId && o.id === id);
    if (idx < 0) return { deleted: false, reason: 'not_found' };
    if (this.state.customObjects[idx].standard) return { deleted: false, reason: 'standard' };
    this.state.customObjects.splice(idx, 1);
    this.flushSync();
    return { deleted: true };
  }

  public listCustomFields(locationId: string) {
    this.ensureLocationSeeded(locationId);
    const fields = this.state.customFields.filter((f) => f.locationId === locationId);
    return {
      counts: {
        all: fields.length,
        contact: fields.filter((f) => f.scope === 'contact').length,
        opportunity: fields.filter((f) => f.scope === 'opportunity').length,
        company: fields.filter((f) => f.scope === 'company').length,
      },
      fields,
    };
  }

  public createCustomField(locationId: string, input: { scope: CrmCustomFieldDef['scope']; name: string; folder?: string; fieldType?: string }): CrmCustomFieldDef {
    this.ensureLocationSeeded(locationId);
    const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'custom';
    const field: CrmCustomFieldDef = {
      id: makeId('cf'),
      locationId,
      scope: input.scope,
      folder: (input.folder || 'General').trim(),
      name: input.name.trim(),
      fieldKey: `${input.scope}.${slug}`,
      fieldType: (input.fieldType || 'Single Line').trim(),
      createdAt: new Date().toISOString(),
    };
    this.state.customFields.unshift(field);
    this.flushSync();
    return field;
  }

  public updateCustomField(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmCustomFieldDef, 'name' | 'folder' | 'fieldType'>>
  ): CrmCustomFieldDef | null {
    const field = this.state.customFields.find((f) => f.locationId === locationId && f.id === id);
    if (!field) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) field.name = patch.name.trim();
    if (typeof patch.folder === 'string' && patch.folder.trim()) field.folder = patch.folder.trim();
    if (typeof patch.fieldType === 'string' && patch.fieldType.trim()) field.fieldType = patch.fieldType.trim();
    this.flushSync();
    return field;
  }

  public deleteCustomField(locationId: string, id: string): boolean {
    const idx = this.state.customFields.findIndex((f) => f.locationId === locationId && f.id === id);
    if (idx < 0) return false;
    this.state.customFields.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listCustomValues(locationId: string): CrmCustomValueDef[] {
    this.ensureLocationSeeded(locationId);
    return this.state.customValues.filter((v) => v.locationId === locationId);
  }

  public createCustomValue(locationId: string, input: { name: string; folder?: string; value: string }): CrmCustomValueDef {
    this.ensureLocationSeeded(locationId);
    const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'val';
    const cv: CrmCustomValueDef = {
      id: makeId('cv'),
      locationId,
      folder: (input.folder || 'General').trim(),
      name: input.name.trim(),
      key: `custom_values.${slug}`,
      value: input.value,
      syncedToTurboStatic: false,
      updatedAt: new Date().toISOString(),
    };
    this.state.customValues.unshift(cv);
    this.flushSync();
    return cv;
  }

  public updateCustomValue(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmCustomValueDef, 'name' | 'folder' | 'value'>>
  ): CrmCustomValueDef | null {
    const cv = this.state.customValues.find((v) => v.locationId === locationId && v.id === id);
    if (!cv) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) cv.name = patch.name.trim();
    if (typeof patch.folder === 'string' && patch.folder.trim()) cv.folder = patch.folder.trim();
    if (typeof patch.value === 'string') {
      cv.value = patch.value;
      cv.syncedToTurboStatic = false;
    }
    cv.updatedAt = new Date().toISOString();
    this.flushSync();
    return cv;
  }

  public deleteCustomValue(locationId: string, id: string): boolean {
    const idx = this.state.customValues.findIndex((v) => v.locationId === locationId && v.id === id);
    if (idx < 0) return false;
    this.state.customValues.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public markCustomValuesSynced(locationId: string): void {
    for (const cv of this.state.customValues) {
      if (cv.locationId === locationId) {
        cv.syncedToTurboStatic = true;
        cv.updatedAt = new Date().toISOString();
      }
    }
    this.flushSync();
  }

  public getScoringProfiles(locationId: string): CrmScoringProfile[] {
    this.ensureLocationSeeded(locationId);
    return this.state.scoringProfiles.filter((s) => s.locationId === locationId);
  }

  public addScoringRule(locationId: string, input: { action: string; calculation: 'add' | 'subtract'; points: number }): CrmScoringProfile {
    this.ensureLocationSeeded(locationId);
    const profile = this.state.scoringProfiles.find((s) => s.locationId === locationId)!;
    profile.rules.push({
      id: makeId('sr'),
      action: input.action.trim(),
      calculation: input.calculation,
      points: Math.max(1, Math.min(100, Math.round(input.points))),
    });
    profile.updatedAt = new Date().toISOString();
    this.flushSync();
    return profile;
  }

  public updateScoringRule(
    locationId: string,
    ruleId: string,
    patch: Partial<{ action: string; calculation: 'add' | 'subtract'; points: number }>
  ): CrmScoringProfile | null {
    this.ensureLocationSeeded(locationId);
    const profile = this.state.scoringProfiles.find((s) => s.locationId === locationId);
    if (!profile) return null;
    const rule = profile.rules.find((r) => r.id === ruleId);
    if (!rule) return null;
    if (typeof patch.action === 'string' && patch.action.trim()) rule.action = patch.action.trim();
    if (patch.calculation === 'add' || patch.calculation === 'subtract') rule.calculation = patch.calculation;
    if (typeof patch.points === 'number' && Number.isFinite(patch.points)) {
      rule.points = Math.max(1, Math.min(100, Math.round(patch.points)));
    }
    profile.updatedAt = new Date().toISOString();
    this.flushSync();
    return profile;
  }

  public deleteScoringRule(locationId: string, ruleId: string): CrmScoringProfile | null {
    this.ensureLocationSeeded(locationId);
    const profile = this.state.scoringProfiles.find((s) => s.locationId === locationId);
    if (!profile) return null;
    const idx = profile.rules.findIndex((r) => r.id === ruleId);
    if (idx < 0) return null;
    profile.rules.splice(idx, 1);
    profile.updatedAt = new Date().toISOString();
    this.flushSync();
    return profile;
  }

  public listTags(locationId: string) {
    this.ensureLocationSeeded(locationId);
    return {
      categories: this.state.tagCategories[locationId] || [],
      tags: this.state.tags.filter((t) => t.locationId === locationId),
    };
  }

  public createTag(locationId: string, input: { name: string; description?: string; category?: string }): CrmTagDef {
    this.ensureLocationSeeded(locationId);
    const now = new Date().toISOString();
    const tag: CrmTagDef = {
      id: makeId('tag'),
      locationId,
      name: input.name.trim(),
      description: (input.description || '').trim(),
      category: (input.category || 'General').trim(),
      createdAt: now,
      updatedAt: now,
    };
    this.state.tags.unshift(tag);
    this.flushSync();
    return tag;
  }

  public updateTag(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmTagDef, 'name' | 'description' | 'category'>>
  ): CrmTagDef | null {
    const tag = this.state.tags.find((t) => t.locationId === locationId && t.id === id);
    if (!tag) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) tag.name = patch.name.trim();
    if (typeof patch.description === 'string') tag.description = patch.description.trim();
    if (typeof patch.category === 'string' && patch.category.trim()) tag.category = patch.category.trim();
    tag.updatedAt = new Date().toISOString();
    this.flushSync();
    return tag;
  }

  public deleteTag(locationId: string, id: string): boolean {
    const idx = this.state.tags.findIndex((t) => t.locationId === locationId && t.id === id);
    if (idx < 0) return false;
    this.state.tags.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public getExternalTracking(locationId: string): CrmExternalTrackingConfig {
    this.ensureLocationSeeded(locationId);
    return this.state.externalTracking[locationId];
  }

  public updateExternalTracking(locationId: string, mode: 'html' | 'iframe', enabled: boolean): CrmExternalTrackingConfig {
    this.ensureLocationSeeded(locationId);
    const cur = this.state.externalTracking[locationId];
    cur.mode = mode;
    cur.enabled = enabled;
    cur.snippet = `<script src="https://app.altonivel.local/js/external-tracking.js" data-tracking-id="${cur.trackingId}" data-mode="${mode}" async></script>`;
    this.flushSync();
    return cur;
  }

  public listIntegrations(locationId: string): CrmIntegrationItem[] {
    this.ensureLocationSeeded(locationId);
    const map = this.state.integrations[locationId] || {};
    return INTEGRATION_CATALOG.map((cat) => {
      const s = map[cat.id];
      return {
        ...cat,
        connected: Boolean(s?.connected),
        hasSecret: Boolean(s?.encryptedSecret),
        maskedHint: s?.maskedHint ?? null,
      };
    });
  }

  public connectIntegration(locationId: string, id: string, secret?: string): CrmIntegrationItem[] {
    this.ensureLocationSeeded(locationId);
    if (!this.state.integrations[locationId]) this.state.integrations[locationId] = {};
    const encryptedSecret = secret
      ? encryptSecretAtRest(secret, env.ENCRYPTION_MASTER_KEY, 's12_integration')
      : null;
    this.state.integrations[locationId][id] = {
      connected: true,
      encryptedSecret,
      maskedHint: secret ? `***${secret.slice(-4)}` : 'Connected',
    };
    this.flushSync();
    return this.listIntegrations(locationId);
  }

  public disconnectIntegration(locationId: string, id: string): CrmIntegrationItem[] {
    this.ensureLocationSeeded(locationId);
    if (this.state.integrations[locationId]?.[id]) {
      delete this.state.integrations[locationId][id];
      this.flushSync();
    }
    return this.listIntegrations(locationId);
  }

  public listLabs(locationId: string): CrmLabFlag[] {
    this.ensureLocationSeeded(locationId);
    return this.state.labsByLocation[locationId] || [];
  }

  public toggleLab(locationId: string, key: string): CrmLabFlag[] {
    this.ensureLocationSeeded(locationId);
    const flag = (this.state.labsByLocation[locationId] || []).find((f) => f.key === key);
    if (flag) flag.enabled = !flag.enabled;
    this.flushSync();
    return this.state.labsByLocation[locationId];
  }

  public listPrivateTokens(locationId: string): CrmPrivateTokenView[] {
    this.ensureLocationSeeded(locationId);
    return (this.state.privateTokens[locationId] || []).map(({ tokenHash: _h, ...view }) => view);
  }

  public createPrivateToken(locationId: string, input: { name: string; description?: string; scopes: string[] }): { token: CrmPrivateTokenView; rawSecret: string } {
    this.ensureLocationSeeded(locationId);
    const rawSecret = `kb_live_${crypto.randomBytes(20).toString('hex')}`;
    const tokenHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
    const rec: StoredTokenRecord = {
      id: makeId('ptk'),
      name: input.name.trim(),
      description: (input.description || '').trim(),
      prefix: rawSecret.slice(0, 14),
      scopes: input.scopes,
      createdAt: new Date().toISOString(),
      revoked: false,
      tokenHash,
    };
    if (!this.state.privateTokens[locationId]) this.state.privateTokens[locationId] = [];
    this.state.privateTokens[locationId].unshift(rec);
    this.flushSync();
    const { tokenHash: _h, ...view } = rec;
    return { token: view, rawSecret };
  }

  public revokePrivateToken(locationId: string, id: string): boolean {
    const rec = (this.state.privateTokens[locationId] || []).find((t) => t.id === id);
    if (!rec) return false;
    rec.revoked = true;
    this.flushSync();
    return true;
  }

  public updatePrivateToken(
    locationId: string,
    id: string,
    patch: Partial<{ name: string; description: string; scopes: string[] }>
  ): CrmPrivateTokenView | null {
    const rec = (this.state.privateTokens[locationId] || []).find((t) => t.id === id);
    if (!rec) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) rec.name = patch.name.trim();
    if (typeof patch.description === 'string') rec.description = patch.description.trim();
    if (Array.isArray(patch.scopes)) rec.scopes = patch.scopes.map(String);
    this.flushSync();
    const { tokenHash: _h, ...view } = rec;
    return view;
  }

  // ---- Agency View & Settings Methods ----
  public getAgencySettings(agencyId: string): CrmAgencySettingsState {
    this.ensureAgencySeeded(agencyId);
    return this.state.agencySettings[agencyId];
  }

  public updateAgencySettings(agencyId: string, patch: Partial<CrmAgencySettingsState>): CrmAgencySettingsState {
    this.ensureAgencySeeded(agencyId);
    const cur = this.state.agencySettings[agencyId];
    // H-08: Strict allowlist prevents mass-assignment overwrites of stripeConnected,
    // stripeAccountMasked, customMenuLinks, announcements, or agencyId.
    const safeUrlOrKeep = (candidate: unknown, fallback: string): string => {
      if (typeof candidate !== 'string') return fallback;
      const trimmed = candidate.trim();
      if (!trimmed) return '';
      return isSafeLogoUrl(trimmed) ? trimmed : fallback;
    };

    const next: CrmAgencySettingsState = {
      ...cur,
      ...(typeof patch.companyName === 'string' ? { companyName: patch.companyName.trim() } : {}),
      ...(typeof patch.companyEmail === 'string' ? { companyEmail: patch.companyEmail.trim() } : {}),
      ...(typeof patch.companyPhone === 'string' ? { companyPhone: patch.companyPhone.trim() } : {}),
      companyWebsite: safeUrlOrKeep(patch.companyWebsite, cur.companyWebsite),
      ...(typeof patch.whiteLabelDomain === 'string' ? { whiteLabelDomain: patch.whiteLabelDomain.trim() } : {}),
      ...(typeof patch.apiDomain === 'string' ? { apiDomain: patch.apiDomain.trim() } : {}),
      termsUrl: safeUrlOrKeep(patch.termsUrl, cur.termsUrl),
      privacyUrl: safeUrlOrKeep(patch.privacyUrl, cur.privacyUrl),
      ...(typeof patch.customCss === 'string' ? { customCss: patch.customCss } : {}),
      ...(typeof patch.customJs === 'string' ? { customJs: patch.customJs } : {}),
      ...(typeof patch.complianceHipaa === 'boolean' ? { complianceHipaa: patch.complianceHipaa } : {}),
      ...(typeof patch.complianceLgpd === 'boolean' ? { complianceLgpd: patch.complianceLgpd } : {}),
      ...(typeof patch.complianceGdpr === 'boolean' ? { complianceGdpr: patch.complianceGdpr } : {}),
      ...(typeof patch.dpoEmail === 'string' ? { dpoEmail: patch.dpoEmail.trim() } : {}),
      ...(typeof patch.phoneProvider === 'string' ? { phoneProvider: patch.phoneProvider.trim() } : {}),
      ...(typeof patch.phoneConfigured === 'boolean' ? { phoneConfigured: patch.phoneConfigured } : {}),
      ...(typeof patch.emailProvider === 'string' ? { emailProvider: patch.emailProvider.trim() } : {}),
      ...(typeof patch.emailConfigured === 'boolean' ? { emailConfigured: patch.emailConfigured } : {}),
      ...(typeof patch.requireAdmin2fa === 'boolean' ? { requireAdmin2fa: patch.requireAdmin2fa } : {}),
      ...(typeof patch.maxSessionHours === 'number' && Number.isFinite(patch.maxSessionHours)
        ? { maxSessionHours: Math.max(1, Math.min(720, Math.round(patch.maxSessionHours))) }
        : {}),
      ...(typeof patch.ipAllowlist === 'string' ? { ipAllowlist: patch.ipAllowlist.trim() } : {}),
      ...(typeof patch.reviewsInConversations === 'boolean'
        ? { reviewsInConversations: patch.reviewsInConversations }
        : {}),
      ...(typeof patch.workflowAlertEmail === 'string' ? { workflowAlertEmail: patch.workflowAlertEmail.trim() } : {}),
      ...(typeof patch.maxConcurrentWorkflows === 'number' && Number.isFinite(patch.maxConcurrentWorkflows)
        ? { maxConcurrentWorkflows: Math.max(1, Math.min(1000, Math.round(patch.maxConcurrentWorkflows))) }
        : {}),
      ...(Array.isArray(patch.systemEmailTemplates)
        ? { systemEmailTemplates: patch.systemEmailTemplates }
        : {}),
      ...(Array.isArray(patch.labs) ? { labs: patch.labs } : {}),
      // Immutable / dedicated-endpoint-only fields preserved from current state:
      agencyId,
      stripeConnected: cur.stripeConnected,
      stripeAccountMasked: cur.stripeAccountMasked,
      announcements: cur.announcements,
      customMenuLinks: cur.customMenuLinks,
      updatedAt: new Date().toISOString(),
    };
    this.state.agencySettings[agencyId] = next;
    this.flushSync();
    return next;
  }

  public connectAgencyStripe(agencyId: string, apiKey: string): CrmAgencySettingsState {
    this.ensureAgencySeeded(agencyId);
    if (!this.state.agencyEncryptedSecrets[agencyId]) this.state.agencyEncryptedSecrets[agencyId] = {};
    this.state.agencyEncryptedSecrets[agencyId].stripe = encryptSecretAtRest(
      apiKey,
      env.ENCRYPTION_MASTER_KEY,
      's12_agency_stripe'
    );
    const s = this.state.agencySettings[agencyId];
    s.stripeConnected = true;
    s.stripeAccountMasked = `acct_***${apiKey.slice(-4)}`;
    s.updatedAt = new Date().toISOString();
    this.flushSync();
    return s;
  }

  public addAgencyCustomMenuLink(agencyId: string, input: { title: string; url: string; openMode: CrmCustomMenuLink['openMode']; visibility: CrmCustomMenuLink['visibility'] }): CrmCustomMenuLink | null {
    if (!isSafeHttpUrl(input.url)) return null;
    this.ensureAgencySeeded(agencyId);
    const link: CrmCustomMenuLink = {
      id: makeId('cml'),
      title: input.title.trim(),
      url: input.url.trim(),
      openMode: input.openMode,
      visibility: input.visibility,
      enabled: true,
    };
    this.state.agencySettings[agencyId].customMenuLinks.push(link);
    this.flushSync();
    return link;
  }

  public updateAgencyCustomMenuLink(
    agencyId: string,
    id: string,
    patch: Partial<Pick<CrmCustomMenuLink, 'title' | 'url' | 'openMode' | 'visibility' | 'enabled'>>
  ): { link?: CrmCustomMenuLink; error?: 'not_found' | 'invalid_url' } {
    this.ensureAgencySeeded(agencyId);
    const link = this.state.agencySettings[agencyId].customMenuLinks.find((l) => l.id === id);
    if (!link) return { error: 'not_found' };
    if (typeof patch.url === 'string') {
      if (!isSafeHttpUrl(patch.url)) return { error: 'invalid_url' };
      link.url = patch.url.trim();
    }
    if (typeof patch.title === 'string' && patch.title.trim()) link.title = patch.title.trim();
    if (patch.openMode && ['iframe', 'new_tab', 'current'].includes(patch.openMode)) {
      link.openMode = patch.openMode;
    }
    if (patch.visibility && ['agency_only', 'all'].includes(patch.visibility)) {
      link.visibility = patch.visibility;
    }
    if (typeof patch.enabled === 'boolean') link.enabled = patch.enabled;
    this.flushSync();
    return { link };
  }

  public deleteAgencyCustomMenuLink(agencyId: string, id: string): boolean {
    this.ensureAgencySeeded(agencyId);
    const list = this.state.agencySettings[agencyId].customMenuLinks;
    const idx = list.findIndex((l) => l.id === id);
    if (idx < 0) return false;
    list.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public addAgencyAnnouncement(agencyId: string, input: { title: string; body: string; placement: CrmAgencyAnnouncement['placement'] }): CrmAgencyAnnouncement {
    this.ensureAgencySeeded(agencyId);
    const ann: CrmAgencyAnnouncement = {
      id: makeId('ann'),
      title: input.title.trim(),
      body: input.body.trim(),
      placement: input.placement,
      createdAt: new Date().toISOString(),
    };
    this.state.agencySettings[agencyId].announcements.unshift(ann);
    this.flushSync();
    return ann;
  }

  public updateAgencyAnnouncement(
    agencyId: string,
    id: string,
    patch: Partial<Pick<CrmAgencyAnnouncement, 'title' | 'body' | 'placement'>>
  ): CrmAgencyAnnouncement | null {
    this.ensureAgencySeeded(agencyId);
    const ann = this.state.agencySettings[agencyId].announcements.find((a) => a.id === id);
    if (!ann) return null;
    if (typeof patch.title === 'string' && patch.title.trim()) ann.title = patch.title.trim();
    if (typeof patch.body === 'string' && patch.body.trim()) ann.body = patch.body.trim();
    if (patch.placement && ['banner', 'popup', 'changelog'].includes(patch.placement)) {
      ann.placement = patch.placement;
    }
    this.flushSync();
    return ann;
  }

  public deleteAgencyAnnouncement(agencyId: string, id: string): boolean {
    this.ensureAgencySeeded(agencyId);
    const list = this.state.agencySettings[agencyId].announcements;
    const idx = list.findIndex((a) => a.id === id);
    if (idx < 0) return false;
    list.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listAgencyPrivateTokens(agencyId: string): CrmPrivateTokenView[] {
    this.ensureAgencySeeded(agencyId);
    return (this.state.agencyPrivateTokens[agencyId] || []).map(({ tokenHash: _h, ...v }) => v);
  }

  public createAgencyPrivateToken(agencyId: string, input: { name: string; scopes: string[] }): { token: CrmPrivateTokenView; rawSecret: string } {
    this.ensureAgencySeeded(agencyId);
    const rawSecret = `kb_agency_live_${crypto.randomBytes(20).toString('hex')}`;
    const tokenHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
    const rec: StoredTokenRecord = {
      id: makeId('aptk'),
      name: input.name.trim(),
      description: 'Agency API Key',
      prefix: rawSecret.slice(0, 18),
      scopes: input.scopes,
      createdAt: new Date().toISOString(),
      revoked: false,
      tokenHash,
    };
    if (!this.state.agencyPrivateTokens[agencyId]) this.state.agencyPrivateTokens[agencyId] = [];
    this.state.agencyPrivateTokens[agencyId].unshift(rec);
    this.flushSync();
    const { tokenHash: _h, ...view } = rec;
    return { token: view, rawSecret };
  }

  public updateAgencyPrivateToken(
    agencyId: string,
    id: string,
    patch: Partial<{ name: string; scopes: string[] }>
  ): CrmPrivateTokenView | null {
    const rec = (this.state.agencyPrivateTokens[agencyId] || []).find((t) => t.id === id);
    if (!rec) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) rec.name = patch.name.trim();
    if (Array.isArray(patch.scopes)) rec.scopes = patch.scopes.map(String);
    this.flushSync();
    const { tokenHash: _h, ...view } = rec;
    return view;
  }

  public revokeAgencyPrivateToken(agencyId: string, id: string): boolean {
    const rec = (this.state.agencyPrivateTokens[agencyId] || []).find((t) => t.id === id);
    if (!rec) return false;
    rec.revoked = true;
    this.flushSync();
    return true;
  }

  public getAiSuiteDefaultLimit(agencyId: string): number {
    this.ensureAgencySeeded(agencyId);
    return this.state.agencyAiDefaultLimitCents[agencyId] ?? 15000;
  }

  public setAiSuiteDefaultLimit(agencyId: string, limitCents: number): number {
    this.ensureAgencySeeded(agencyId);
    const val = Math.max(0, Math.round(limitCents));
    this.state.agencyAiDefaultLimitCents[agencyId] = val;
    this.flushSync();
    return val;
  }

  private computeSnapshotChecksum(snap: Pick<CrmAgencySnapshotItem, 'agencyId' | 'name' | 'kind' | 'assetGroups' | 'version'>): string {
    const canonical = JSON.stringify({
      agencyId: snap.agencyId,
      name: snap.name,
      kind: snap.kind,
      assetGroups: [...snap.assetGroups].sort(),
      version: snap.version,
    });
    return crypto.createHash('sha256').update(canonical).digest('hex');
  }

  public verifySnapshotChecksum(snap: CrmAgencySnapshotItem): boolean {
    if (!snap.checksumSha256) return false;
    const expected = this.computeSnapshotChecksum(snap);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(snap.checksumSha256, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  public listSnapshots(agencyId: string): CrmAgencySnapshotItem[] {
    this.ensureAgencySeeded(agencyId);
    return this.state.agencySnapshots
      .filter((s) => s.agencyId === agencyId)
      .map((s) => {
        if (!s.checksumSha256) {
          s.checksumSha256 = this.computeSnapshotChecksum(s);
        }
        return {
          ...s,
          checksumValid: this.verifySnapshotChecksum(s),
        };
      });
  }

  public createSnapshot(agencyId: string, input: { name: string; assetGroups: SnapshotAssetGroupKey[]; kind?: SnapshotTabKey }): CrmAgencySnapshotItem {
    this.ensureAgencySeeded(agencyId);
    const groups = input.assetGroups.length > 0 ? input.assetGroups : [...SNAPSHOT_ASSET_GROUPS];
    const snap: CrmAgencySnapshotItem = {
      id: makeId('snp'),
      agencyId,
      name: input.name.trim(),
      kind: input.kind || 'my_snapshots',
      assetGroups: groups,
      includesTurboStatic: groups.includes('funnels_websites'),
      shareToken: null,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    snap.checksumSha256 = this.computeSnapshotChecksum(snap);
    snap.checksumValid = true;
    this.state.agencySnapshots.unshift(snap);
    this.flushSync();
    return snap;
  }

  public shareSnapshot(agencyId: string, snapshotId: string): CrmAgencySnapshotItem | null {
    const snap = this.state.agencySnapshots.find((s) => s.agencyId === agencyId && s.id === snapshotId);
    if (!snap) return null;
    if (!snap.checksumSha256) snap.checksumSha256 = this.computeSnapshotChecksum(snap);
    snap.shareToken = `snp_${crypto.randomBytes(16).toString('hex')}`;
    snap.updatedAt = new Date().toISOString();
    this.flushSync();
    return { ...snap, checksumValid: this.verifySnapshotChecksum(snap) };
  }

  public updateSnapshot(
    agencyId: string,
    snapshotId: string,
    patch: Partial<Pick<CrmAgencySnapshotItem, 'name' | 'assetGroups' | 'kind'>>
  ): CrmAgencySnapshotItem | null {
    const snap = this.state.agencySnapshots.find((s) => s.agencyId === agencyId && s.id === snapshotId);
    if (!snap) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) snap.name = patch.name.trim();
    if (Array.isArray(patch.assetGroups) && patch.assetGroups.length > 0) {
      snap.assetGroups = patch.assetGroups;
      snap.includesTurboStatic = patch.assetGroups.includes('funnels_websites');
    }
    if (patch.kind) snap.kind = patch.kind;
    snap.version += 1;
    snap.updatedAt = new Date().toISOString();
    snap.checksumSha256 = this.computeSnapshotChecksum(snap);
    this.flushSync();
    return { ...snap, checksumValid: true };
  }

  public deleteSnapshot(agencyId: string, snapshotId: string): boolean {
    const idx = this.state.agencySnapshots.findIndex((s) => s.agencyId === agencyId && s.id === snapshotId);
    if (idx < 0) return false;
    this.state.agencySnapshots.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listResellProducts(agencyId: string): CrmResellProduct[] {
    this.ensureAgencySeeded(agencyId);
    return this.state.agencyResellProducts[agencyId] || [];
  }

  public updateResellProduct(agencyId: string, key: string, patch: Partial<Pick<CrmResellProduct, 'customerPriceCents' | 'subAccountEnabled'>>): CrmResellProduct | null {
    this.ensureAgencySeeded(agencyId);
    const p = (this.state.agencyResellProducts[agencyId] || []).find((x) => x.key === key);
    if (!p) return null;
    if (typeof patch.customerPriceCents === 'number') p.customerPriceCents = Math.max(0, Math.round(patch.customerPriceCents));
    if (typeof patch.subAccountEnabled === 'boolean') p.subAccountEnabled = patch.subAccountEnabled;
    this.flushSync();
    return p;
  }

  public listTemplates(agencyId: string, scope?: TemplateLibraryTabKey): CrmTemplateLibraryItem[] {
    this.ensureAgencySeeded(agencyId);
    const list = this.state.agencyTemplates.filter((t) => t.agencyId === agencyId);
    return scope && scope !== 'all' ? list.filter((t) => t.scope === scope) : list;
  }

  public createTemplate(agencyId: string, input: { title: string; category: string; type: CrmTemplateLibraryItem['type'] }, turboStaticSynced = false): CrmTemplateLibraryItem {
    this.ensureAgencySeeded(agencyId);
    const tpl: CrmTemplateLibraryItem = {
      id: makeId('tpl'),
      agencyId,
      title: input.title.trim(),
      category: input.category || TEMPLATE_LIBRARY_CATEGORIES[0],
      type: input.type || 'Funnel',
      scope: 'mine',
      status: 'published',
      clonesCount: 0,
      turboStaticSynced,
      updatedAt: new Date().toISOString(),
    };
    this.state.agencyTemplates.unshift(tpl);
    this.flushSync();
    return tpl;
  }

  public updateTemplate(
    agencyId: string,
    id: string,
    patch: Partial<Pick<CrmTemplateLibraryItem, 'title' | 'category' | 'type' | 'status' | 'scope'>>
  ): CrmTemplateLibraryItem | null {
    const tpl = this.state.agencyTemplates.find((t) => t.agencyId === agencyId && t.id === id);
    if (!tpl) return null;
    if (typeof patch.title === 'string' && patch.title.trim()) tpl.title = patch.title.trim();
    if (typeof patch.category === 'string' && patch.category.trim()) tpl.category = patch.category.trim();
    if (patch.type) tpl.type = patch.type;
    if (patch.status && ['draft', 'published', 'hidden'].includes(patch.status)) tpl.status = patch.status;
    if (patch.scope && ['all', 'mine', 'shared', 'marketplace'].includes(patch.scope)) tpl.scope = patch.scope;
    tpl.updatedAt = new Date().toISOString();
    this.flushSync();
    return tpl;
  }

  public deleteTemplate(agencyId: string, id: string): boolean {
    const idx = this.state.agencyTemplates.findIndex((t) => t.agencyId === agencyId && t.id === id);
    if (idx < 0) return false;
    this.state.agencyTemplates.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listIdeas(agencyId: string): CrmIdeaItem[] {
    this.ensureAgencySeeded(agencyId);
    return this.state.agencyIdeas[agencyId] || [];
  }

  public createIdea(agencyId: string, input: { board: string; title: string; status?: CrmIdeaItem['status'] }): CrmIdeaItem {
    this.ensureAgencySeeded(agencyId);
    const idea: CrmIdeaItem = {
      id: makeId('ida'),
      board: (input.board || 'General').trim(),
      title: input.title.trim(),
      status: input.status || 'planned',
      votes: 1,
      voted: true,
    };
    if (!this.state.agencyIdeas[agencyId]) this.state.agencyIdeas[agencyId] = [];
    this.state.agencyIdeas[agencyId].unshift(idea);
    this.flushSync();
    return idea;
  }

  public updateIdea(
    agencyId: string,
    id: string,
    patch: Partial<Pick<CrmIdeaItem, 'board' | 'title' | 'status'>>
  ): CrmIdeaItem | null {
    this.ensureAgencySeeded(agencyId);
    const idea = (this.state.agencyIdeas[agencyId] || []).find((i) => i.id === id);
    if (!idea) return null;
    if (typeof patch.board === 'string' && patch.board.trim()) idea.board = patch.board.trim();
    if (typeof patch.title === 'string' && patch.title.trim()) idea.title = patch.title.trim();
    if (patch.status && ['planned', 'in_progress', 'complete'].includes(patch.status)) {
      idea.status = patch.status;
    }
    this.flushSync();
    return idea;
  }

  public deleteIdea(agencyId: string, id: string): boolean {
    this.ensureAgencySeeded(agencyId);
    const list = this.state.agencyIdeas[agencyId] || [];
    const idx = list.findIndex((i) => i.id === id);
    if (idx < 0) return false;
    list.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public toggleIdeaVote(agencyId: string, id: string): CrmIdeaItem | null {
    this.ensureAgencySeeded(agencyId);
    const idea = (this.state.agencyIdeas[agencyId] || []).find((i) => i.id === id);
    if (!idea) return null;
    idea.voted = !idea.voted;
    idea.votes += idea.voted ? 1 : -1;
    this.flushSync();
    return idea;
  }

  public getDesktopApp(agencyId: string): CrmDesktopAppConfig {
    this.ensureAgencySeeded(agencyId);
    return this.state.agencyDesktopApps[agencyId];
  }

  public updateDesktopApp(agencyId: string, patch: Partial<CrmDesktopAppConfig>): CrmDesktopAppConfig {
    this.ensureAgencySeeded(agencyId);
    const next = { ...this.state.agencyDesktopApps[agencyId], ...patch, agencyId, updatedAt: new Date().toISOString() };
    this.state.agencyDesktopApps[agencyId] = next;
    this.flushSync();
    return next;
  }

  public getMobileApp(agencyId: string): CrmMobileAppConfig {
    this.ensureAgencySeeded(agencyId);
    return this.state.agencyMobileApps[agencyId];
  }

  public updateMobileApp(agencyId: string, patch: Partial<CrmMobileAppConfig>): CrmMobileAppConfig {
    this.ensureAgencySeeded(agencyId);
    const next = { ...this.state.agencyMobileApps[agencyId], ...patch, agencyId, updatedAt: new Date().toISOString() };
    this.state.agencyMobileApps[agencyId] = next;
    this.flushSync();
    return next;
  }

  // ---- Agency Launchpad ----
  public getAgencyLaunchpad(agencyId: string): CrmAgencyLaunchpadState {
    this.ensureAgencySeeded(agencyId);
    if (!this.state.agencyLaunchpad) this.state.agencyLaunchpad = {};
    if (!this.state.agencyLaunchpad[agencyId]) {
      this.state.agencyLaunchpad[agencyId] = {
        completedTaskKeys: ['setup_phone_services'],
        callBooked: false,
        updatedAt: new Date().toISOString(),
      };
      this.flushSync();
    }
    return this.state.agencyLaunchpad[agencyId];
  }

  public setAgencyLaunchpadTask(agencyId: string, taskKey: string, completed: boolean): CrmAgencyLaunchpadState {
    const state = this.getAgencyLaunchpad(agencyId);
    const set = new Set(state.completedTaskKeys);
    if (completed) set.add(taskKey);
    else set.delete(taskKey);
    state.completedTaskKeys = Array.from(set);
    state.updatedAt = new Date().toISOString();
    this.flushSync();
    return state;
  }

  public setAgencyLaunchpadCallBooked(agencyId: string, booked: boolean): CrmAgencyLaunchpadState {
    const state = this.getAgencyLaunchpad(agencyId);
    state.callBooked = booked;
    state.updatedAt = new Date().toISOString();
    this.flushSync();
    return state;
  }

  // ---- Agency Ask AI Threads CRUD ----
  public listAgencyAskAiThreads(agencyId: string): CrmAgencyAskAiThread[] {
    if (!this.state.agencyAskAiThreads) this.state.agencyAskAiThreads = [];
    return this.state.agencyAskAiThreads
      .filter((t) => t.agencyId === agencyId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getAgencyAskAiThread(agencyId: string, threadId: string): CrmAgencyAskAiThread | null {
    if (!this.state.agencyAskAiThreads) this.state.agencyAskAiThreads = [];
    return this.state.agencyAskAiThreads.find((t) => t.agencyId === agencyId && t.id === threadId) || null;
  }

  public createAgencyAskAiThread(agencyId: string, title?: string): CrmAgencyAskAiThread {
    if (!this.state.agencyAskAiThreads) this.state.agencyAskAiThreads = [];
    const now = new Date().toISOString();
    const thread: CrmAgencyAskAiThread = {
      id: makeId('aai'),
      agencyId,
      title: (title || 'New chat').trim().slice(0, 80) || 'New chat',
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    this.state.agencyAskAiThreads.unshift(thread);
    this.flushSync();
    return thread;
  }

  public renameAgencyAskAiThread(agencyId: string, threadId: string, title: string): CrmAgencyAskAiThread | null {
    const thread = this.getAgencyAskAiThread(agencyId, threadId);
    if (!thread) return null;
    thread.title = title.trim().slice(0, 80) || thread.title;
    thread.updatedAt = new Date().toISOString();
    this.flushSync();
    return thread;
  }

  public deleteAgencyAskAiThread(agencyId: string, threadId: string): boolean {
    if (!this.state.agencyAskAiThreads) this.state.agencyAskAiThreads = [];
    const before = this.state.agencyAskAiThreads.length;
    this.state.agencyAskAiThreads = this.state.agencyAskAiThreads.filter(
      (t) => !(t.agencyId === agencyId && t.id === threadId)
    );
    const changed = this.state.agencyAskAiThreads.length !== before;
    if (changed) this.flushSync();
    return changed;
  }

  public appendAgencyAskAiMessage(
    agencyId: string,
    threadId: string,
    msg: Omit<CrmAgencyAskAiMessage, 'id' | 'createdAt'>
  ): CrmAgencyAskAiThread | null {
    const thread = this.getAgencyAskAiThread(agencyId, threadId);
    if (!thread) return null;
    const now = new Date().toISOString();
    thread.messages.push({
      id: makeId('aim'),
      createdAt: now,
      ...msg,
    });
    if (thread.messages.length > 80) {
      thread.messages = thread.messages.slice(-80);
    }
    if (msg.role === 'user' && thread.messages.length === 1 && thread.title === 'New chat') {
      thread.title = msg.text.trim().slice(0, 48) || 'New chat';
    }
    thread.updatedAt = now;
    this.flushSync();
    return thread;
  }

  public updateAgencyAskAiThreadMeta(
    agencyId: string,
    threadId: string,
    patch: {
      hubagyConversationId?: string;
      selectedModel?: string;
      defaultMode?: 'chat' | 'agent';
    }
  ): CrmAgencyAskAiThread | null {
    const thread = this.getAgencyAskAiThread(agencyId, threadId);
    if (!thread) return null;
    if (typeof patch.hubagyConversationId === 'string' && patch.hubagyConversationId.trim()) {
      thread.hubagyConversationId = patch.hubagyConversationId.trim();
    }
    if (typeof patch.selectedModel === 'string' && patch.selectedModel.trim()) {
      thread.selectedModel = patch.selectedModel.trim().slice(0, 120);
    }
    if (patch.defaultMode === 'chat' || patch.defaultMode === 'agent') {
      thread.defaultMode = patch.defaultMode;
    }
    thread.updatedAt = new Date().toISOString();
    this.flushSync();
    return thread;
  }
}

export const crmS12Store = new CrmS12Store();
