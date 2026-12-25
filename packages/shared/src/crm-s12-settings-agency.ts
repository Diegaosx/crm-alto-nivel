import { Locale } from './types';

// ============================================================================
// S12: SUB-ACCOUNT SETTINGS (22 SCREENS), AGENCY VIEW (20 MODULES) & AGENCY SETTINGS (21 SCREENS)
// ============================================================================

export const PHONE_SYSTEM_SUB_TABS = [
  'phone_numbers',
  'regulatory_bundles',
  'messaging',
  'voice',
  'trust_center',
  'additional_settings',
] as const;
export type PhoneSystemSubTabKey = (typeof PHONE_SYSTEM_SUB_TABS)[number];

export const CUSTOM_FIELD_SCOPES = ['all', 'contact', 'opportunity', 'company'] as const;
export type CustomFieldScopeKey = (typeof CUSTOM_FIELD_SCOPES)[number];

export const EXTERNAL_TRACKING_TABS = ['installation', 'troubleshoot', 'settings'] as const;
export type ExternalTrackingTabKey = (typeof EXTERNAL_TRACKING_TABS)[number];

export const AGENCY_AI_SUITE_TABS = ['plans_limits', 'usage_dashboard', 'ai_setup'] as const;
export type AgencyAiSuiteTabKey = (typeof AGENCY_AI_SUITE_TABS)[number];

export const SNAPSHOT_TABS = ['my_snapshots', 'imported', 'shared', 'templates'] as const;
export type SnapshotTabKey = (typeof SNAPSHOT_TABS)[number];

export const SNAPSHOT_ASSET_GROUPS = [
  'calendars',
  'custom_fields',
  'custom_values',
  'tags',
  'pipelines',
  'workflows',
  'templates_msg',
  'forms_surveys_quizzes',
  'funnels_websites',
  'conversation_ai',
  'voice_ai',
  'knowledge_bases',
  'brand_boards',
  'memberships',
  'custom_objects',
  'dashboards',
  'review_settings',
] as const;
export type SnapshotAssetGroupKey = (typeof SNAPSHOT_ASSET_GROUPS)[number];

export const RESELLING_TABS = ['subscription', 'usage', 'marketplace'] as const;
export type ResellingTabKey = (typeof RESELLING_TABS)[number];

export const AFFILIATE_PORTAL_TABS = [
  'promoter_reports',
  'payment_details',
  'payment_history',
  'invoice_history',
  'terms',
] as const;
export type AffiliatePortalTabKey = (typeof AFFILIATE_PORTAL_TABS)[number];

export const TEMPLATE_LIBRARY_TABS = ['all', 'mine', 'shared', 'marketplace'] as const;
export type TemplateLibraryTabKey = (typeof TEMPLATE_LIBRARY_TABS)[number];

export const TEMPLATE_LIBRARY_CATEGORIES = [
  'Automotive',
  'Beauty & Fashion',
  'Business, Coaching, & Consulting',
  'Creative',
  'Financial',
  'Health & Wellness',
  'Home Services',
  'Legal',
  'Medical & Dental',
  'Real Estate',
  'Restaurant & Hospitality',
  'Technology & SaaS',
] as const;

export const DESKTOP_APP_PRESETS = [
  { key: 'ghl_blue', label: 'GHL Blue', bg: '#0f172a', text: '#ffffff', button: '#2563eb', buttonText: '#ffffff' },
  { key: 'ocean', label: 'Ocean', bg: '#0c4a6e', text: '#f0f9ff', button: '#0284c7', buttonText: '#ffffff' },
  { key: 'emerald', label: 'Emerald', bg: '#064e3b', text: '#ecfdf5', button: '#10b981', buttonText: '#ffffff' },
  { key: 'slate', label: 'Slate', bg: '#1e293b', text: '#f8fafc', button: '#475569', buttonText: '#ffffff' },
  { key: 'rose', label: 'Rose', bg: '#881337', text: '#fff1f2', button: '#e11d48', buttonText: '#ffffff' },
  { key: 'amber', label: 'Amber', bg: '#78350f', text: '#fffbeb', button: '#d97706', buttonText: '#ffffff' },
  { key: 'violet', label: 'Violet', bg: '#4c1d95', text: '#f5f3ff', button: '#7c3aed', buttonText: '#ffffff' },
  { key: 'minimal', label: 'Minimal', bg: '#ffffff', text: '#0f172a', button: '#111827', buttonText: '#ffffff' },
  { key: 'custom', label: 'Custom', bg: '#111827', text: '#f9fafb', button: '#2563eb', buttonText: '#ffffff' },
] as const;

// ---- Sub-Account Settings Types ----
export interface CrmBusinessProfileSettings {
  locationId: string;
  friendlyName: string;
  legalName: string;
  email: string;
  phone: string;
  website: string;
  brandedDomain: string;
  niche: string;
  currency: string;
  timezone: string;
  platformLocale: Locale;
  outboundLocale: Locale;
  streetAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  representativeName: string;
  representativeEmail: string;
  representativeRole: string;
  allowDuplicateContact: boolean;
  allowDuplicateOpportunity: boolean;
  mergeFacebookByName: boolean;
  disableContactTimezone: boolean;
  markHardBounceInvalid: boolean;
  validatePhoneFirstSms: boolean;
  makeSmsCompliant: boolean;
  makeEmailCompliant: boolean;
  incomingCallTimeoutSec: number;
  missedCallTextBackEnabled: boolean;
  missedCallTextBackMessage: string;
  updatedAt: string;
}

export interface CrmCustomObjectDef {
  id: string;
  locationId: string;
  singularLabel: string;
  pluralLabel: string;
  key: string;
  standard: boolean;
  fieldsCount: number;
  associations: string[];
  createdAt: string;
}

export interface CrmCustomFieldDef {
  id: string;
  locationId: string;
  scope: 'contact' | 'opportunity' | 'company';
  folder: string;
  name: string;
  fieldKey: string;
  fieldType: string;
  createdAt: string;
}

export interface CrmCustomValueDef {
  id: string;
  locationId: string;
  folder: string;
  name: string;
  key: string;
  value: string;
  syncedToTurboStatic: boolean;
  updatedAt: string;
}

export interface CrmScoringRule {
  id: string;
  action: string;
  calculation: 'add' | 'subtract';
  points: number;
}

export interface CrmScoringProfile {
  id: string;
  locationId: string;
  name: string;
  published: boolean;
  rules: CrmScoringRule[];
  updatedAt: string;
}

export interface CrmTagDef {
  id: string;
  locationId: string;
  name: string;
  description: string;
  category: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmLabFlag {
  key: string;
  title: string;
  description: string;
  daysUntilLive: number;
  enabled: boolean;
  agencyLocked?: boolean;
}

export interface CrmPrivateTokenView {
  id: string;
  name: string;
  description: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  revoked: boolean;
}

export interface CrmExternalTrackingConfig {
  locationId: string;
  trackingId: string;
  mode: 'html' | 'iframe';
  enabled: boolean;
  snippet: string;
  eventsCaptured: number;
  formSubmissions: number;
}

export interface CrmIntegrationItem {
  id: string;
  name: string;
  category: string;
  connected: boolean;
  hasSecret: boolean;
  maskedHint: string | null;
}

// ---- Agency View & Agency Settings Types ----
export interface CrmAgencyAiSuiteRow {
  locationId: string;
  locationName: string;
  plan: 'pay_per_use' | 'unlimited';
  chargedTo: 'agency' | 'sub_account_wallet';
  usageCents: number;
  limitCents: number;
}

export interface CrmAgencySnapshotItem {
  id: string;
  agencyId: string;
  name: string;
  kind: SnapshotTabKey;
  assetGroups: SnapshotAssetGroupKey[];
  includesTurboStatic: boolean;
  shareToken: string | null;
  checksumSha256?: string;
  checksumValid?: boolean;
  version: number;
  updatedAt: string;
}

export interface CrmResellProduct {
  key: string;
  name: string;
  costCents: number;
  customerPriceCents: number;
  subAccountEnabled: boolean;
}

export interface CrmTemplateLibraryItem {
  id: string;
  agencyId: string;
  title: string;
  category: string;
  type: 'Funnel' | 'Website' | 'Store' | 'Webinar' | 'Blog' | 'Form' | 'Survey' | 'Quiz' | 'Email' | 'Workflow';
  scope: TemplateLibraryTabKey;
  status: 'published' | 'draft' | 'hidden';
  clonesCount: number;
  turboStaticSynced: boolean;
  updatedAt: string;
}

export interface CrmIdeaItem {
  id: string;
  board: string;
  title: string;
  status: 'planned' | 'in_progress' | 'complete';
  votes: number;
  voted: boolean;
}

export interface CrmDesktopAppConfig {
  agencyId: string;
  preset: string;
  bgColor: string;
  textColor: string;
  buttonColor: string;
  buttonTextColor: string;
  appName: string;
  title: string;
  subtitle: string;
  buildStatus: 'ready' | 'building' | 'published';
  updatedAt: string;
}

export interface CrmMobileAppConfig {
  agencyId: string;
  appName: string;
  primaryColor: string;
  secondaryColor: string;
  enabledModules: string[];
  customTabUrl: string;
  pwaManifestReady: boolean;
  updatedAt: string;
}

export interface CrmCustomMenuLink {
  id: string;
  title: string;
  url: string;
  openMode: 'iframe' | 'new_tab' | 'current';
  visibility: 'all' | 'agency_only';
  enabled: boolean;
}

export interface CrmAgencyAnnouncement {
  id: string;
  title: string;
  body: string;
  placement: 'banner' | 'popup' | 'changelog';
  createdAt: string;
}

export interface CrmAgencyAskAiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  mentionedLocationIds?: string[];
  provider?: string;
  model?: string;
  liveApiUsed?: boolean;
  requiresConfirmation?: boolean;
}

export interface CrmAgencyAskAiThread {
  id: string;
  agencyId: string;
  title: string;
  messages: CrmAgencyAskAiMessage[];
  hubagyConversationId?: string;
  selectedModel?: string;
  defaultMode?: 'chat' | 'agent';
  createdAt: string;
  updatedAt: string;
}

export interface CrmAgencyLaunchpadState {
  completedTaskKeys: string[];
  callBooked: boolean;
  updatedAt: string;
}

export interface CrmAgencySettingsState {
  agencyId: string;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyWebsite: string;
  whiteLabelDomain: string;
  apiDomain: string;
  termsUrl: string;
  privacyUrl: string;
  customCss: string;
  customJs: string;
  stripeConnected: boolean;
  stripeAccountMasked: string | null;
  complianceHipaa: boolean;
  complianceLgpd: boolean;
  complianceGdpr: boolean;
  dpoEmail: string;
  phoneProvider: string;
  phoneConfigured: boolean;
  emailProvider: string;
  emailConfigured: boolean;
  requireAdmin2fa: boolean;
  maxSessionHours: number;
  ipAllowlist: string;
  reviewsInConversations: boolean;
  workflowAlertEmail: string;
  maxConcurrentWorkflows: number;
  systemEmailTemplates: Array<{ key: string; label: string; subject: string; enabled: boolean }>;
  announcements: CrmAgencyAnnouncement[];
  customMenuLinks: CrmCustomMenuLink[];
  labs: CrmLabFlag[];
  updatedAt: string;
}

// ---- i18n Bundle ----
export interface CrmS12I18nBundle {
  phoneSubTabs: Record<PhoneSystemSubTabKey, string>;
  externalTrackingTabs: Record<ExternalTrackingTabKey, string>;
  aiSuiteTabs: Record<AgencyAiSuiteTabKey, string>;
  snapshotTabs: Record<SnapshotTabKey, string>;
  resellingTabs: Record<ResellingTabKey, string>;
  affiliateTabs: Record<AffiliatePortalTabKey, string>;
  templateTabs: Record<TemplateLibraryTabKey, string>;
  labels: {
    saveChanges: string;
    createSubAccount: string;
    switchToSubAccount: string;
    createSnapshot: string;
    loadSnapshot: string;
    shareSnapshot: string;
    createTemplate: string;
    createField: string;
    createValue: string;
    syncTurboStatic: string;
    createTag: string;
    createToken: string;
    revoke: string;
    addRule: string;
    publish: string;
    addLink: string;
    createAnnouncement: string;
    editDefaults: string;
    askBeforeChanges: string;
    askPlaceholder: string;
    connectStripe: string;
    runAudit: string;
    convertToSubAccount: string;
    vote: string;
    exportLogs: string;
  };
}

export const CRM_S12_TRANSLATIONS: Record<Locale, CrmS12I18nBundle> = {
  'pt-BR': {
    phoneSubTabs: {
      phone_numbers: 'Números de Telefone',
      regulatory_bundles: 'Pacotes Regulatórios',
      messaging: 'Mensagens',
      voice: 'Voz',
      trust_center: 'Trust Center',
      additional_settings: 'Configurações Adicionais',
    },
    externalTrackingTabs: {
      installation: 'Instalação',
      troubleshoot: 'Diagnóstico',
      settings: 'Configurações',
    },
    aiSuiteTabs: {
      plans_limits: 'Planos e Limites',
      usage_dashboard: 'Painel de Uso',
      ai_setup: 'Configuração IA',
    },
    snapshotTabs: {
      my_snapshots: 'Meus snapshots',
      imported: 'Importados',
      shared: 'Compartilhados',
      templates: 'Modelos',
    },
    resellingTabs: {
      subscription: 'Assinatura',
      usage: 'Consumo',
      marketplace: 'Marketplace',
    },
    affiliateTabs: {
      promoter_reports: 'Relatórios',
      payment_details: 'Dados de Pagamento',
      payment_history: 'Pagamentos',
      invoice_history: 'Faturas',
      terms: 'Termos',
    },
    templateTabs: {
      all: 'Todos os templates',
      mine: 'Meus templates',
      shared: 'Compartilhados',
      marketplace: 'Marketplace',
    },
    labels: {
      saveChanges: 'Salvar alterações',
      createSubAccount: 'Criar Sub-Conta',
      switchToSubAccount: 'Entrar na Sub-Conta',
      createSnapshot: 'Criar snapshot',
      loadSnapshot: 'Carregar snapshot',
      shareSnapshot: 'Compartilhar',
      createTemplate: 'Criar template',
      createField: 'Criar campo',
      createValue: 'Criar valor',
      syncTurboStatic: 'Sincronizar Turbo-Static',
      createTag: 'Criar tag',
      createToken: 'Criar token',
      revoke: 'Revogar',
      addRule: 'Adicionar regra',
      publish: 'Publicar',
      addLink: 'Adicionar link',
      createAnnouncement: 'Criar comunicado',
      editDefaults: 'Editar padrões',
      askBeforeChanges: 'Perguntar antes de alterar',
      askPlaceholder: 'Pergunte qualquer coisa ou digite @ para mencionar uma sub-conta...',
      connectStripe: 'Conectar Stripe',
      runAudit: 'Gerar auditoria',
      convertToSubAccount: 'Converter em Sub-Conta',
      vote: 'Votar',
      exportLogs: 'Exportar logs',
    },
  },
  es: {
    phoneSubTabs: {
      phone_numbers: 'Números de Teléfono',
      regulatory_bundles: 'Paquetes Regulatorios',
      messaging: 'Mensajes',
      voice: 'Voz',
      trust_center: 'Trust Center',
      additional_settings: 'Ajustes Adicionales',
    },
    externalTrackingTabs: {
      installation: 'Instalación',
      troubleshoot: 'Diagnóstico',
      settings: 'Ajustes',
    },
    aiSuiteTabs: {
      plans_limits: 'Planes y Límites',
      usage_dashboard: 'Panel de Uso',
      ai_setup: 'Configuración IA',
    },
    snapshotTabs: {
      my_snapshots: 'Mis snapshots',
      imported: 'Importados',
      shared: 'Compartidos',
      templates: 'Plantillas',
    },
    resellingTabs: {
      subscription: 'Suscripción',
      usage: 'Consumo',
      marketplace: 'Marketplace',
    },
    affiliateTabs: {
      promoter_reports: 'Reportes',
      payment_details: 'Datos de Pago',
      payment_history: 'Pagos',
      invoice_history: 'Facturas',
      terms: 'Terminos',
    },
    templateTabs: {
      all: 'Todas las plantillas',
      mine: 'Mis plantillas',
      shared: 'Compartidas',
      marketplace: 'Marketplace',
    },
    labels: {
      saveChanges: 'Guardar cambios',
      createSubAccount: 'Crear Sub-Cuenta',
      switchToSubAccount: 'Entrar a Sub-Cuenta',
      createSnapshot: 'Crear snapshot',
      loadSnapshot: 'Cargar snapshot',
      shareSnapshot: 'Compartir',
      createTemplate: 'Crear plantilla',
      createField: 'Crear campo',
      createValue: 'Crear valor',
      syncTurboStatic: 'Sincronizar Turbo-Static',
      createTag: 'Crear etiqueta',
      createToken: 'Crear token',
      revoke: 'Revocar',
      addRule: 'Agregar regla',
      publish: 'Publicar',
      addLink: 'Agregar enlace',
      createAnnouncement: 'Crear anuncio',
      editDefaults: 'Editar valores',
      askBeforeChanges: 'Preguntar antes de cambiar',
      askPlaceholder: 'Pregunta lo que sea o escribe @ para mencionar una sub-cuenta...',
      connectStripe: 'Conectar Stripe',
      runAudit: 'Ejecutar auditoría',
      convertToSubAccount: 'Convertir en Sub-Cuenta',
      vote: 'Votar',
      exportLogs: 'Exportar logs',
    },
  },
  en: {
    phoneSubTabs: {
      phone_numbers: 'Phone numbers',
      regulatory_bundles: 'Regulatory Bundles',
      messaging: 'Messaging',
      voice: 'Voice',
      trust_center: 'Trust Center',
      additional_settings: 'Additional Settings',
    },
    externalTrackingTabs: {
      installation: 'Installation',
      troubleshoot: 'Troubleshoot',
      settings: 'Settings',
    },
    aiSuiteTabs: {
      plans_limits: 'Plans & Limits',
      usage_dashboard: 'Usage Dashboard',
      ai_setup: 'AI Setup',
    },
    snapshotTabs: {
      my_snapshots: 'My snapshots',
      imported: 'Imported snapshots',
      shared: 'Shared snapshots',
      templates: 'Snapshot templates',
    },
    resellingTabs: {
      subscription: 'Subscription',
      usage: 'Usage',
      marketplace: 'Marketplace',
    },
    affiliateTabs: {
      promoter_reports: 'Promoter Reports',
      payment_details: 'Payment Details',
      payment_history: 'Payment History',
      invoice_history: 'Invoice History',
      terms: 'Terms and Conditions',
    },
    templateTabs: {
      all: 'All templates',
      mine: 'My templates',
      shared: 'Shared with me',
      marketplace: 'Marketplace',
    },
    labels: {
      saveChanges: 'Save changes',
      createSubAccount: 'Create Sub-Account',
      switchToSubAccount: 'Switch to Sub-Account',
      createSnapshot: 'Create snapshot',
      loadSnapshot: 'Load snapshot',
      shareSnapshot: 'Share snapshot',
      createTemplate: 'Create template',
      createField: 'Create field',
      createValue: 'Create value',
      syncTurboStatic: 'Sync Turbo-Static',
      createTag: 'Create tag',
      createToken: 'Create token',
      revoke: 'Revoke',
      addRule: 'Add rule',
      publish: 'Publish',
      addLink: 'Add link',
      createAnnouncement: 'Create announcement',
      editDefaults: 'Edit defaults',
      askBeforeChanges: 'Ask before changes',
      askPlaceholder: 'Ask anything, or type @ to bring in a sub-account',
      connectStripe: 'Connect Stripe',
      runAudit: 'Run audit',
      convertToSubAccount: 'Convert to Sub-Account',
      vote: 'Vote',
      exportLogs: 'Export logs',
    },
  },
};

export function getCrmS12Translations(locale: Locale): CrmS12I18nBundle {
  return CRM_S12_TRANSLATIONS[locale] ?? CRM_S12_TRANSLATIONS.en;
}
