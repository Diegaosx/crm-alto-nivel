import { Locale } from './types';

// ============================================================================
// S11: MEMBERSHIPS, MEDIA STORAGE, REPUTATION, REPORTING & APP MARKETPLACE
// ============================================================================

export const MEMBERSHIPS_TABS = [
  'client_portal',
  'courses',
  'communities',
  'credentials',
  'gokollab',
] as const;
export type MembershipsTabKey = (typeof MEMBERSHIPS_TABS)[number];

export const COURSES_SUB_TABS = [
  'dashboard',
  'products',
  'offers',
  'analytics',
  'settings',
] as const;
export type CoursesSubTabKey = (typeof COURSES_SUB_TABS)[number];

export const REPUTATION_TABS = [
  'overview',
  'requests',
  'reviews',
  'video_testimonials',
  'widgets',
  'listings',
  'gbp_optimization',
  'settings',
] as const;
export type ReputationTabKey = (typeof REPUTATION_TABS)[number];

export const REPUTATION_SETTINGS_SUB_TABS = [
  'reviews_ai',
  'review_link',
  'sms_requests',
  'email_requests',
  'whatsapp_requests',
  'reviews_qr',
  'spam_reviews',
  'reviews_in_conversations',
  'integrations',
] as const;
export type ReputationSettingsSubTabKey = (typeof REPUTATION_SETTINGS_SUB_TABS)[number];

export const REPUTATION_WIDGET_LAYOUTS = [
  'list',
  'masonry',
  'grid',
  'legacy_slider',
  'floating_badge',
] as const;
export type ReputationWidgetLayout = (typeof REPUTATION_WIDGET_LAYOUTS)[number];

export const REPORTING_TABS = [
  'custom_reports',
  'google_ads',
  'facebook_ads',
  'attribution',
  'call_report',
  'appointment_report',
  'local_audit',
] as const;
export type ReportingTabKey = (typeof REPORTING_TABS)[number];

export const ATTRIBUTION_EVENT_COLUMNS = [
  'eventType',
  'source',
  'contact',
  'campaign',
  'utmMedium',
  'utmContent',
  'utmSource',
  'utmTerm',
  'referrer',
  'urlLink',
  'createdAt',
] as const;
export type AttributionEventColumn = (typeof ATTRIBUTION_EVENT_COLUMNS)[number];

export const MARKETPLACE_TABS = [
  'all_apps',
  'installed',
  'reselling',
  'ai_agents',
  'earnings',
  'tickets',
  'templates',
] as const;
export type MarketplaceTabKey = (typeof MARKETPLACE_TABS)[number];

export const MARKETPLACE_FILTER_GROUPS = [
  'collections',
  'categories',
  'appContains',
  'businessNiche',
  'builtBy',
  'pricing',
  'whoCanInstall',
] as const;
export type MarketplaceFilterGroup = (typeof MARKETPLACE_FILTER_GROUPS)[number];

// ---- Memberships ----
export interface CrmPortalState {
  locationId: string;
  portalUrl: string;
  customDomain: string;
  brandName: string;
  primaryColor: string;
  invitedCount: number;
  usersCount: number;
  lastMagicLink: string | null;
  mobileAppEnabled: boolean;
  updatedAt: string;
}

export interface CrmCourseProduct {
  id: string;
  locationId: string;
  title: string;
  theme: 'classic' | 'neo' | 'marathon';
  modulesCount: number;
  lessonsCount: number;
  studentsCount: number;
  completionRate: number;
  revenueCents: number;
  isSample: boolean;
  status: 'published' | 'draft';
  updatedAt: string;
}

export interface CrmCourseOffer {
  id: string;
  locationId: string;
  title: string;
  courseId: string;
  priceCents: number;
  billingType: 'one_time' | 'recurring' | 'free';
  upsellEnabled: boolean;
  checkoutsCount: number;
  status: 'active' | 'draft';
}

export interface CrmCourseDashboardKpis {
  revenueGeneratedCents: number;
  totalCheckouts: number;
  upsellConversions: number;
  aovCents: number;
  aovPerUserCents: number;
  highestOrderValueCents: number;
  funnelStages: Array<{ label: string; count: number; percent: number }>;
  hasSampleData: boolean;
}

export interface CrmCommunityGroup {
  id: string;
  locationId: string;
  name: string;
  privacy: 'private' | 'public' | 'paid';
  membersCount: number;
  postsCount: number;
  channels: string[];
  leaderboard: Array<{ memberName: string; points: number; level: number }>;
  createdAt: string;
}

export interface CrmCredentialRecord {
  id: string;
  locationId: string;
  kind: 'certificate' | 'badge';
  title: string;
  recipientName: string;
  recipientEmail: string;
  courseTitle: string;
  verificationCode: string;
  issuedAt: string;
}

export interface CrmGokollabListing {
  id: string;
  locationId: string;
  title: string;
  category: string;
  type: 'course' | 'community';
  priceLabel: string;
  listed: boolean;
  subscribers: number;
}

// ---- Media Storage ----
export type MediaFileKind = 'image' | 'video' | 'audio' | 'document';

export interface CrmMediaFolder {
  id: string;
  locationId: string;
  name: string;
  parentId: string | null;
  createdAt: string;
}

export interface CrmMediaAsset {
  id: string;
  locationId: string;
  folderId: string | null;
  name: string;
  mimeType: string;
  kind: MediaFileKind;
  sizeBytes: number;
  cdnUrl: string;
  trashed: boolean;
  createdAt: string;
}

export interface CrmMediaQuota {
  usedBytes: number;
  limitBytes: number;
  fileCount: number;
}

// ---- Reputation ----
export interface CrmReputationChecklistItem {
  key: string;
  label: string;
  completed: boolean;
  targetTab: ReputationTabKey;
}

export interface CrmReviewRequest {
  id: string;
  locationId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  channel: 'sms' | 'email' | 'whatsapp';
  status: 'sent' | 'opened' | 'clicked' | 'reviewed' | 'failed';
  sentAt: string;
}

export interface CrmReviewItem {
  id: string;
  locationId: string;
  authorName: string;
  source: 'google' | 'facebook' | 'manual';
  rating: number;
  comment: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  replyText: string | null;
  repliedAt: string | null;
  flaggedSpam: boolean;
  createdAt: string;
}

export interface CrmVideoTestimonial {
  id: string;
  locationId: string;
  title: string;
  submitterName: string;
  shareSlug: string;
  durationSec: number;
  status: 'pending' | 'approved' | 'rejected';
  embedUrl: string;
  createdAt: string;
}

export interface CrmReviewWidget {
  id: string;
  locationId: string;
  name: string;
  layout: ReputationWidgetLayout;
  minRating: number;
  accentColor: string;
  embedSnippet: string;
  updatedAt: string;
}

export interface CrmListingItem {
  id: string;
  locationId: string;
  directory: string;
  napStatus: 'synced' | 'mismatch' | 'pending';
  profileUrl: string;
  lastCheckedAt: string;
}

export interface CrmGbpChecklistItem {
  id: string;
  title: string;
  category: string;
  completed: boolean;
}

export interface CrmReviewAiAgent {
  id: string;
  name: string;
  reviewType: 'all' | 'positive' | 'negative';
  reviewSource: 'all' | 'google' | 'facebook';
  tone: string;
  responsesCount: number;
  updatedAt: string;
}

export interface CrmReputationSettings {
  locationId: string;
  aiMode: 'auto' | 'suggestive' | 'off';
  waitTimeMinutes: number;
  dripModeEnabled: boolean;
  aiAgents: CrmReviewAiAgent[];
  reviewLink: string;
  smsTemplate: string;
  emailSubject: string;
  emailBody: string;
  whatsappTemplate: string;
  qrShortCode: string;
  mirrorInConversations: boolean;
  googleConnected: boolean;
  facebookConnected: boolean;
  updatedAt: string;
}

// ---- Reporting ----
export interface CrmCustomReport {
  id: string;
  locationId: string;
  name: string;
  schedule: 'none' | 'daily' | 'weekly' | 'monthly';
  widgetsCount: number;
  lastSentAt: string | null;
  createdAt: string;
}

export interface CrmAdsReportMetrics {
  platform: 'google' | 'meta';
  impressions: number;
  clicks: number;
  conversions: number;
  spendCents: number;
  cpcCents: number;
  ctr: number;
  cplCents: number;
  roas: number;
  rows: Array<{
    name: string;
    group: string;
    impressions: number;
    clicks: number;
    conversions: number;
    spendCents: number;
    roas: number;
  }>;
}

export interface CrmAttributionEvent {
  id: string;
  locationId: string;
  eventType: string;
  source: string;
  contact: string;
  campaign: string;
  utmMedium: string;
  utmContent: string;
  utmSource: string;
  utmTerm: string;
  referrer: string;
  urlLink: string;
  revenueCents: number;
  attributionModel: 'first' | 'last';
  createdAt: string;
}

export interface CrmCallReportRow {
  id: string;
  agentName: string;
  direction: 'incoming' | 'outgoing';
  status: 'answered' | 'missed';
  firstTimeCaller: boolean;
  durationSec: number;
  trackingNumber: string;
  createdAt: string;
}

export interface CrmAppointmentReportRow {
  id: string;
  calendarName: string;
  ownerName: string;
  booked: number;
  confirmed: number;
  showed: number;
  noShow: number;
  cancelled: number;
}

// ---- App Marketplace ----
export interface CrmMarketplaceApp {
  id: string;
  slug: string;
  name: string;
  developer: string;
  category: string;
  collection: string;
  niche: string;
  pricing: 'free' | 'paid';
  monthlyPriceCents: number;
  whiteLabel: boolean;
  rating: number;
  installsCount: number;
  scopes: string[];
  description: string;
  appType: 'app' | 'ai_agent' | 'template';
  builtBy: 'official' | 'partner';
  whoCanInstall: 'agency' | 'sub_account' | 'both';
}

export interface CrmInstalledApp {
  appId: string;
  locationId: string;
  appName: string;
  scopes: string[];
  codeChallenge: string;
  installedAt: string;
  resellMarkupPercent: number;
  status: 'active' | 'revoked';
}

export interface CrmMarketplaceTicket {
  id: string;
  locationId: string;
  appName: string;
  subject: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

// ---- i18n Bundle ----
export interface CrmS11I18nBundle {
  membershipsTabs: Record<MembershipsTabKey, string>;
  coursesSubTabs: Record<CoursesSubTabKey, string>;
  reputationTabs: Record<ReputationTabKey, string>;
  reputationSettingsTabs: Record<ReputationSettingsSubTabKey, string>;
  reportingTabs: Record<ReportingTabKey, string>;
  marketplaceTabs: Record<MarketplaceTabKey, string>;
  marketplaceFilters: Record<MarketplaceFilterGroup, string>;
  labels: {
    generateMagicLink: string;
    invitePortal: string;
    sendLoginEmail: string;
    createCourse: string;
    clearSampleData: string;
    newGroup: string;
    issueCertificate: string;
    uploadFile: string;
    newFolder: string;
    trash: string;
    restore: string;
    getLink: string;
    sendReviewRequest: string;
    aiSummary: string;
    createStarterAgents: string;
    firstAttribution: string;
    lastAttribution: string;
    exportCsv: string;
    installApp: string;
    uninstallApp: string;
    searchApps: string;
    save: string;
  };
}

export const CRM_S11_TRANSLATIONS: Record<Locale, CrmS11I18nBundle> = {
  'pt-BR': {
    membershipsTabs: {
      client_portal: 'Client Portal',
      courses: 'Cursos',
      communities: 'Comunidades',
      credentials: 'Credenciais',
      gokollab: 'Gokollab Marketplace',
    },
    coursesSubTabs: {
      dashboard: 'Painel',
      products: 'Produtos',
      offers: 'Ofertas',
      analytics: 'Análises',
      settings: 'Configurações',
    },
    reputationTabs: {
      overview: 'Visão Geral',
      requests: 'Solicitações',
      reviews: 'Avaliações',
      video_testimonials: 'Depoimentos em Vídeo',
      widgets: 'Widgets',
      listings: 'Listagens',
      gbp_optimization: 'Otimização GBP',
      settings: 'Configurações',
    },
    reputationSettingsTabs: {
      reviews_ai: 'IA de Avaliações',
      review_link: 'Link de Avaliação',
      sms_requests: 'Solicitações SMS',
      email_requests: 'Solicitações Email',
      whatsapp_requests: 'Solicitações WhatsApp',
      reviews_qr: 'QR de Avaliações',
      spam_reviews: 'Avaliações Spam',
      reviews_in_conversations: 'Em Conversas',
      integrations: 'Integrações',
    },
    reportingTabs: {
      custom_reports: 'Relatórios Customizados',
      google_ads: 'Google Ads',
      facebook_ads: 'Meta Ads',
      attribution: 'Atribuição',
      call_report: 'Chamadas',
      appointment_report: 'Agendamentos',
      local_audit: 'Auditoria Local',
    },
    marketplaceTabs: {
      all_apps: 'Todos os Apps',
      installed: 'Apps Instalados',
      reselling: 'Revenda de Apps',
      ai_agents: 'Agentes IA',
      earnings: 'Ganhos',
      tickets: 'Chamados',
      templates: 'Modelos',
    },
    marketplaceFilters: {
      collections: 'Coleções',
      categories: 'Categorias',
      appContains: 'Contém',
      businessNiche: 'Nicho',
      builtBy: 'Desenvolvido por',
      pricing: 'Preço',
      whoCanInstall: 'Quem pode instalar',
    },
    labels: {
      generateMagicLink: 'Gerar link mágico',
      invitePortal: 'Convidar para portal',
      sendLoginEmail: 'Enviar email de acesso',
      createCourse: 'Criar curso',
      clearSampleData: 'Limpar dados exemplo',
      newGroup: 'Novo grupo',
      issueCertificate: 'Emitir certificado',
      uploadFile: 'Enviar arquivo',
      newFolder: 'Nova pasta',
      trash: 'Lixeira',
      restore: 'Restaurar',
      getLink: 'Copiar link',
      sendReviewRequest: 'Solicitar avaliação',
      aiSummary: 'Resumo IA',
      createStarterAgents: 'Criar agentes iniciais',
      firstAttribution: 'Primeira atribuição',
      lastAttribution: 'Última atribuição',
      exportCsv: 'Exportar CSV',
      installApp: 'Instalar app',
      uninstallApp: 'Remover',
      searchApps: 'Buscar apps...',
      save: 'Salvar',
    },
  },
  es: {
    membershipsTabs: {
      client_portal: 'Portal del Cliente',
      courses: 'Cursos',
      communities: 'Comunidades',
      credentials: 'Credenciales',
      gokollab: 'Gokollab Marketplace',
    },
    coursesSubTabs: {
      dashboard: 'Panel',
      products: 'Productos',
      offers: 'Ofertas',
      analytics: 'Analítica',
      settings: 'Ajustes',
    },
    reputationTabs: {
      overview: 'Resumen',
      requests: 'Solicitudes',
      reviews: 'Reseñas',
      video_testimonials: 'Testimonios en Video',
      widgets: 'Widgets',
      listings: 'Listados',
      gbp_optimization: 'Optimización GBP',
      settings: 'Ajustes',
    },
    reputationSettingsTabs: {
      reviews_ai: 'IA de Reseñas',
      review_link: 'Enlace de Reseña',
      sms_requests: 'Solicitudes SMS',
      email_requests: 'Solicitudes Email',
      whatsapp_requests: 'Solicitudes WhatsApp',
      reviews_qr: 'QR de Reseñas',
      spam_reviews: 'Reseñas Spam',
      reviews_in_conversations: 'En Conversaciones',
      integrations: 'Integraciones',
    },
    reportingTabs: {
      custom_reports: 'Reportes Personalizados',
      google_ads: 'Google Ads',
      facebook_ads: 'Meta Ads',
      attribution: 'Atribución',
      call_report: 'Llamadas',
      appointment_report: 'Citas',
      local_audit: 'Auditoría Local',
    },
    marketplaceTabs: {
      all_apps: 'Todas las Apps',
      installed: 'Instaladas',
      reselling: 'Reventa',
      ai_agents: 'Agentes IA',
      earnings: 'Ingresos',
      tickets: 'Soporte',
      templates: 'Plantillas',
    },
    marketplaceFilters: {
      collections: 'Colecciones',
      categories: 'Categorías',
      appContains: 'Contiene',
      businessNiche: 'Nicho',
      builtBy: 'Creado por',
      pricing: 'Precio',
      whoCanInstall: 'Quién puede instalar',
    },
    labels: {
      generateMagicLink: 'Generar enlace mágico',
      invitePortal: 'Invitar al portal',
      sendLoginEmail: 'Enviar correo de acceso',
      createCourse: 'Crear curso',
      clearSampleData: 'Limpiar datos ejemplo',
      newGroup: 'Nuevo grupo',
      issueCertificate: 'Emitir certificado',
      uploadFile: 'Subir archivo',
      newFolder: 'Nueva carpeta',
      trash: 'Papelera',
      restore: 'Restaurar',
      getLink: 'Copiar enlace',
      sendReviewRequest: 'Solicitar reseña',
      aiSummary: 'Resumen IA',
      createStarterAgents: 'Crear agentes iniciales',
      firstAttribution: 'Primera atribución',
      lastAttribution: 'Última atribución',
      exportCsv: 'Exportar CSV',
      installApp: 'Instalar app',
      uninstallApp: 'Desinstalar',
      searchApps: 'Buscar apps...',
      save: 'Guardar',
    },
  },
  en: {
    membershipsTabs: {
      client_portal: 'Client Portal',
      courses: 'Courses',
      communities: 'Communities',
      credentials: 'Credentials',
      gokollab: 'Gokollab Marketplace',
    },
    coursesSubTabs: {
      dashboard: 'Dashboard',
      products: 'Products',
      offers: 'Offers',
      analytics: 'Analytics',
      settings: 'Settings',
    },
    reputationTabs: {
      overview: 'Overview',
      requests: 'Requests',
      reviews: 'Reviews',
      video_testimonials: 'Video Testimonials',
      widgets: 'Widgets',
      listings: 'Listings',
      gbp_optimization: 'GBP Optimization',
      settings: 'Settings',
    },
    reputationSettingsTabs: {
      reviews_ai: 'Reviews AI',
      review_link: 'Review Link',
      sms_requests: 'SMS Requests',
      email_requests: 'Email Requests',
      whatsapp_requests: 'WhatsApp Requests',
      reviews_qr: 'Reviews QR',
      spam_reviews: 'Spam Reviews',
      reviews_in_conversations: 'Reviews in Conversations',
      integrations: 'Integrations',
    },
    reportingTabs: {
      custom_reports: 'Custom reports',
      google_ads: 'Google Ads report',
      facebook_ads: 'Meta Ads report',
      attribution: 'Attribution report',
      call_report: 'Call report',
      appointment_report: 'Appointment report',
      local_audit: 'Local Marketing Audit',
    },
    marketplaceTabs: {
      all_apps: 'All Apps',
      installed: 'Installed Apps',
      reselling: 'App Reselling',
      ai_agents: 'AI Agents',
      earnings: 'Earnings',
      tickets: 'Support Tickets',
      templates: 'Templates',
    },
    marketplaceFilters: {
      collections: 'Collections',
      categories: 'Categories',
      appContains: 'App Contains',
      businessNiche: 'Business Niche',
      builtBy: 'Built By',
      pricing: 'Pricing',
      whoCanInstall: 'Who can install?',
    },
    labels: {
      generateMagicLink: 'Generate magic link',
      invitePortal: 'Invite to client portal',
      sendLoginEmail: 'Send login email',
      createCourse: 'Create Course',
      clearSampleData: 'Clear Sample Data',
      newGroup: 'New Group',
      issueCertificate: 'Issue Certificate',
      uploadFile: 'Upload file',
      newFolder: 'New Folder',
      trash: 'Trash',
      restore: 'Restore',
      getLink: 'Get Link',
      sendReviewRequest: 'Send Review Request',
      aiSummary: 'AI Summary',
      createStarterAgents: 'Create Starter Agents',
      firstAttribution: 'First attribution',
      lastAttribution: 'Last attribution',
      exportCsv: 'Export CSV',
      installApp: 'Install App',
      uninstallApp: 'Revoke',
      searchApps: 'Search Apps...',
      save: 'Save',
    },
  },
};

export function getCrmS11Translations(locale: Locale): CrmS11I18nBundle {
  return CRM_S11_TRANSLATIONS[locale] ?? CRM_S11_TRANSLATIONS.en;
}
