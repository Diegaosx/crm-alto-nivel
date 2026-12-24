import { Locale } from './types';

// ============================================================================
// MARKETING (9 TABS) & SITES (13 TABS + SETTINGS) — S10
// ============================================================================

export type MarketingTabKey =
  | 'social_planner'
  | 'emails'
  | 'snippets'
  | 'countdown_timers'
  | 'trigger_links'
  | 'affiliate_manager'
  | 'brand_boards'
  | 'ad_manager'
  | 'prospecting';

export const MARKETING_TABS: MarketingTabKey[] = [
  'social_planner',
  'emails',
  'snippets',
  'countdown_timers',
  'trigger_links',
  'affiliate_manager',
  'brand_boards',
  'ad_manager',
  'prospecting',
];

export const EMAIL_SUB_TABS = ['statistics', 'campaigns', 'templates'] as const;
export type EmailSubTab = (typeof EMAIL_SUB_TABS)[number];

export const AFFILIATE_SUB_TABS = ['campaigns', 'affiliates', 'payouts', 'media', 'settings'] as const;
export type AffiliateSubTab = (typeof AFFILIATE_SUB_TABS)[number];

export const BRAND_BOARD_TABS = ['design_kit', 'brand_voice'] as const;
export type BrandBoardTab = (typeof BRAND_BOARD_TABS)[number];

export type SitesTabKey =
  | 'funnels'
  | 'websites'
  | 'stores'
  | 'webinars'
  | 'analytics'
  | 'blogs'
  | 'wordpress'
  | 'client_portal'
  | 'forms'
  | 'surveys'
  | 'quizzes'
  | 'chat_widget'
  | 'qr_codes'
  | 'settings';

export const SITES_TABS: SitesTabKey[] = [
  'funnels',
  'websites',
  'stores',
  'webinars',
  'analytics',
  'blogs',
  'wordpress',
  'client_portal',
  'forms',
  'surveys',
  'quizzes',
  'chat_widget',
  'qr_codes',
  'settings',
];

export const FUNNEL_INNER_TABS = [
  'steps',
  'stats',
  'sales',
  'settings',
  'publishing',
  'security',
] as const;
export type FunnelInnerTab = (typeof FUNNEL_INNER_TABS)[number];

export const CHAT_WIDGET_MODES = [
  'all_in_one',
  'sms_email',
  'live_chat',
  'whatsapp',
  'voice_ai',
] as const;
export type ChatWidgetMode = (typeof CHAT_WIDGET_MODES)[number];

export type SocialPlatform =
  | 'instagram'
  | 'facebook'
  | 'linkedin'
  | 'google_business'
  | 'tiktok'
  | 'youtube'
  | 'pinterest';

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  'google_business',
  'facebook',
  'instagram',
  'linkedin',
  'tiktok',
  'youtube',
  'pinterest',
];

export interface CrmSocialAccount {
  id: string;
  locationId: string;
  platform: SocialPlatform;
  handle: string;
  displayName: string;
  status: 'connected' | 'disconnected' | 'error';
  connectedAt: string;
}

// Marketing Entities
export interface CrmSocialPost {
  id: string;
  locationId: string;
  caption: string;
  platforms: SocialPlatform[];
  scheduledFor: string;
  firstComment: string;
  mediaUrl?: string;
  watermarkEnabled: boolean;
  approvalStatus: 'approved' | 'pending' | 'draft';
  status: 'scheduled' | 'published' | 'draft';
  createdAt: string;
}

export interface CrmEmailStats {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  unsubscribed: number;
  spamComplaints: number;
}

export interface CrmEmailCampaign {
  id: string;
  locationId: string;
  name: string;
  subject: string;
  subjectB: string;
  scheduleMode: 'now' | 'scheduled' | 'batch' | 'rss';
  segmentTag: string;
  sentCount: number;
  openRate: number;
  clickRate: number;
  status: 'draft' | 'scheduled' | 'sent';
  createdAt: string;
}

export interface CrmEmailTemplate {
  id: string;
  locationId: string;
  name: string;
  mode: 'visual' | 'html';
  subject: string;
  bodyHtml: string;
  updatedAt: string;
}

export interface CrmMarketingSnippet {
  id: string;
  locationId: string;
  name: string;
  body: string;
  folder: string;
  type: 'text' | 'email';
  updatedAt: string;
}

export interface CrmCountdownTimer {
  id: string;
  locationId: string;
  name: string;
  type: 'fixed' | 'recurring' | 'evergreen';
  endDateOrDuration: string;
  primaryColor: string;
  expiredAction: string;
  embedCode: string;
  createdAt: string;
}

export interface CrmMarketingTriggerLink {
  id: string;
  locationId: string;
  name: string;
  targetUrl: string;
  linkKey: string;
  folder: string;
  clicks: number;
  updatedAt: string;
}

export interface CrmAffiliateCampaign {
  id: string;
  locationId: string;
  name: string;
  funnelOrProduct: string;
  commissionType: 'percent' | 'fixed';
  commissionValue: number;
  subAffiliatePercent: number;
  cookieDays: number;
  status: 'active' | 'paused';
  createdAt: string;
}

export interface CrmAffiliateRecord {
  id: string;
  locationId: string;
  campaignId: string;
  name: string;
  email: string;
  referralCode: string;
  leadsCount: number;
  salesCents: number;
  commissionOwedCents: number;
  status: 'active' | 'pending' | 'blocked';
}

export interface CrmAffiliatePayout {
  id: string;
  locationId: string;
  affiliateId: string;
  affiliateName: string;
  amountCents: number;
  status: 'pending' | 'approved' | 'paid';
  updatedAt: string;
}

export interface CrmBrandBoard {
  locationId: string;
  brandName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  textColor: string;
  backgroundColor: string;
  fontHeading: string;
  fontBody: string;
  logoLightUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  toneOfVoice: string;
  persona: string;
  preferredWords: string[];
  forbiddenWords: string[];
  turboStaticSynced: boolean;
  lastSyncedAt: string | null;
  updatedAt: string;
}

export interface CrmAdCampaign {
  id: string;
  locationId: string;
  platform: 'meta' | 'google';
  name: string;
  objective: 'leads' | 'conversions' | 'traffic';
  dailyBudgetCents: number;
  spendCents: number;
  leadsCount: number;
  roas: number;
  status: 'active' | 'paused' | 'draft';
  createdAt: string;
}

export interface CrmProspectAudit {
  id: string;
  locationId: string;
  businessName: string;
  website: string;
  city: string;
  score: number;
  issues: string[];
  shareSlug: string;
  createdAt: string;
}

// Sites Entities (Turbo-Static backed)
export interface CrmFunnelStepVariant {
  id: string;
  name: string;
  trafficPercent: number;
  views: number;
  optIns: number;
  sales: number;
  isWinner: boolean;
}

export interface CrmFunnelStep {
  id: string;
  name: string;
  path: string;
  kind: 'optin' | 'sales' | 'order' | 'upsell' | 'thankyou';
  variants: CrmFunnelStepVariant[];
}

export interface CrmSiteAsset {
  id: string;
  locationId: string;
  turboSiteId: string;
  siteKind: 'funnel' | 'website' | 'store' | 'webinar';
  name: string;
  folder: string;
  domain: string;
  status: 'draft' | 'published';
  views: number;
  uniqueViews: number;
  optIns: number;
  salesCount: number;
  revenueCents: number;
  headTrackingCode: string;
  bodyTrackingCode: string;
  faviconUrl: string;
  seoTitle: string;
  seoDescription: string;
  steps: CrmFunnelStep[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmBlogPost {
  id: string;
  locationId: string;
  title: string;
  slug: string;
  category: string;
  author: string;
  excerpt: string;
  status: 'draft' | 'scheduled' | 'published';
  publishedAt: string | null;
}

export interface CrmWordpressSite {
  id: string;
  locationId: string;
  domain: string;
  sslStatus: 'active' | 'pending';
  pluginConnected: boolean;
  lastSyncAt: string | null;
}

export interface CrmClientPortalConfig {
  locationId: string;
  domain: string;
  brandName: string;
  primaryColor: string;
  logoUrl: string;
  brandedMobileApp: boolean;
  permissions: {
    courses: boolean;
    communities: boolean;
    affiliates: boolean;
    invoices: boolean;
  };
  updatedAt: string;
}

export interface CrmCaptureAsset {
  id: string;
  locationId: string;
  kind: 'form' | 'survey' | 'quiz';
  name: string;
  turboSiteId: string;
  views: number;
  submissionsCount: number;
  disqualifiedCount: number;
  avgScore: number | null;
  status: 'active' | 'draft';
  updatedAt: string;
}

export interface CrmCaptureSubmission {
  id: string;
  locationId: string;
  assetId: string;
  kind: 'form' | 'survey' | 'quiz';
  contactName: string;
  contactEmail: string;
  score: number | null;
  disqualified: boolean;
  payload: Record<string, string>;
  submittedAt: string;
}

export interface CrmChatWidgetConfig {
  locationId: string;
  mode: ChatWidgetMode;
  brandColor: string;
  greetingMessage: string;
  position: 'bottom_right' | 'bottom_left';
  enabled: boolean;
  embedSnippet: string;
  updatedAt: string;
}

export interface CrmQrCode {
  id: string;
  locationId: string;
  name: string;
  folder: string;
  targetType: 'funnel' | 'website' | 'payment_link' | 'review' | 'form' | 'sms' | 'call' | 'email';
  targetUrl: string;
  shortCode: string;
  fgColor: string;
  scansTotal: number;
  scansUnique: number;
  createdAt: string;
}

export interface CrmCustomDomain {
  id: string;
  locationId: string;
  hostname: string;
  recordType: 'A' | 'CNAME';
  recordTarget: string;
  sslStatus: 'verified' | 'pending';
  connectedAsset: string;
  createdAt: string;
}

export interface CrmUrlRedirect {
  id: string;
  locationId: string;
  sourcePath: string;
  targetUrl: string;
  statusCode: 301 | 302;
  createdAt: string;
}

export interface CrmS10I18nBundle {
  marketingTabs: Record<MarketingTabKey, string>;
  sitesTabs: Record<SitesTabKey, string>;
  funnelInnerTabs: Record<FunnelInnerTab, string>;
  chatWidgetModes: Record<ChatWidgetMode, string>;
  marketing: {
    title: string;
    newPost: string;
    newCampaign: string;
    newTemplate: string;
    newSnippet: string;
    newTimer: string;
    newLink: string;
    syncBrandBoard: string;
    syncedBadge: string;
    localBadge: string;
    designKit: string;
    brandVoice: string;
    runAudit: string;
    shareReport: string;
  };
  sites: {
    newFunnel: string;
    newWebsite: string;
    newStore: string;
    newWebinar: string;
    openBuilder: string;
    declareWinner: string;
    addStep: string;
    publish: string;
    published: string;
    draft: string;
    importCsv: string;
    exportCsv: string;
    addDomain: string;
    verifyDns: string;
    addRedirect: string;
    embedActive: string;
    closeBuilder: string;
  };
  common: {
    save: string;
    cancel: string;
    delete: string;
    search: string;
    actions: string;
    status: string;
  };
}

export const CRM_S10_TRANSLATIONS: Record<Locale, CrmS10I18nBundle> = {
  'pt-BR': {
    marketingTabs: {
      social_planner: 'Social Planner',
      emails: 'Emails',
      snippets: 'Snippets',
      countdown_timers: 'Countdown Timers',
      trigger_links: 'Trigger Links',
      affiliate_manager: 'Affiliate Manager',
      brand_boards: 'Brand Boards',
      ad_manager: 'Ad Manager',
      prospecting: 'Prospecting',
    },
    sitesTabs: {
      funnels: 'Funnels',
      websites: 'Websites',
      stores: 'Stores',
      webinars: 'Webinars',
      analytics: 'Analytics',
      blogs: 'Blogs',
      wordpress: 'WordPress',
      client_portal: 'Client Portal',
      forms: 'Forms',
      surveys: 'Surveys',
      quizzes: 'Quizzes',
      chat_widget: 'Chat Widget',
      qr_codes: 'Códigos QR',
      settings: 'Configurações',
    },
    funnelInnerTabs: {
      steps: 'Etapas',
      stats: 'Estatísticas',
      sales: 'Vendas',
      settings: 'Configurações',
      publishing: 'Publicação',
      security: 'Segurança',
    },
    chatWidgetModes: {
      all_in_one: 'All-in-One',
      sms_email: 'SMS / Email',
      live_chat: 'Live Chat',
      whatsapp: 'WhatsApp',
      voice_ai: 'Voice AI',
    },
    marketing: {
      title: 'Marketing',
      newPost: '+ Novo Post',
      newCampaign: '+ Nova Campanha',
      newTemplate: '+ Novo Template',
      newSnippet: '+ Novo Snippet',
      newTimer: '+ Novo Timer',
      newLink: '+ Adicionar Link',
      syncBrandBoard: 'Sincronizar com Turbo-Static',
      syncedBadge: 'Sincronizado Turbo-Static',
      localBadge: 'Salvo Localmente',
      designKit: 'Design Kit',
      brandVoice: 'Brand Voice',
      runAudit: 'Gerar Auditoria',
      shareReport: 'Copiar Link',
    },
    sites: {
      newFunnel: '+ Novo Funil',
      newWebsite: '+ Novo Site',
      newStore: '+ Nova Loja',
      newWebinar: '+ Novo Webinar',
      openBuilder: 'Editar no Builder',
      declareWinner: 'Declarar Vencedora',
      addStep: '+ Nova Etapa',
      publish: 'Publicar',
      published: 'Publicado',
      draft: 'Rascunho',
      importCsv: 'Importar CSV em Massa',
      exportCsv: 'Exportar CSV',
      addDomain: '+ Adicionar Domínio',
      verifyDns: 'Verificar DNS',
      addRedirect: '+ Adicionar Redirect',
      embedActive: 'Turbo-Static Visual Builder (SSO ?embed=crm)',
      closeBuilder: 'Fechar Builder',
    },
    common: {
      save: 'Salvar',
      cancel: 'Cancelar',
      delete: 'Excluir',
      search: 'Buscar...',
      actions: 'Ações',
      status: 'Status',
    },
  },
  es: {
    marketingTabs: {
      social_planner: 'Social Planner',
      emails: 'Emails',
      snippets: 'Snippets',
      countdown_timers: 'Countdown Timers',
      trigger_links: 'Trigger Links',
      affiliate_manager: 'Affiliate Manager',
      brand_boards: 'Brand Boards',
      ad_manager: 'Ad Manager',
      prospecting: 'Prospecting',
    },
    sitesTabs: {
      funnels: 'Funnels',
      websites: 'Websites',
      stores: 'Stores',
      webinars: 'Webinars',
      analytics: 'Analytics',
      blogs: 'Blogs',
      wordpress: 'WordPress',
      client_portal: 'Client Portal',
      forms: 'Forms',
      surveys: 'Surveys',
      quizzes: 'Quizzes',
      chat_widget: 'Chat Widget',
      qr_codes: 'Códigos QR',
      settings: 'Configuración',
    },
    funnelInnerTabs: {
      steps: 'Etapas',
      stats: 'Estadísticas',
      sales: 'Ventas',
      settings: 'Configuración',
      publishing: 'Publicación',
      security: 'Seguridad',
    },
    chatWidgetModes: {
      all_in_one: 'All-in-One',
      sms_email: 'SMS / Email',
      live_chat: 'Live Chat',
      whatsapp: 'WhatsApp',
      voice_ai: 'Voice AI',
    },
    marketing: {
      title: 'Marketing',
      newPost: '+ Nuevo Post',
      newCampaign: '+ Nueva Campaña',
      newTemplate: '+ Nueva Plantilla',
      newSnippet: '+ Nuevo Snippet',
      newTimer: '+ Nuevo Timer',
      newLink: '+ Agregar Enlace',
      syncBrandBoard: 'Sincronizar con Turbo-Static',
      syncedBadge: 'Sincronizado Turbo-Static',
      localBadge: 'Guardado Localmente',
      designKit: 'Design Kit',
      brandVoice: 'Brand Voice',
      runAudit: 'Generar Auditoría',
      shareReport: 'Copiar Enlace',
    },
    sites: {
      newFunnel: '+ Nuevo Embudo',
      newWebsite: '+ Nuevo Sitio',
      newStore: '+ Nueva Tienda',
      newWebinar: '+ Nuevo Webinar',
      openBuilder: 'Editar en Builder',
      declareWinner: 'Declarar Ganadora',
      addStep: '+ Nuevo Paso',
      publish: 'Publicar',
      published: 'Publicado',
      draft: 'Borrador',
      importCsv: 'Importar CSV Masivo',
      exportCsv: 'Exportar CSV',
      addDomain: '+ Agregar Dominio',
      verifyDns: 'Verificar DNS',
      addRedirect: '+ Agregar Redirect',
      embedActive: 'Turbo-Static Visual Builder (SSO ?embed=crm)',
      closeBuilder: 'Cerrar Builder',
    },
    common: {
      save: 'Guardar',
      cancel: 'Cancelar',
      delete: 'Eliminar',
      search: 'Buscar...',
      actions: 'Acciones',
      status: 'Estado',
    },
  },
  en: {
    marketingTabs: {
      social_planner: 'Social Planner',
      emails: 'Emails',
      snippets: 'Snippets',
      countdown_timers: 'Countdown Timers',
      trigger_links: 'Trigger Links',
      affiliate_manager: 'Affiliate Manager',
      brand_boards: 'Brand Boards',
      ad_manager: 'Ad Manager',
      prospecting: 'Prospecting',
    },
    sitesTabs: {
      funnels: 'Funnels',
      websites: 'Websites',
      stores: 'Stores',
      webinars: 'Webinars',
      analytics: 'Analytics',
      blogs: 'Blogs',
      wordpress: 'WordPress',
      client_portal: 'Client Portal',
      forms: 'Forms',
      surveys: 'Surveys',
      quizzes: 'Quizzes',
      chat_widget: 'Chat Widget',
      qr_codes: 'QR Codes',
      settings: 'Settings',
    },
    funnelInnerTabs: {
      steps: 'Steps',
      stats: 'Stats',
      sales: 'Sales',
      settings: 'Settings',
      publishing: 'Publishing',
      security: 'Security',
    },
    chatWidgetModes: {
      all_in_one: 'All-in-One',
      sms_email: 'SMS / Email',
      live_chat: 'Live Chat',
      whatsapp: 'WhatsApp',
      voice_ai: 'Voice AI',
    },
    marketing: {
      title: 'Marketing',
      newPost: '+ New Post',
      newCampaign: '+ New Campaign',
      newTemplate: '+ New Template',
      newSnippet: '+ New Snippet',
      newTimer: '+ New Timer',
      newLink: '+ Add Link',
      syncBrandBoard: 'Sync with Turbo-Static',
      syncedBadge: 'Turbo-Static Synced',
      localBadge: 'Saved Locally',
      designKit: 'Design Kit',
      brandVoice: 'Brand Voice',
      runAudit: 'Generate Audit',
      shareReport: 'Copy Link',
    },
    sites: {
      newFunnel: '+ New Funnel',
      newWebsite: '+ New Website',
      newStore: '+ New Store',
      newWebinar: '+ New Webinar',
      openBuilder: 'Edit in Builder',
      declareWinner: 'Declare Winner',
      addStep: '+ Add Step',
      publish: 'Publish',
      published: 'Published',
      draft: 'Draft',
      importCsv: 'Bulk CSV Import',
      exportCsv: 'Export CSV',
      addDomain: '+ Add Domain',
      verifyDns: 'Verify DNS',
      addRedirect: '+ Add Redirect',
      embedActive: 'Turbo-Static Visual Builder (SSO ?embed=crm)',
      closeBuilder: 'Close Builder',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      search: 'Search...',
      actions: 'Actions',
      status: 'Status',
    },
  },
};

export function getCrmS10Translations(locale: string | undefined): CrmS10I18nBundle {
  if (locale === 'es' || locale === 'en' || locale === 'pt-BR') {
    return CRM_S10_TRANSLATIONS[locale];
  }
  const lower = String(locale || '').toLowerCase();
  if (lower.startsWith('es')) return CRM_S10_TRANSLATIONS.es;
  if (lower.startsWith('en')) return CRM_S10_TRANSLATIONS.en;
  return CRM_S10_TRANSLATIONS['pt-BR'];
}
