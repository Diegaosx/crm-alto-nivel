import { CrmAgencyModuleKey, CrmModuleKey, Locale } from './types';

export type ShellViewMode =
  | 'sub_account'
  | 'sub_account_settings'
  | 'agency'
  | 'agency_settings';

export type SubAccountSettingsKey =
  | 'business_profile'
  | 'my_profile'
  | 'billing'
  | 'users'
  | 'opportunities_pipelines'
  | 'calendars'
  | 'email_services'
  | 'phone_system'
  | 'whatsapp'
  | 'objects'
  | 'custom_fields'
  | 'custom_values'
  | 'import_data'
  | 'manage_scoring'
  | 'domains_redirects'
  | 'external_tracking'
  | 'integrations'
  | 'private_integrations'
  | 'tags'
  | 'labs'
  | 'audit_logs'
  | 'brand_boards'
  | 'ai_engine';

export type AgencySettingsKey =
  | 'my_profile'
  | 'company'
  | 'team'
  | 'billing'
  | 'stripe'
  | 'reselling'
  | 'compliance'
  | 'phone_integration'
  | 'email_services'
  | 'system_emails'
  | 'announcements'
  | 'custom_menu_links'
  | 'affiliate'
  | 'api_keys'
  | 'private_integrations'
  | 'audit_logs'
  | 'security'
  | 'labs'
  | 'media_storage_usage'
  | 'workflow_settings'
  | 'reviews_in_conversation'
  | 'ai_engine';

export type QuickActionKey =
  | 'add_contact'
  | 'book_appointment'
  | 'book_service_appointment'
  | 'book_rental_appointment'
  | 'send_review_request'
  | 'create_opportunity';

export interface SubNavDropdownItem {
  key: string;
  labelKey: string;
  fallbackLabel: string;
  path: string;
}

export interface SubNavTabDef {
  key: string;
  labelKey: string;
  fallbackLabel: string;
  path: string;
  isSettingsGear?: boolean;
  showSettingsIcon?: boolean;
  badge?: 'new' | 'beta';
  dropdown?: SubNavDropdownItem[];
}

export interface SubAccountModuleNavDef {
  key: CrmModuleKey;
  path: string;
  group: 'top' | 'core' | 'footer';
  badge?: 'beta' | 'new';
  iconName: string;
  tabs: SubNavTabDef[];
}

export interface AgencyModuleNavDef {
  key: CrmAgencyModuleKey;
  path: string;
  badge?: 'new' | 'beta';
  iconName: string;
  tabs: SubNavTabDef[];
}

export interface SettingsNavItemDef<K extends string> {
  key: K;
  group: 'my_business' | 'business_services' | 'other_settings' | 'agency_core';
  path: string;
  iconName: string;
  badge?: 'new';
  adminOnly?: boolean;
  koreView?: 'dashboard' | 'workspace' | 'users' | 'settings' | 'profile' | 'ai_engine';
}

export const SUB_ACCOUNT_NAV_MODULES: SubAccountModuleNavDef[] = [
  {
    key: 'launchpad',
    path: '/ask-ai',
    group: 'top',
    iconName: 'sparkles',
    tabs: [],
  },
  {
    key: 'dashboard',
    path: '/dashboard',
    group: 'top',
    iconName: 'layout-dashboard',
    tabs: [],
  },
  {
    key: 'conversations',
    path: '/conversations/conversations',
    group: 'top',
    iconName: 'message-square',
    tabs: [
      { key: 'inbox', labelKey: 'conversations', fallbackLabel: 'Conversations', path: '/conversations/conversations' },
      { key: 'manual_actions', labelKey: 'manualActions', fallbackLabel: 'Manual Actions', path: '/conversations/manual_actions' },
      { key: 'snippets', labelKey: 'snippets', fallbackLabel: 'Snippets', path: '/conversations/templates' },
      { key: 'trigger_links', labelKey: 'triggerLinks', fallbackLabel: 'Trigger Links', path: '/conversations/trigger-links' },
      { key: 'analytics', labelKey: 'analytics', fallbackLabel: 'Analytics', path: '/conversations/analytics' },
      { key: 'settings', labelKey: 'settings', fallbackLabel: 'Settings', path: '/conversations/settings', isSettingsGear: true },
    ],
  },
  {
    key: 'calendars',
    path: '/calendars/view',
    group: 'top',
    iconName: 'calendar-days',
    tabs: [
      { key: 'view', labelKey: 'calendarView', fallbackLabel: 'Calendar view', path: '/calendars/view' },
      { key: 'appointments', labelKey: 'appointmentListView', fallbackLabel: 'Appointment list view', path: '/calendars/appointments' },
      { key: 'settings', labelKey: 'calendarSettings', fallbackLabel: 'Calendar settings', path: '/settings/calendars', showSettingsIcon: true },
    ],
  },
  {
    key: 'contacts',
    path: '/contacts/smart_list/All',
    group: 'top',
    iconName: 'users',
    tabs: [
      { key: 'smart_lists', labelKey: 'smartLists', fallbackLabel: 'Smart Lists', path: '/contacts/smart_list/All' },
      { key: 'bulk_actions', labelKey: 'bulkActions', fallbackLabel: 'Bulk Actions', path: '/contacts/bulk/actions' },
      { key: 'restore', labelKey: 'restore', fallbackLabel: 'Restore', path: '/contacts/restore' },
      { key: 'tasks', labelKey: 'tasks', fallbackLabel: 'Tasks', path: '/tasks' },
      { key: 'companies', labelKey: 'companies', fallbackLabel: 'Companies', path: '/businesses/list' },
      { key: 'manage_fields', labelKey: 'customFields', fallbackLabel: 'Custom Fields', path: '/settings/fields' },
    ],
  },
  {
    key: 'opportunities',
    path: '/opportunities/list',
    group: 'top',
    iconName: 'kanban',
    tabs: [
      { key: 'opportunities', labelKey: 'opportunities', fallbackLabel: 'Opportunities', path: '/opportunities/list' },
      { key: 'forecast', labelKey: 'forecast', fallbackLabel: 'Forecast', path: '/opportunities/forecast' },
      { key: 'pipelines', labelKey: 'pipelines', fallbackLabel: 'Pipelines', path: '/opportunities/pipeline' },
      { key: 'bulk_actions', labelKey: 'bulkActions', fallbackLabel: 'Bulk Actions', path: '/opportunities/bulk-actions' },
    ],
  },
  {
    key: 'payments',
    path: '/payments/invoices',
    group: 'top',
    iconName: 'credit-card',
    tabs: [
      {
        key: 'invoices',
        labelKey: 'invoicesEstimates',
        fallbackLabel: 'Invoices & Estimates',
        path: '/payments/invoices',
        dropdown: [
          { key: 'all_invoices', labelKey: 'allInvoices', fallbackLabel: 'All Invoices', path: '/payments/invoices' },
          { key: 'recurring', labelKey: 'recurringInvoices', fallbackLabel: 'Recurring Invoices', path: '/payments/invoices/recurring' },
          { key: 'estimates', labelKey: 'estimates', fallbackLabel: 'Estimates', path: '/payments/estimates' },
          { key: 'invoice_settings', labelKey: 'invoiceSettings', fallbackLabel: 'Invoice & Estimate Settings', path: '/payments/settings/invoices' },
        ],
      },
      {
        key: 'documents',
        labelKey: 'documentsContracts',
        fallbackLabel: 'Documents & Contracts',
        path: '/payments/proposals-estimates',
        dropdown: [
          { key: 'all_docs', labelKey: 'allDocumentsContracts', fallbackLabel: 'All Documents & Contracts', path: '/payments/proposals-estimates' },
          { key: 'doc_templates', labelKey: 'templates', fallbackLabel: 'Templates', path: '/payments/proposals-estimates/templates' },
        ],
      },
      { key: 'orders', labelKey: 'orders', fallbackLabel: 'Orders', path: '/payments/v2/orders' },
      { key: 'subscriptions', labelKey: 'subscriptions', fallbackLabel: 'Subscriptions', path: '/payments/v2/subscriptions' },
      { key: 'payment_links', labelKey: 'paymentLinks', fallbackLabel: 'Payment Links', path: '/payments/v2/paymentlinks' },
      { key: 'transactions', labelKey: 'transactions', fallbackLabel: 'Transactions', path: '/payments/v2/transactions' },
      { key: 'products', labelKey: 'products', fallbackLabel: 'Products', path: '/payments/products' },
      { key: 'coupons', labelKey: 'coupons', fallbackLabel: 'Coupons', path: '/payments/coupons' },
      { key: 'gift_cards', labelKey: 'giftCards', fallbackLabel: 'Gift Cards', path: '/payments/gift-cards' },
      { key: 'settings', labelKey: 'settings', fallbackLabel: 'Settings', path: '/payments/settings/receipts', isSettingsGear: true },
      { key: 'integrations', labelKey: 'integrations', fallbackLabel: 'Integrations', path: '/payments/integrations' },
    ],
  },
  {
    key: 'ai_studio',
    path: '/vibe',
    group: 'core',
    badge: 'beta',
    iconName: 'wand-sparkles',
    tabs: [],
  },
  {
    key: 'ai_agents',
    path: '/ai-agents/agent-studio',
    group: 'core',
    iconName: 'bot',
    tabs: [
      { key: 'managed_agents', labelKey: 'managedAgents', fallbackLabel: 'Managed Agents', path: '/ai-agents/agent-studio' },
      { key: 'voice_ai', labelKey: 'voiceAi', fallbackLabel: 'Voice AI', path: '/ai-agents/voice-ai' },
      { key: 'conversation_ai', labelKey: 'conversationAi', fallbackLabel: 'Conversation AI', path: '/ai-agents/conversation-ai' },
      { key: 'knowledge_base', labelKey: 'knowledgeBase', fallbackLabel: 'Knowledge Base', path: '/ai-agents/knowledge-base' },
      { key: 'agent_templates', labelKey: 'agentTemplates', fallbackLabel: 'Agent Templates', path: '/ai-agents/agent-templates' },
      { key: 'content_ai', labelKey: 'contentAi', fallbackLabel: 'Content AI', path: '/ai-agents/content-ai' },
      { key: 'agent_logs', labelKey: 'agentLogs', fallbackLabel: 'Agent Logs', path: '/ai-agents/agent-logs' },
      { key: 'ai_usage', labelKey: 'aiUsage', fallbackLabel: 'AI Usage', path: '/ai-agents/ai-usage' },
    ],
  },
  {
    key: 'marketing',
    path: '/marketing/social-planner',
    group: 'core',
    iconName: 'megaphone',
    tabs: [
      { key: 'social_planner', labelKey: 'socialPlanner', fallbackLabel: 'Social Planner', path: '/marketing/social-planner' },
      { key: 'emails', labelKey: 'emails', fallbackLabel: 'Emails', path: '/marketing/emails/statistics' },
      { key: 'snippets', labelKey: 'snippets', fallbackLabel: 'Snippets', path: '/marketing/templates' },
      { key: 'countdown_timers', labelKey: 'countdownTimers', fallbackLabel: 'Countdown Timers', path: '/marketing/countdown-timer' },
      { key: 'trigger_links', labelKey: 'triggerLinks', fallbackLabel: 'Trigger Links', path: '/marketing/trigger-links' },
      {
        key: 'affiliate_manager',
        labelKey: 'affiliateManager',
        fallbackLabel: 'Affiliate Manager',
        path: '/marketing/affiliate-manager',
        dropdown: [
          { key: 'aff_campaigns', labelKey: 'campaigns', fallbackLabel: 'Campaigns', path: '/marketing/affiliate-manager/campaigns' },
          { key: 'aff_list', labelKey: 'affiliates', fallbackLabel: 'Affiliates', path: '/marketing/affiliate-manager/affiliates' },
          { key: 'aff_payouts', labelKey: 'payouts', fallbackLabel: 'Payouts', path: '/marketing/affiliate-manager/payouts' },
          { key: 'aff_media', labelKey: 'media', fallbackLabel: 'Media', path: '/marketing/affiliate-manager/media' },
          { key: 'aff_settings', labelKey: 'settings', fallbackLabel: 'Settings', path: '/marketing/affiliate-manager/settings' },
        ],
      },
      { key: 'brand_boards', labelKey: 'brandBoards', fallbackLabel: 'Brand Boards', path: '/marketing/brand-boards' },
      { key: 'ad_manager', labelKey: 'adManager', fallbackLabel: 'Ad Manager', path: '/marketing/ad-manager/home' },
      { key: 'prospecting', labelKey: 'prospecting', fallbackLabel: 'Prospecting', path: '/marketing/prospecting' },
    ],
  },
  {
    key: 'automation',
    path: '/automation/workflows',
    group: 'core',
    iconName: 'workflow',
    tabs: [
      { key: 'workflows', labelKey: 'workflows', fallbackLabel: 'Workflows', path: '/automation/workflows' },
      { key: 'overview', labelKey: 'overview', fallbackLabel: 'Overview', path: '/automation/overview' },
      { key: 'settings', labelKey: 'globalWorkflowSettings', fallbackLabel: 'Global Workflow Settings', path: '/automation/workflows/settings', isSettingsGear: true },
    ],
  },
  {
    key: 'sites',
    path: '/funnels-websites/funnels',
    group: 'core',
    iconName: 'globe',
    tabs: [
      { key: 'funnels', labelKey: 'funnels', fallbackLabel: 'Funnels', path: '/funnels-websites/funnels' },
      { key: 'websites', labelKey: 'websites', fallbackLabel: 'Websites', path: '/funnels-websites/websites' },
      { key: 'stores', labelKey: 'stores', fallbackLabel: 'Stores', path: '/funnels-websites/stores' },
      { key: 'webinars', labelKey: 'webinars', fallbackLabel: 'Webinars', path: '/funnels-websites/webinars' },
      { key: 'analytics', labelKey: 'analytics', fallbackLabel: 'Analytics', path: '/analytics' },
      { key: 'blogs', labelKey: 'blogs', fallbackLabel: 'Blogs', path: '/blogs' },
      { key: 'wordpress', labelKey: 'wordpress', fallbackLabel: 'WordPress', path: '/wordpress' },
      { key: 'client_portal', labelKey: 'clientPortal', fallbackLabel: 'Client Portal', path: '/funnels-websites/client-portal/dashboard' },
      { key: 'forms', labelKey: 'forms', fallbackLabel: 'Forms', path: '/form-builder/main' },
      { key: 'surveys', labelKey: 'surveys', fallbackLabel: 'Surveys', path: '/survey-builder/main' },
      { key: 'quizzes', labelKey: 'quizzes', fallbackLabel: 'Quizzes', path: '/quiz-builder/main' },
      { key: 'chat_widget', labelKey: 'chatWidget', fallbackLabel: 'Chat Widget', path: '/funnels-websites/chat-widget' },
      { key: 'qr_codes', labelKey: 'qrCodes', fallbackLabel: 'QR Codes', path: '/qr-codes' },
      { key: 'settings', labelKey: 'settings', fallbackLabel: 'Settings', path: '/settings/domain', isSettingsGear: true },
    ],
  },
  {
    key: 'memberships',
    path: '/memberships/client-portal/client-portal-ai',
    group: 'core',
    iconName: 'graduation-cap',
    tabs: [
      {
        key: 'client_portal',
        labelKey: 'clientPortal',
        fallbackLabel: 'Client Portal',
        path: '/memberships/client-portal/client-portal-ai',
        dropdown: [
          { key: 'cp_dashboard', labelKey: 'dashboard', fallbackLabel: 'Dashboard', path: '/memberships/client-portal/client-portal-ai' },
          { key: 'cp_domain', labelKey: 'domainSetup', fallbackLabel: 'Domain Setup', path: '/memberships/client-portal/domain' },
          { key: 'cp_branding', labelKey: 'branding', fallbackLabel: 'Branding', path: '/memberships/client-portal/branding' },
          { key: 'cp_settings', labelKey: 'settings', fallbackLabel: 'Settings', path: '/memberships/client-portal/settings' },
          { key: 'cp_mobile', labelKey: 'brandedMobileApp', fallbackLabel: 'Branded Mobile App', path: '/memberships/client-portal/mobile-app' },
        ],
      },
      {
        key: 'courses',
        labelKey: 'courses',
        fallbackLabel: 'Courses',
        path: '/memberships/courses/dashboard-v2',
        dropdown: [
          { key: 'c_dashboard', labelKey: 'dashboard', fallbackLabel: 'Dashboard', path: '/memberships/courses/dashboard-v2' },
          { key: 'c_products', labelKey: 'products', fallbackLabel: 'Products', path: '/memberships/courses/products' },
          { key: 'c_offers', labelKey: 'offers', fallbackLabel: 'Offers', path: '/memberships/courses/offers' },
          { key: 'c_analytics', labelKey: 'analytics', fallbackLabel: 'Analytics', path: '/memberships/courses/analytics' },
          { key: 'c_settings', labelKey: 'settings', fallbackLabel: 'Settings', path: '/memberships/courses/settings' },
        ],
      },
      {
        key: 'communities',
        labelKey: 'communities',
        fallbackLabel: 'Communities',
        path: '/memberships/communities/groups',
        dropdown: [
          { key: 'cm_groups', labelKey: 'groups', fallbackLabel: 'Groups', path: '/memberships/communities/groups' },
          { key: 'cm_settings', labelKey: 'settings', fallbackLabel: 'Settings', path: '/memberships/communities/settings' },
        ],
      },
      { key: 'credentials', labelKey: 'credentials', fallbackLabel: 'Credentials', path: '/memberships/certificates' },
      { key: 'gokollab', labelKey: 'gokollabMarketplace', fallbackLabel: 'Gokollab Marketplace', path: '/memberships/gokollab', badge: 'new' },
    ],
  },
  {
    key: 'media_storage',
    path: '/media-storage',
    group: 'core',
    iconName: 'folder-open',
    tabs: [],
  },
  {
    key: 'reputation',
    path: '/reputation/overview',
    group: 'core',
    iconName: 'star',
    tabs: [
      { key: 'overview', labelKey: 'overview', fallbackLabel: 'Overview', path: '/reputation/overview' },
      { key: 'requests', labelKey: 'requests', fallbackLabel: 'Requests', path: '/reputation/requests' },
      { key: 'reviews', labelKey: 'reviews', fallbackLabel: 'Reviews', path: '/reputation/reviews' },
      { key: 'video_testimonials', labelKey: 'videoTestimonials', fallbackLabel: 'Video Testimonials', path: '/reputation/video-testimonials', badge: 'new' },
      { key: 'widgets', labelKey: 'widgets', fallbackLabel: 'Widgets', path: '/reputation/widgets' },
      { key: 'listings', labelKey: 'listings', fallbackLabel: 'Listings', path: '/reputation/listings' },
      { key: 'gbp_optimization', labelKey: 'gbpOptimization', fallbackLabel: 'GBP Optimization', path: '/reputation/gbp-optimization' },
      { key: 'settings', labelKey: 'settings', fallbackLabel: 'Settings', path: '/reputation/settings', isSettingsGear: true },
    ],
  },
  {
    key: 'reporting',
    path: '/reporting/reports',
    group: 'core',
    iconName: 'bar-chart-3',
    tabs: [
      { key: 'custom_reports', labelKey: 'customReports', fallbackLabel: 'Custom reports', path: '/reporting/reports' },
      { key: 'google_ads', labelKey: 'googleAdsReport', fallbackLabel: 'Google Ads report', path: '/reporting/google-ads' },
      { key: 'facebook_ads', labelKey: 'metaAdsReport', fallbackLabel: 'Meta Ads report', path: '/reporting/facebook-ads' },
      { key: 'attribution', labelKey: 'attributionReport', fallbackLabel: 'Attribution report', path: '/reporting/attribution' },
      { key: 'call_report', labelKey: 'callReport', fallbackLabel: 'Call report', path: '/reporting/call' },
      { key: 'appointment_report', labelKey: 'appointmentReport', fallbackLabel: 'Appointment report', path: '/reporting/appointment' },
      { key: 'local_audit', labelKey: 'localMarketingAudit', fallbackLabel: 'Local Marketing Audit', path: '/reporting/local-marketing-audit' },
    ],
  },
  {
    key: 'app_marketplace',
    path: '/integration',
    group: 'core',
    iconName: 'blocks',
    tabs: [
      { key: 'all_apps', labelKey: 'allApps', fallbackLabel: 'All Apps', path: '/integration' },
      { key: 'installed', labelKey: 'installedApps', fallbackLabel: 'Installed Apps', path: '/integration/installed' },
      { key: 'reselling', labelKey: 'appReselling', fallbackLabel: 'App Reselling', path: '/integration/reselling' },
      { key: 'ai_agents', labelKey: 'aiAgents', fallbackLabel: 'AI Agents', path: '/integration/ai-agents' },
      { key: 'earnings', labelKey: 'earnings', fallbackLabel: 'Earnings', path: '/integration/earnings' },
      { key: 'tickets', labelKey: 'supportTickets', fallbackLabel: 'Support Tickets', path: '/integration/tickets' },
      { key: 'templates', labelKey: 'templates', fallbackLabel: 'Templates', path: '/integration/templates' },
    ],
  },
  {
    key: 'settings',
    path: '/settings/company',
    group: 'footer',
    iconName: 'settings',
    tabs: [],
  },
];

export const SUB_ACCOUNT_SETTINGS_NAV: SettingsNavItemDef<SubAccountSettingsKey>[] = [
  { key: 'business_profile', group: 'my_business', path: '/settings/company', iconName: 'building-2' },
  { key: 'my_profile', group: 'my_business', path: '/settings/profile', iconName: 'user-circle', koreView: 'profile' },
  { key: 'billing', group: 'my_business', path: '/settings/company-billing/billing', iconName: 'receipt' },
  { key: 'users', group: 'my_business', path: '/settings/users', iconName: 'users', koreView: 'users' },
  { key: 'opportunities_pipelines', group: 'my_business', path: '/crm-settings', iconName: 'kanban' },

  { key: 'calendars', group: 'business_services', path: '/settings/calendars', iconName: 'calendar-days' },
  { key: 'email_services', group: 'business_services', path: '/settings/smtp_service', iconName: 'mail' },
  { key: 'phone_system', group: 'business_services', path: '/settings/phone_system', iconName: 'phone' },
  { key: 'whatsapp', group: 'business_services', path: '/settings/whatsapp', iconName: 'message-circle' },

  { key: 'objects', group: 'other_settings', path: '/settings/objects', iconName: 'box' },
  { key: 'custom_fields', group: 'other_settings', path: '/settings/fields', iconName: 'list-checks' },
  { key: 'custom_values', group: 'other_settings', path: '/settings/custom_values', iconName: 'braces' },
  { key: 'import_data', group: 'other_settings', path: '/settings/import-data', iconName: 'upload' },
  { key: 'manage_scoring', group: 'other_settings', path: '/settings/scoring', iconName: 'gauge' },
  { key: 'domains_redirects', group: 'other_settings', path: '/settings/domain', iconName: 'globe' },
  { key: 'external_tracking', group: 'other_settings', path: '/settings/external-tracking', iconName: 'radar' },
  { key: 'integrations', group: 'other_settings', path: '/settings/lc-integrations', iconName: 'plug' },
  { key: 'private_integrations', group: 'other_settings', path: '/settings/private-integrations', iconName: 'key-round', koreView: 'workspace' },
  { key: 'tags', group: 'other_settings', path: '/settings/tags', iconName: 'tags' },
  { key: 'labs', group: 'other_settings', path: '/settings/labs', iconName: 'flask-conical', badge: 'new' },
  { key: 'audit_logs', group: 'other_settings', path: '/settings/audit/logs', iconName: 'shield-check', koreView: 'settings' },
  { key: 'brand_boards', group: 'other_settings', path: '/marketing/brand-boards', iconName: 'palette' },
  { key: 'ai_engine', group: 'other_settings', path: '/settings/ai-engine', iconName: 'bot', badge: 'new', adminOnly: true, koreView: 'ai_engine' },
];

export const AGENCY_NAV_MODULES: AgencyModuleNavDef[] = [
  { key: 'holiday_promos', path: '/promos', badge: 'new', iconName: 'gift', tabs: [] },
  {
    key: 'ai_suite',
    path: '/ai-suite',
    badge: 'new',
    iconName: 'sparkles',
    tabs: [
      { key: 'plans_limits', labelKey: 'plansLimits', fallbackLabel: 'Plans & Limits', path: '/ai-suite' },
      { key: 'usage_dashboard', labelKey: 'usageDashboard', fallbackLabel: 'Usage Dashboard', path: '/ai-suite/usage' },
      { key: 'ai_setup', labelKey: 'aiSetup', fallbackLabel: 'AI Setup', path: '/ai-suite/setup' },
    ],
  },
  { key: 'ask_ai_agency', path: '/ask-ai', iconName: 'bot', tabs: [] },
  { key: 'launchpad', path: '/launchpad', iconName: 'rocket', tabs: [] },
  { key: 'agency_dashboard', path: '/dashboard', iconName: 'layout-dashboard', tabs: [] },
  { key: 'prospecting', path: '/prospecting', iconName: 'search', tabs: [] },
  { key: 'sub_accounts', path: '/accounts', iconName: 'building-2', tabs: [] },
  {
    key: 'account_snapshots',
    path: '/snapshots',
    iconName: 'camera',
    tabs: [
      { key: 'my_snapshots', labelKey: 'mySnapshots', fallbackLabel: 'My snapshots', path: '/snapshots' },
      { key: 'imported', labelKey: 'importedSnapshots', fallbackLabel: 'Imported snapshots', path: '/snapshots/imported' },
      { key: 'shared', labelKey: 'sharedSnapshots', fallbackLabel: 'Shared snapshots', path: '/snapshots/shared' },
      { key: 'templates', labelKey: 'snapshotTemplates', fallbackLabel: 'Snapshot templates', path: '/snapshots/templates' },
    ],
  },
  {
    key: 'reselling',
    path: '/reselling',
    iconName: 'badge-dollar-sign',
    tabs: [
      { key: 'subscription', labelKey: 'subscription', fallbackLabel: 'Subscription', path: '/reselling' },
      { key: 'usage', labelKey: 'usage', fallbackLabel: 'Usage', path: '/reselling/usage' },
      { key: 'marketplace', labelKey: 'marketplace', fallbackLabel: 'Marketplace', path: '/reselling/marketplace' },
    ],
  },
  { key: 'add_ons', path: '/add-ons', iconName: 'package-plus', tabs: [] },
  { key: 'affiliate_portal', path: '/affiliate-portal', iconName: 'share-2', tabs: [] },
  {
    key: 'template_library',
    path: '/template-library',
    iconName: 'layout-template',
    tabs: [
      { key: 'all', labelKey: 'allTemplates', fallbackLabel: 'All templates', path: '/template-library' },
      { key: 'mine', labelKey: 'myTemplates', fallbackLabel: 'My templates', path: '/template-library/mine' },
      { key: 'shared', labelKey: 'sharedWithMe', fallbackLabel: 'Shared with me', path: '/template-library/shared' },
      { key: 'marketplace', labelKey: 'marketplace', fallbackLabel: 'Marketplace', path: '/template-library/marketplace' },
    ],
  },
  { key: 'partners', path: '/partners', iconName: 'handshake', tabs: [] },
  { key: 'university', path: '/university', iconName: 'graduation-cap', tabs: [] },
  { key: 'saas_education', path: '/saas-education', iconName: 'book-open', tabs: [] },
  { key: 'brand_store', path: '/brand-store', iconName: 'shopping-bag', tabs: [] },
  { key: 'ideas', path: '/ideas', iconName: 'lightbulb', tabs: [] },
  { key: 'mobile_app', path: '/mobile-app', iconName: 'smartphone', tabs: [] },
  { key: 'desktop_app', path: '/desktop-app', iconName: 'monitor', tabs: [] },
  {
    key: 'app_marketplace',
    path: '/marketplace',
    iconName: 'blocks',
    tabs: [
      { key: 'all_apps', labelKey: 'allApps', fallbackLabel: 'All Apps', path: '/marketplace' },
      { key: 'installed', labelKey: 'installedApps', fallbackLabel: 'Installed Apps', path: '/marketplace/installed' },
      { key: 'reselling', labelKey: 'appReselling', fallbackLabel: 'App Reselling', path: '/marketplace/reselling' },
      { key: 'earnings', labelKey: 'earnings', fallbackLabel: 'Earnings', path: '/marketplace/earnings' },
      { key: 'tickets', labelKey: 'supportTickets', fallbackLabel: 'Support Tickets', path: '/marketplace/tickets' },
      { key: 'templates', labelKey: 'templates', fallbackLabel: 'Templates', path: '/marketplace/templates' },
      { key: 'collections', labelKey: 'collections', fallbackLabel: 'Collections', path: '/marketplace/collections' },
    ],
  },
];

export const AGENCY_SETTINGS_NAV: SettingsNavItemDef<AgencySettingsKey>[] = [
  { key: 'my_profile', group: 'agency_core', path: '/settings/profile', iconName: 'user-circle', koreView: 'profile' },
  { key: 'company', group: 'agency_core', path: '/settings/company', iconName: 'building-2' },
  { key: 'team', group: 'agency_core', path: '/settings/users', iconName: 'users', koreView: 'users' },
  { key: 'billing', group: 'agency_core', path: '/settings/billing', iconName: 'receipt' },
  { key: 'stripe', group: 'agency_core', path: '/settings/stripe', iconName: 'credit-card' },
  { key: 'reselling', group: 'agency_core', path: '/reselling', iconName: 'badge-dollar-sign' },
  { key: 'compliance', group: 'agency_core', path: '/settings/compliance', iconName: 'shield-check' },
  { key: 'phone_integration', group: 'agency_core', path: '/settings/phone_integration', iconName: 'phone' },
  { key: 'email_services', group: 'agency_core', path: '/settings/email_services', iconName: 'mail' },
  { key: 'system_emails', group: 'agency_core', path: '/settings/default_emails', iconName: 'mail-check' },
  { key: 'announcements', group: 'agency_core', path: '/settings/announcements', iconName: 'megaphone' },
  { key: 'custom_menu_links', group: 'agency_core', path: '/settings/custom_menu_link', iconName: 'link-2' },
  { key: 'affiliate', group: 'agency_core', path: '/settings/affiliate', iconName: 'share-2' },
  { key: 'api_keys', group: 'agency_core', path: '/settings/api_key', iconName: 'key-round', koreView: 'workspace' },
  { key: 'private_integrations', group: 'agency_core', path: '/settings/private-integrations', iconName: 'plug' },
  { key: 'audit_logs', group: 'agency_core', path: '/settings/audit/logs', iconName: 'scroll-text', koreView: 'settings' },
  { key: 'security', group: 'agency_core', path: '/settings/security', iconName: 'lock' },
  { key: 'labs', group: 'agency_core', path: '/settings/labs', iconName: 'flask-conical' },
  { key: 'media_storage_usage', group: 'agency_core', path: '/settings/media-storage-usage', iconName: 'hard-drive' },
  { key: 'workflow_settings', group: 'agency_core', path: '/settings/workflow-settings', iconName: 'workflow' },
  { key: 'reviews_in_conversation', group: 'agency_core', path: '/settings/reviews-in-conversation', iconName: 'star' },
  { key: 'ai_engine', group: 'agency_core', path: '/settings/ai-engine', iconName: 'bot', badge: 'new', adminOnly: true, koreView: 'ai_engine' },
];

export const QUICK_ACTION_KEYS: QuickActionKey[] = [
  'add_contact',
  'book_appointment',
  'book_service_appointment',
  'book_rental_appointment',
  'send_review_request',
  'create_opportunity',
];

export interface CrmShellTranslations {
  brandName: string;
  agencyBadge: string;
  collapseSidebar: string;
  expandSidebar: string;
  goBack: string;
  agencyView: string;
  switchToAgencyView: string;
  clickHereToSwitch: string;
  searchSubAccount: string;
  allAccounts: string;
  noAccountsFound: string;
  pinAccount: string;
  unpinAccount: string;
  setDefaultHome: string;
  defaultHome: string;
  searchPlaceholder: string;
  quickActions: string;
  settingsGroups: {
    my_business: string;
    business_services: string;
    other_settings: string;
    agency_core: string;
  };
  badges: {
    beta: string;
    new: string;
  };
  subAccountModules: Record<CrmModuleKey, string>;
  agencyModules: Record<CrmAgencyModuleKey, string>;
  subAccountSettings: Record<SubAccountSettingsKey, string>;
  agencySettings: Record<AgencySettingsKey, string>;
  subNav: Record<string, string>;
  commandPalette: {
    title: string;
    placeholders: string[];
    filterAll: string;
    filterApps: string;
    filterNavigation: string;
    voiceListening: string;
    voiceUnavailable: string;
    noResults: string;
    footerHint: string;
  };
  quickActionCards: Record<QuickActionKey, { title: string; subtitle: string }>;
  quickActionModal: {
    scheduledTitle: string;
    scheduledDesc: string;
    close: string;
    saveDraft: string;
    draftSaved: string;
  };
  header: {
    walletTooltip: string;
    dialerTooltip: string;
    askAiTooltip: string;
    changelogTooltip: string;
    notificationsTooltip: string;
    profileTooltip: string;
  };
  walletDrawer: {
    title: string;
    subtitle: string;
    progressLabel: string;
    spendHeading: string;
    moreWays: string;
    openFullWallet: string;
    balanceLabel: string;
    aiLimitLabel: string;
    autoRechargeOn: string;
    autoRechargeOff: string;
    items: Array<{ title: string; desc: string }>;
  };
  dialer: {
    title: string;
    available: string;
    busy: string;
    fromLabel: string;
    keypad: string;
    recentCalls: string;
    contacts: string;
    callBtn: string;
    hangupBtn: string;
    calling: string;
    noRecent: string;
    noContacts: string;
  };
  askAiDrawer: {
    title: string;
    subtitle: string;
    placeholder: string;
    send: string;
    askBeforeChanges: string;
    openFullWorkspace: string;
    samplePrompt1: string;
    samplePrompt2: string;
    cannedReply: string;
  };
  changelog: {
    title: string;
    seeAll: string;
    newBadge: string;
    improvedBadge: string;
    rssLabel: string;
  };
  notifications: {
    title: string;
    tabSystem: string;
    tabAlert: string;
    markAllRead: string;
    empty: string;
  };
  profileMenu: {
    mobileQr: string;
    qrModalTitle: string;
    qrModalDesc: string;
    qrLoading: string;
    qrExpires: string;
    language: string;
    loginAs: string;
    loginAsTitle: string;
    loginAsDesc: string;
    loginAsSearch: string;
    loginAsAction: string;
    loginAsEmpty: string;
    impersonatingBanner: string;
    switchBack: string;
    signOut: string;
    koreProfile: string;
    koreDashboard: string;
  };
  placeholder: {
    sprintLabel: string;
    activeRoute: string;
    locationLabel: string;
    agencyLabel: string;
    statusReadyShell: string;
    statusBody: string;
    openSystemView: string;
    quickJumpSettings: string;
  };
}

export const CRM_SHELL_TRANSLATIONS: Record<Locale, CrmShellTranslations> = {
  'pt-BR': {
    brandName: 'CRM Alto Nível',
    agencyBadge: 'Agência',
    collapseSidebar: 'Recolher barra lateral',
    expandSidebar: 'Expandir barra lateral',
    goBack: 'Voltar',
    agencyView: 'Visão da Agência',
    switchToAgencyView: 'Alternar para Visão da Agência',
    clickHereToSwitch: 'Clique aqui para trocar',
    searchSubAccount: 'Buscar uma sub-conta',
    allAccounts: 'TODAS AS CONTAS',
    noAccountsFound: 'Nenhuma sub-conta encontrada.',
    pinAccount: 'Fixar sub-conta',
    unpinAccount: 'Desafixar sub-conta',
    setDefaultHome: 'Definir como conta padrão',
    defaultHome: 'Conta padrão',
    searchPlaceholder: 'Buscar',
    quickActions: 'Ações Rápidas',
    settingsGroups: {
      my_business: 'MEU NEGÓCIO',
      business_services: 'SERVIÇOS DO NEGÓCIO',
      other_settings: 'OUTRAS CONFIGURAÇÕES',
      agency_core: 'CONFIGURAÇÕES DA AGÊNCIA',
    },
    badges: {
      beta: 'Beta',
      new: 'Novo',
    },
    subAccountModules: {
      launchpad: 'Ask AI',
      dashboard: 'Painel',
      conversations: 'Conversas',
      calendars: 'Calendários',
      contacts: 'Contatos',
      opportunities: 'Oportunidades',
      payments: 'Pagamentos',
      ai_studio: 'AI Studio',
      ai_agents: 'Agentes de IA',
      marketing: 'Marketing',
      automation: 'Automação',
      sites: 'Sites',
      memberships: 'Membros',
      media_storage: 'Armazenamento de Mídia',
      reputation: 'Reputação',
      reporting: 'Relatórios',
      app_marketplace: 'Marketplace de Apps',
      settings: 'Configurações',
    },
    agencyModules: {
      holiday_promos: 'Promoções',
      ai_suite: 'Suíte de IA',
      ask_ai_agency: 'Ask AI',
      launchpad: 'Launchpad',
      agency_dashboard: 'Painel da Agência',
      prospecting: 'Prospecção',
      sub_accounts: 'Sub-contas',
      account_snapshots: 'Snapshots de Conta',
      reselling: 'Revenda',
      add_ons: 'Adicionais',
      affiliate_portal: 'Portal de Afiliados',
      template_library: 'Biblioteca de Templates',
      partners: 'Parceiros',
      university: 'Universidade',
      saas_education: 'Educação SaaS',
      brand_store: 'Loja da Marca',
      ideas: 'Ideias',
      mobile_app: 'App Mobile',
      desktop_app: 'App Desktop',
      app_marketplace: 'Marketplace de Apps',
    },
    subAccountSettings: {
      business_profile: 'Perfil da Empresa',
      my_profile: 'Meu Perfil',
      billing: 'Faturamento',
      users: 'Usuários',
      opportunities_pipelines: 'Oportunidades e Pipelines',
      calendars: 'Calendários',
      email_services: 'Serviços de E-mail',
      phone_system: 'Sistema de Telefonia',
      whatsapp: 'WhatsApp',
      objects: 'Objetos',
      custom_fields: 'Campos Personalizados',
      custom_values: 'Valores Personalizados',
      import_data: 'Importar Dados',
      manage_scoring: 'Gerenciar Pontuação',
      domains_redirects: 'Domínios e Redirecionamentos',
      external_tracking: 'Rastreamento Externo',
      integrations: 'Integrações',
      private_integrations: 'Integrações Privadas',
      tags: 'Tags',
      labs: 'Labs',
      audit_logs: 'Logs de Auditoria',
      brand_boards: 'Brand Boards',
      ai_engine: 'Motor de IA (Sistema)',
    },
    agencySettings: {
      my_profile: 'Meu Perfil',
      company: 'Empresa',
      team: 'Equipe',
      billing: 'Faturamento',
      stripe: 'Stripe',
      reselling: 'Revenda',
      compliance: 'Conformidade',
      phone_integration: 'Integração Telefônica',
      email_services: 'Serviços de E-mail',
      system_emails: 'E-mails do Sistema',
      announcements: 'Comunicados',
      custom_menu_links: 'Links de Menu Customizados',
      affiliate: 'Afiliados',
      api_keys: 'Chaves de API',
      private_integrations: 'Integrações Privadas',
      audit_logs: 'Logs de Auditoria',
      security: 'Segurança',
      labs: 'Labs',
      media_storage_usage: 'Uso de Armazenamento',
      workflow_settings: 'Configurações de Workflow',
      reviews_in_conversation: 'Avaliações em Conversas',
      ai_engine: 'Motor de IA (Sistema)',
    },
    subNav: {
      askAi: 'Ask AI',
      dashboard: 'Painel',
      systemOverview: 'Visão do Sistema',
      conversations: 'Conversas',
      manualActions: 'Ações Manuais',
      snippets: 'Snippets',
      triggerLinks: 'Links de Gatilho',
      analytics: 'Análises',
      settings: 'Configurações',
      calendarView: 'Visão do Calendário',
      appointmentListView: 'Lista de Agendamentos',
      calendarSettings: 'Configurações do Calendário',
      smartLists: 'Listas Inteligentes',
      bulkActions: 'Ações em Massa',
      restore: 'Restaurar',
      tasks: 'Tarefas',
      companies: 'Empresas',
      customFields: 'Campos Personalizados',
      opportunities: 'Oportunidades',
      forecast: 'Previsão',
      pipelines: 'Pipelines',
      invoicesEstimates: 'Faturas e Orçamentos',
      allInvoices: 'Todas as Faturas',
      recurringInvoices: 'Faturas Recorrentes',
      estimates: 'Orçamentos',
      invoiceSettings: 'Configurações de Fatura',
      documentsContracts: 'Documentos e Contratos',
      allDocumentsContracts: 'Todos os Documentos',
      templates: 'Templates',
      orders: 'Pedidos',
      subscriptions: 'Assinaturas',
      paymentLinks: 'Links de Pagamento',
      transactions: 'Transações',
      products: 'Produtos',
      coupons: 'Cupons',
      giftCards: 'Vale-Presentes',
      integrations: 'Integrações',
      aiStudio: 'AI Studio',
      managedAgents: 'Agentes Gerenciados',
      voiceAi: 'Voice AI',
      conversationAi: 'Conversation AI',
      knowledgeBase: 'Base de Conhecimento',
      agentTemplates: 'Templates de Agente',
      contentAi: 'Content AI',
      agentLogs: 'Logs de Agente',
      aiUsage: 'Uso de IA',
      socialPlanner: 'Planejador Social',
      emails: 'E-mails',
      countdownTimers: 'Contadores',
      affiliateManager: 'Gestor de Afiliados',
      campaigns: 'Campanhas',
      affiliates: 'Afiliados',
      payouts: 'Pagamentos',
      media: 'Mídia',
      brandBoards: 'Brand Boards',
      adManager: 'Gestor de Anúncios',
      prospecting: 'Prospecção',
      workflows: 'Workflows',
      overview: 'Visão Geral',
      globalWorkflowSettings: 'Configurações Globais',
      funnels: 'Funis',
      websites: 'Websites',
      stores: 'Lojas',
      webinars: 'Webinars',
      blogs: 'Blogs',
      wordpress: 'WordPress',
      clientPortal: 'Portal do Cliente',
      forms: 'Formulários',
      surveys: 'Pesquisas',
      quizzes: 'Quizzes',
      chatWidget: 'Widget de Chat',
      qrCodes: 'QR Codes',
      domainSetup: 'Configuração de Domínio',
      branding: 'Marca',
      brandedMobileApp: 'App Mobile da Marca',
      courses: 'Cursos',
      offers: 'Ofertas',
      communities: 'Comunidades',
      groups: 'Grupos',
      credentials: 'Credenciais',
      gokollabMarketplace: 'Marketplace Gokollab',
      mediaStorage: 'Armazenamento de Mídia',
      requests: 'Solicitações',
      reviews: 'Avaliações',
      videoTestimonials: 'Depoimentos em Vídeo',
      widgets: 'Widgets',
      listings: 'Diretorios',
      gbpOptimization: 'Otimização GBP',
      customReports: 'Relatórios Customizados',
      googleAdsReport: 'Relatório Google Ads',
      metaAdsReport: 'Relatório Meta Ads',
      attributionReport: 'Relatório de Atribuição',
      callReport: 'Relatório de Chamadas',
      appointmentReport: 'Relatório de Agendamentos',
      localMarketingAudit: 'Auditoria Local',
      allApps: 'Todos os Apps',
      installedApps: 'Apps Instalados',
      appReselling: 'Revenda de Apps',
      aiAgents: 'Agentes de IA',
      earnings: 'Ganhos',
      supportTickets: 'Tickets de Suporte',
      collections: 'Coleções',
      plansLimits: 'Planos e Limites',
      usageDashboard: 'Painel de Uso',
      aiSetup: 'Configuração de IA',
      mySnapshots: 'Meus Snapshots',
      importedSnapshots: 'Snapshots Importados',
      sharedSnapshots: 'Snapshots Compartilhados',
      snapshotTemplates: 'Templates de Snapshot',
      subscription: 'Assinatura',
      usage: 'Uso',
      marketplace: 'Marketplace',
      allTemplates: 'Todos os Templates',
      myTemplates: 'Meus Templates',
      sharedWithMe: 'Compartilhados Comigo',
    },
    commandPalette: {
      title: 'Busca Global',
      placeholders: [
        'Buscar contatos, módulos ou configurações...',
        'Ir para Funis, Workflows ou Agendamentos...',
        'Pesquisar no CRM Alto Nível...',
      ],
      filterAll: 'Tudo',
      filterApps: 'Apps',
      filterNavigation: 'Navegação',
      voiceListening: 'Ouvindo comando de voz...',
      voiceUnavailable: 'Reconhecimento de voz indisponível neste navegador.',
      noResults: 'Nenhum resultado encontrado para a sua busca.',
      footerHint: 'Use setas para navegar, Enter para abrir e Esc para fechar.',
    },
    quickActionCards: {
      add_contact: { title: 'Adicionar Contato', subtitle: 'Criar novo lead ou cliente' },
      book_appointment: { title: 'Agendar Compromisso', subtitle: 'Reunião rápida no calendário' },
      book_service_appointment: { title: 'Agendar Serviço', subtitle: 'Sessão vinculada a catálogo' },
      book_rental_appointment: { title: 'Agendar Locação', subtitle: 'Reserva por período ou unidade' },
      send_review_request: { title: 'Pedir Avaliação', subtitle: 'Enviar link por SMS ou E-mail' },
      create_opportunity: { title: 'Criar Oportunidade', subtitle: 'Novo negócio no pipeline' },
    },
    quickActionModal: {
      scheduledTitle: 'Ação Rápida',
      scheduledDesc: 'Fluxo rápido preparado no shell global. Os formulários completos conectam-se nos sprints dedicados.',
      close: 'Fechar',
      saveDraft: 'Registrar rascunho',
      draftSaved: 'Rascunho registrado para esta sub-conta.',
    },
    header: {
      walletTooltip: 'Créditos da Carteira',
      dialerTooltip: 'Discador Web',
      askAiTooltip: 'Assistente Ask AI',
      changelogTooltip: 'Novidades e Changelog',
      notificationsTooltip: 'Notificações',
      profileTooltip: 'Menu do Perfil',
    },
    walletDrawer: {
      title: 'Créditos da Carteira',
      subtitle: 'Saldo em tempo real para SMS, chamadas, e-mail e uso de IA.',
      progressLabel: 'CRÉDITOS DA CARTEIRA',
      spendHeading: 'USE SEUS CRÉDITOS',
      moreWays: 'Mais formas de usar créditos',
      openFullWallet: 'Abrir carteira completa',
      balanceLabel: 'Saldo disponível',
      aiLimitLabel: 'Limite mensal de IA',
      autoRechargeOn: 'Recarga automática ativa',
      autoRechargeOff: 'Recarga automática desativada',
      items: [
        { title: 'SMS e WhatsApp', desc: 'Envie campanhas e follow-ups automáticos' },
        { title: 'Voice AI e Discador', desc: 'Ligue para leads direto do navegador' },
        { title: 'E-mail Marketing', desc: 'Sequências e newsletters segmentadas' },
        { title: 'Agentes de IA', desc: 'Qualificação e respostas inteligentes 24/7' },
      ],
    },
    dialer: {
      title: 'Discador Web',
      available: 'Disponível',
      busy: 'Ocupado',
      fromLabel: 'De:',
      keypad: 'Teclado',
      recentCalls: 'Recentes',
      contacts: 'Contatos',
      callBtn: 'Ligar',
      hangupBtn: 'Desligar',
      calling: 'Chamada simulada em andamento...',
      noRecent: 'Nenhuma chamada recente registrada.',
      noContacts: 'Os contatos sincronizados apareceram aqui no Sprint 04.',
    },
    askAiDrawer: {
      title: 'Assistente Ask AI',
      subtitle: 'Copiloto contextual desta sub-conta.',
      placeholder: 'Pergunte algo ou digite @ para mencionar um ativo...',
      send: 'Enviar',
      askBeforeChanges: 'Perguntar antes de alterar',
      openFullWorkspace: 'Abrir Ask AI completo',
      samplePrompt1: 'Resumir o status desta sub-conta',
      samplePrompt2: 'Como conectar meus funis do Turbo-Static?',
      cannedReply: 'Estou operando no modo copiloto do Shell Global. O provisionamento de 63 ativos será habilitado no Sprint 03.',
    },
    changelog: {
      title: 'Últimas Atualizações',
      seeAll: 'Ver todas as novidades',
      newBadge: 'NOVO',
      improvedBadge: 'MELHORIA',
      rssLabel: 'Feed RSS de atualizações',
    },
    notifications: {
      title: 'Notificações',
      tabSystem: 'Sistema',
      tabAlert: 'Alertas',
      markAllRead: 'Marcar todas como lidas',
      empty: 'Nenhuma notificação nesta aba.',
    },
    profileMenu: {
      mobileQr: 'QR Code App Mobile',
      qrModalTitle: 'Login Rápido Mobile',
      qrModalDesc: 'Escaneie este QR Code assinado e de curta duração no aplicativo mobile.',
      qrLoading: 'Gerando QR Code seguro...',
      qrExpires: 'Válido por 5 minutos (token assinado).',
      language: 'Idioma',
      loginAs: 'Entrar Como',
      loginAsTitle: 'Impersonação Segura (Login As)',
      loginAsDesc: 'Todas as trocas de usuário são registradas em audit_logs imutaveis.',
      loginAsSearch: 'Buscar usuário por nome ou e-mail',
      loginAsAction: 'Acessar',
      loginAsEmpty: 'Nenhum usuário disponível para impersonação.',
      impersonatingBanner: 'Sessão impersonada como',
      switchBack: 'Voltar para minha conta',
      signOut: 'Sair',
      koreProfile: 'Perfil e 2FA',
      koreDashboard: 'Painel Kore-Base',
    },
    placeholder: {
      sprintLabel: 'Shell Global Pronto',
      activeRoute: 'Rota ativa',
      locationLabel: 'Sub-conta',
      agencyLabel: 'Agência',
      statusReadyShell: 'Navegação e sub-abas carregadas',
      statusBody: 'Esta visão integra a estrutura fiel de rotas e sub-navegacao. A lógica completa deste módulo será ativada no sprint correspondente do roadmap.',
      openSystemView: 'Abrir painel Kore-Base',
      quickJumpSettings: 'Ir para configurações',
    },
  },
  es: {
    brandName: 'CRM Alto Nivel',
    agencyBadge: 'Agencia',
    collapseSidebar: 'Contraer barra lateral',
    expandSidebar: 'Expandir barra lateral',
    goBack: 'Volver',
    agencyView: 'Vista de Agencia',
    switchToAgencyView: 'Cambiar a Vista de Agencia',
    clickHereToSwitch: 'Haz clic aquí para cambiar',
    searchSubAccount: 'Buscar una subcuenta',
    allAccounts: 'TODAS LAS CUENTAS',
    noAccountsFound: 'No se encontraron subcuentas.',
    pinAccount: 'Fijar subcuenta',
    unpinAccount: 'Desfijar subcuenta',
    setDefaultHome: 'Establecer como predeterminada',
    defaultHome: 'Predeterminada',
    searchPlaceholder: 'Buscar',
    quickActions: 'Acciones Rápidas',
    settingsGroups: {
      my_business: 'MI NEGOCIO',
      business_services: 'SERVICIOS DEL NEGOCIO',
      other_settings: 'OTROS AJUSTES',
      agency_core: 'AJUSTES DE AGENCIA',
    },
    badges: {
      beta: 'Beta',
      new: 'Nuevo',
    },
    subAccountModules: {
      launchpad: 'Ask AI',
      dashboard: 'Panel',
      conversations: 'Conversaciones',
      calendars: 'Calendarios',
      contacts: 'Contactos',
      opportunities: 'Oportunidades',
      payments: 'Pagos',
      ai_studio: 'AI Studio',
      ai_agents: 'Agentes de IA',
      marketing: 'Marketing',
      automation: 'Automatización',
      sites: 'Sitios',
      memberships: 'Membresías',
      media_storage: 'Almacenamiento Multimedia',
      reputation: 'Reputación',
      reporting: 'Reportes',
      app_marketplace: 'Marketplace de Apps',
      settings: 'Ajustes',
    },
    agencyModules: {
      holiday_promos: 'Promociones',
      ai_suite: 'Suite de IA',
      ask_ai_agency: 'Ask AI',
      launchpad: 'Launchpad',
      agency_dashboard: 'Panel de Agencia',
      prospecting: 'Prospección',
      sub_accounts: 'Subcuentas',
      account_snapshots: 'Snapshots de Cuenta',
      reselling: 'Reventa',
      add_ons: 'Complementos',
      affiliate_portal: 'Portal de Afiliados',
      template_library: 'Biblioteca de Plantillas',
      partners: 'Socios',
      university: 'Universidad',
      saas_education: 'Educación SaaS',
      brand_store: 'Tienda de Marca',
      ideas: 'Ideas',
      mobile_app: 'App Móvil',
      desktop_app: 'App Escritorio',
      app_marketplace: 'Marketplace de Apps',
    },
    subAccountSettings: {
      business_profile: 'Perfil del Negocio',
      my_profile: 'Mi Perfil',
      billing: 'Facturación',
      users: 'Usuarios',
      opportunities_pipelines: 'Oportunidades y Pipelines',
      calendars: 'Calendarios',
      email_services: 'Servicios de Correo',
      phone_system: 'Sistema Telefónico',
      whatsapp: 'WhatsApp',
      objects: 'Objetos',
      custom_fields: 'Campos Personalizados',
      custom_values: 'Valores Personalizados',
      import_data: 'Importar Datos',
      manage_scoring: 'Gestionar Puntuación',
      domains_redirects: 'Dominios y Redirecciones',
      external_tracking: 'Seguimiento Externo',
      integrations: 'Integraciones',
      private_integrations: 'Integraciones Privadas',
      tags: 'Etiquetas',
      labs: 'Labs',
      audit_logs: 'Registros de Auditoría',
      brand_boards: 'Brand Boards',
      ai_engine: 'Motor de IA (Sistema)',
    },
    agencySettings: {
      my_profile: 'Mi Perfil',
      company: 'Empresa',
      team: 'Equipo',
      billing: 'Facturación',
      stripe: 'Stripe',
      reselling: 'Reventa',
      compliance: 'Cumplimiento',
      phone_integration: 'Integración Telefónica',
      email_services: 'Servicios de Correo',
      system_emails: 'Correos del Sistema',
      announcements: 'Anuncios',
      custom_menu_links: 'Enlaces de Menu Personalizados',
      affiliate: 'Afiliados',
      api_keys: 'Claves API',
      private_integrations: 'Integraciones Privadas',
      audit_logs: 'Registros de Auditoría',
      security: 'Seguridad',
      labs: 'Labs',
      media_storage_usage: 'Uso de Almacenamiento',
      workflow_settings: 'Ajustes de Flujo',
      reviews_in_conversation: 'Reseñas en Conversaciones',
      ai_engine: 'Motor de IA (Sistema)',
    },
    subNav: {
      askAi: 'Ask AI',
      dashboard: 'Panel',
      systemOverview: 'Resumen del Sistema',
      conversations: 'Conversaciones',
      manualActions: 'Acciones Manuales',
      snippets: 'Fragmentos',
      triggerLinks: 'Enlaces Activadores',
      analytics: 'Analítica',
      settings: 'Ajustes',
      calendarView: 'Vista de Calendario',
      appointmentListView: 'Lista de Citas',
      calendarSettings: 'Ajustes de Calendario',
      smartLists: 'Listas Inteligentes',
      bulkActions: 'Acciones Masivas',
      restore: 'Restaurar',
      tasks: 'Tareas',
      companies: 'Empresas',
      customFields: 'Campos Personalizados',
      opportunities: 'Oportunidades',
      forecast: 'Pronostico',
      pipelines: 'Pipelines',
      invoicesEstimates: 'Facturas y Presupuestos',
      allInvoices: 'Todas las Facturas',
      recurringInvoices: 'Facturas Recurrentes',
      estimates: 'Presupuestos',
      invoiceSettings: 'Ajustes de Factura',
      documentsContracts: 'Documentos y Contratos',
      allDocumentsContracts: 'Todos los Documentos',
      templates: 'Plantillas',
      orders: 'Pedidos',
      subscriptions: 'Suscripciones',
      paymentLinks: 'Enlaces de Pago',
      transactions: 'Transacciones',
      products: 'Productos',
      coupons: 'Cupones',
      giftCards: 'Tarjetas Regalo',
      integrations: 'Integraciones',
      aiStudio: 'AI Studio',
      managedAgents: 'Agentes Gestionados',
      voiceAi: 'Voice AI',
      conversationAi: 'Conversation AI',
      knowledgeBase: 'Base de Conocimiento',
      agentTemplates: 'Plantillas de Agente',
      contentAi: 'Content AI',
      agentLogs: 'Registros de Agente',
      aiUsage: 'Uso de IA',
      socialPlanner: 'Planificador Social',
      emails: 'Correos',
      countdownTimers: 'Temporizadores',
      affiliateManager: 'Gestor de Afiliados',
      campaigns: 'Campañas',
      affiliates: 'Afiliados',
      payouts: 'Pagos',
      media: 'Multimedia',
      brandBoards: 'Brand Boards',
      adManager: 'Gestor de Anuncios',
      prospecting: 'Prospección',
      workflows: 'Flujos de Trabajo',
      overview: 'Resumen',
      globalWorkflowSettings: 'Ajustes Globales',
      funnels: 'Embudos',
      websites: 'Sitios Web',
      stores: 'Tiendas',
      webinars: 'Webinars',
      blogs: 'Blogs',
      wordpress: 'WordPress',
      clientPortal: 'Portal del Cliente',
      forms: 'Formularios',
      surveys: 'Encuestas',
      quizzes: 'Cuestionarios',
      chatWidget: 'Widget de Chat',
      qrCodes: 'Códigos QR',
      domainSetup: 'Configuración de Dominio',
      branding: 'Marca',
      brandedMobileApp: 'App Movil de Marca',
      courses: 'Cursos',
      offers: 'Ofertas',
      communities: 'Comunidades',
      groups: 'Grupos',
      credentials: 'Credenciales',
      gokollabMarketplace: 'Marketplace Gokollab',
      mediaStorage: 'Almacenamiento Multimedia',
      requests: 'Solicitudes',
      reviews: 'Reseñas',
      videoTestimonials: 'Testimonios en Video',
      widgets: 'Widgets',
      listings: 'Directorios',
      gbpOptimization: 'Optimización GBP',
      customReports: 'Reportes Personalizados',
      googleAdsReport: 'Reporte Google Ads',
      metaAdsReport: 'Reporte Meta Ads',
      attributionReport: 'Reporte de Atribución',
      callReport: 'Reporte de Llamadas',
      appointmentReport: 'Reporte de Citas',
      localMarketingAudit: 'Auditoría Local',
      allApps: 'Todas las Apps',
      installedApps: 'Apps Instaladas',
      appReselling: 'Reventa de Apps',
      aiAgents: 'Agentes de IA',
      earnings: 'Ganancias',
      supportTickets: 'Tickets de Soporte',
      collections: 'Colecciones',
      plansLimits: 'Planes y Límites',
      usageDashboard: 'Panel de Uso',
      aiSetup: 'Configuración de IA',
      mySnapshots: 'Mis Snapshots',
      importedSnapshots: 'Snapshots Importados',
      sharedSnapshots: 'Snapshots Compartidos',
      snapshotTemplates: 'Plantillas de Snapshot',
      subscription: 'Suscripción',
      usage: 'Uso',
      marketplace: 'Marketplace',
      allTemplates: 'Todas las Plantillas',
      myTemplates: 'Mis Plantillas',
      sharedWithMe: 'Compartidos Conmigo',
    },
    commandPalette: {
      title: 'Búsqueda Global',
      placeholders: [
        'Buscar contactos, módulos o ajustes...',
        'Ir a Embudos, Flujos o Calendarios...',
        'Buscar en CRM Alto Nivel...',
      ],
      filterAll: 'Todo',
      filterApps: 'Apps',
      filterNavigation: 'Navegación',
      voiceListening: 'Escuchando comando de voz...',
      voiceUnavailable: 'Reconocimiento de voz no disponible en este navegador.',
      noResults: 'No se encontraron resultados para tu búsqueda.',
      footerHint: 'Usa las flechas para navegar, Enter para abrir y Esc para cerrar.',
    },
    quickActionCards: {
      add_contact: { title: 'Agregar Contacto', subtitle: 'Crear nuevo lead o cliente' },
      book_appointment: { title: 'Agendar Cita', subtitle: 'Reunión rápida en calendario' },
      book_service_appointment: { title: 'Agendar Servicio', subtitle: 'Sesión vinculada al catálogo' },
      book_rental_appointment: { title: 'Agendar Reserva', subtitle: 'Reserva por periodo o unidad' },
      send_review_request: { title: 'Solicitar Reseña', subtitle: 'Enviar enlace por SMS o Correo' },
      create_opportunity: { title: 'Crear Oportunidad', subtitle: 'Nuevo trato en el pipeline' },
    },
    quickActionModal: {
      scheduledTitle: 'Acción Rápida',
      scheduledDesc: 'Flujo rápido listo en el shell global. Los formularios completos se conectan en los sprints dedicados.',
      close: 'Cerrar',
      saveDraft: 'Guardar borrador',
      draftSaved: 'Borrador guardado para esta subcuenta.',
    },
    header: {
      walletTooltip: 'Créditos de Billetera',
      dialerTooltip: 'Marcador Web',
      askAiTooltip: 'Asistente Ask AI',
      changelogTooltip: 'Novedades y Changelog',
      notificationsTooltip: 'Notificaciones',
      profileTooltip: 'Menu de Perfil',
    },
    walletDrawer: {
      title: 'Créditos de Billetera',
      subtitle: 'Saldo en tiempo real para SMS, llamadas, correo y uso de IA.',
      progressLabel: 'CRÉDITOS DE BILLETERA',
      spendHeading: 'USA TUS CRÉDITOS',
      moreWays: 'Más formas de usar créditos',
      openFullWallet: 'Abrir billetera completa',
      balanceLabel: 'Saldo disponible',
      aiLimitLabel: 'Límite mensual de IA',
      autoRechargeOn: 'Recarga automática activa',
      autoRechargeOff: 'Recarga automática desactivada',
      items: [
        { title: 'SMS y WhatsApp', desc: 'Envia campañas y seguimientos automáticos' },
        { title: 'Voice AI y Marcador', desc: 'Llama a tus leads desde el navegador' },
        { title: 'Email Marketing', desc: 'Secuencias y boletines segmentados' },
        { title: 'Agentes de IA', desc: 'Calificación y respuestas inteligentes 24/7' },
      ],
    },
    dialer: {
      title: 'Marcador Web',
      available: 'Disponible',
      busy: 'Ocupado',
      fromLabel: 'Desde:',
      keypad: 'Teclado',
      recentCalls: 'Recientes',
      contacts: 'Contactos',
      callBtn: 'Llamar',
      hangupBtn: 'Colgar',
      calling: 'Llamada simulada en curso...',
      noRecent: 'Sin llamadas recientes registradas.',
      noContacts: 'Los contactos sincronizados apareceran aquí en el Sprint 04.',
    },
    askAiDrawer: {
      title: 'Asistente Ask AI',
      subtitle: 'Copiloto contextual de esta subcuenta.',
      placeholder: 'Pregunta algo o escribe @ para mencionar un recurso...',
      send: 'Enviar',
      askBeforeChanges: 'Preguntar antes de cambiar',
      openFullWorkspace: 'Abrir Ask AI completo',
      samplePrompt1: 'Resumir el estado de esta subcuenta',
      samplePrompt2: '¿Cómo conectar mis embudos de Turbo-Static?',
      cannedReply: 'Opero en modo copiloto del Shell Global. El aprovisionamiento de 63 activos se habilitara en el Sprint 03.',
    },
    changelog: {
      title: 'Últimas Actualizaciones',
      seeAll: 'Ver todas las novedades',
      newBadge: 'NUEVO',
      improvedBadge: 'MEJORA',
      rssLabel: 'Feed RSS de actualizaciones',
    },
    notifications: {
      title: 'Notificaciones',
      tabSystem: 'Sistema',
      tabAlert: 'Alertas',
      markAllRead: 'Marcar todas como leidas',
      empty: 'No hay notificaciones en esta pestaña.',
    },
    profileMenu: {
      mobileQr: 'Código QR App Movil',
      qrModalTitle: 'Inicio Rápido Móvil',
      qrModalDesc: 'Escanea este código QR firmado de corta duración en la app movil.',
      qrLoading: 'Generando código QR seguro...',
      qrExpires: 'Válido por 5 minutos (token firmado).',
      language: 'Idioma',
      loginAs: 'Entrar Como',
      loginAsTitle: 'Suplantación Segura (Login As)',
      loginAsDesc: 'Todos los cambios de usuario quedan registrados en audit_logs inmutables.',
      loginAsSearch: 'Buscar usuario por nombre o correo',
      loginAsAction: 'Acceder',
      loginAsEmpty: 'No hay usuarios disponibles para suplantación.',
      impersonatingBanner: 'Sesión iniciada como',
      switchBack: 'Volver a mi cuenta',
      signOut: 'Salir',
      koreProfile: 'Perfil y 2FA',
      koreDashboard: 'Panel Kore-Base',
    },
    placeholder: {
      sprintLabel: 'Shell Global Listo',
      activeRoute: 'Ruta activa',
      locationLabel: 'Subcuenta',
      agencyLabel: 'Agencia',
      statusReadyShell: 'Navegación y subpestanas cargadas',
      statusBody: 'Esta vista integra la estructura fiel de rutas y subnavegación. La lógica completa se activara en el sprint correspondiente.',
      openSystemView: 'Abrir panel Kore-Base',
      quickJumpSettings: 'Ir a ajustes',
    },
  },
  en: {
    brandName: 'CRM Alto Nivel',
    agencyBadge: 'Agency',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
    goBack: 'Go Back',
    agencyView: 'Agency View',
    switchToAgencyView: 'Switch to Agency View',
    clickHereToSwitch: 'Click here to switch',
    searchSubAccount: 'Search for a sub-account',
    allAccounts: 'ALL ACCOUNTS',
    noAccountsFound: 'No sub-accounts found.',
    pinAccount: 'Pin sub-account',
    unpinAccount: 'Unpin sub-account',
    setDefaultHome: 'Set as default account',
    defaultHome: 'Default account',
    searchPlaceholder: 'Search',
    quickActions: 'Quick Actions',
    settingsGroups: {
      my_business: 'MY BUSINESS',
      business_services: 'BUSINESS SERVICES',
      other_settings: 'OTHER SETTINGS',
      agency_core: 'AGENCY SETTINGS',
    },
    badges: {
      beta: 'Beta',
      new: 'New',
    },
    subAccountModules: {
      launchpad: 'Ask AI',
      dashboard: 'Dashboard',
      conversations: 'Conversations',
      calendars: 'Calendars',
      contacts: 'Contacts',
      opportunities: 'Opportunities',
      payments: 'Payments',
      ai_studio: 'AI Studio',
      ai_agents: 'AI Agents',
      marketing: 'Marketing',
      automation: 'Automation',
      sites: 'Sites',
      memberships: 'Memberships',
      media_storage: 'Media Storage',
      reputation: 'Reputation',
      reporting: 'Reporting',
      app_marketplace: 'App Marketplace',
      settings: 'Settings',
    },
    agencyModules: {
      holiday_promos: 'Holiday Promos',
      ai_suite: 'AI Suite',
      ask_ai_agency: 'Ask AI',
      launchpad: 'Launchpad',
      agency_dashboard: 'Agency Dashboard',
      prospecting: 'Prospecting',
      sub_accounts: 'Sub-Accounts',
      account_snapshots: 'Account Snapshots',
      reselling: 'Reselling',
      add_ons: 'Add-Ons',
      affiliate_portal: 'Affiliate Portal',
      template_library: 'Template Library',
      partners: 'Partners',
      university: 'University',
      saas_education: 'SaaS Education',
      brand_store: 'Brand Store',
      ideas: 'Ideas',
      mobile_app: 'Mobile App',
      desktop_app: 'Desktop App',
      app_marketplace: 'App Marketplace',
    },
    subAccountSettings: {
      business_profile: 'Business Profile',
      my_profile: 'My Profile',
      billing: 'Billing',
      users: 'Users',
      opportunities_pipelines: 'Opportunities & Pipelines',
      calendars: 'Calendars',
      email_services: 'Email Services',
      phone_system: 'Phone System',
      whatsapp: 'WhatsApp',
      objects: 'Objects',
      custom_fields: 'Custom Fields',
      custom_values: 'Custom Values',
      import_data: 'Import Data',
      manage_scoring: 'Manage Scoring',
      domains_redirects: 'Domains & URL Redirects',
      external_tracking: 'External Tracking',
      integrations: 'Integrations',
      private_integrations: 'Private Integrations',
      tags: 'Tags',
      labs: 'Labs',
      audit_logs: 'Audit Logs',
      brand_boards: 'Brand Boards',
      ai_engine: 'AI Engine (System)',
    },
    agencySettings: {
      my_profile: 'My Profile',
      company: 'Company',
      team: 'Team',
      billing: 'Billing',
      stripe: 'Stripe',
      reselling: 'Reselling',
      compliance: 'Compliance',
      phone_integration: 'Phone Integration',
      email_services: 'Email Services',
      system_emails: 'System Emails',
      announcements: 'Announcements',
      custom_menu_links: 'Custom Menu Links',
      affiliate: 'Affiliate',
      api_keys: 'API Keys',
      private_integrations: 'Private Integrations',
      audit_logs: 'Audit Logs',
      security: 'Security',
      labs: 'Labs',
      media_storage_usage: 'Media Storage Usage',
      workflow_settings: 'Workflow Settings',
      reviews_in_conversation: 'Reviews in Conversation',
      ai_engine: 'AI Engine (System)',
    },
    subNav: {
      askAi: 'Ask AI',
      dashboard: 'Dashboard',
      systemOverview: 'System Overview',
      conversations: 'Conversations',
      manualActions: 'Manual Actions',
      snippets: 'Snippets',
      triggerLinks: 'Trigger Links',
      analytics: 'Analytics',
      settings: 'Settings',
      calendarView: 'Calendar view',
      appointmentListView: 'Appointment list view',
      calendarSettings: 'Calendar settings',
      smartLists: 'Smart Lists',
      bulkActions: 'Bulk Actions',
      restore: 'Restore',
      tasks: 'Tasks',
      companies: 'Companies',
      customFields: 'Custom Fields',
      opportunities: 'Opportunities',
      forecast: 'Forecast',
      pipelines: 'Pipelines',
      invoicesEstimates: 'Invoices & Estimates',
      allInvoices: 'All Invoices',
      recurringInvoices: 'Recurring Invoices',
      estimates: 'Estimates',
      invoiceSettings: 'Invoice & Estimate Settings',
      documentsContracts: 'Documents & Contracts',
      allDocumentsContracts: 'All Documents & Contracts',
      templates: 'Templates',
      orders: 'Orders',
      subscriptions: 'Subscriptions',
      paymentLinks: 'Payment Links',
      transactions: 'Transactions',
      products: 'Products',
      coupons: 'Coupons',
      giftCards: 'Gift Cards',
      integrations: 'Integrations',
      aiStudio: 'AI Studio',
      managedAgents: 'Managed Agents',
      voiceAi: 'Voice AI',
      conversationAi: 'Conversation AI',
      knowledgeBase: 'Knowledge Base',
      agentTemplates: 'Agent Templates',
      contentAi: 'Content AI',
      agentLogs: 'Agent Logs',
      aiUsage: 'AI Usage',
      socialPlanner: 'Social Planner',
      emails: 'Emails',
      countdownTimers: 'Countdown Timers',
      affiliateManager: 'Affiliate Manager',
      campaigns: 'Campaigns',
      affiliates: 'Affiliates',
      payouts: 'Payouts',
      media: 'Media',
      brandBoards: 'Brand Boards',
      adManager: 'Ad Manager',
      prospecting: 'Prospecting',
      workflows: 'Workflows',
      overview: 'Overview',
      globalWorkflowSettings: 'Global Workflow Settings',
      funnels: 'Funnels',
      websites: 'Websites',
      stores: 'Stores',
      webinars: 'Webinars',
      blogs: 'Blogs',
      wordpress: 'WordPress',
      clientPortal: 'Client Portal',
      forms: 'Forms',
      surveys: 'Surveys',
      quizzes: 'Quizzes',
      chatWidget: 'Chat Widget',
      qrCodes: 'QR Codes',
      domainSetup: 'Domain Setup',
      branding: 'Branding',
      brandedMobileApp: 'Branded Mobile App',
      courses: 'Courses',
      offers: 'Offers',
      communities: 'Communities',
      groups: 'Groups',
      credentials: 'Credentials',
      gokollabMarketplace: 'Gokollab Marketplace',
      mediaStorage: 'Media Storage',
      requests: 'Requests',
      reviews: 'Reviews',
      videoTestimonials: 'Video Testimonials',
      widgets: 'Widgets',
      listings: 'Listings',
      gbpOptimization: 'GBP Optimization',
      customReports: 'Custom reports',
      googleAdsReport: 'Google Ads report',
      metaAdsReport: 'Meta Ads report',
      attributionReport: 'Attribution report',
      callReport: 'Call report',
      appointmentReport: 'Appointment report',
      localMarketingAudit: 'Local Marketing Audit',
      allApps: 'All Apps',
      installedApps: 'Installed Apps',
      appReselling: 'App Reselling',
      aiAgents: 'AI Agents',
      earnings: 'Earnings',
      supportTickets: 'Support Tickets',
      collections: 'Collections',
      plansLimits: 'Plans & Limits',
      usageDashboard: 'Usage Dashboard',
      aiSetup: 'AI Setup',
      mySnapshots: 'My snapshots',
      importedSnapshots: 'Imported snapshots',
      sharedSnapshots: 'Shared snapshots',
      snapshotTemplates: 'Snapshot templates',
      subscription: 'Subscription',
      usage: 'Usage',
      marketplace: 'Marketplace',
      allTemplates: 'All templates',
      myTemplates: 'My templates',
      sharedWithMe: 'Shared with me',
    },
    commandPalette: {
      title: 'Global Search',
      placeholders: [
        'Search contacts, modules, or settings...',
        'Jump to Funnels, Workflows, or Calendars...',
        'Search CRM Alto Nivel...',
      ],
      filterAll: 'All',
      filterApps: 'Apps',
      filterNavigation: 'Navigation',
      voiceListening: 'Listening for voice command...',
      voiceUnavailable: 'Voice recognition is unavailable in this browser.',
      noResults: 'No results found for your search.',
      footerHint: 'Use arrow keys to navigate, Enter to open, and Esc to close.',
    },
    quickActionCards: {
      add_contact: { title: 'Add a Contact', subtitle: 'Create new lead or client' },
      book_appointment: { title: 'Book an Appointment', subtitle: 'Quick calendar meeting' },
      book_service_appointment: { title: 'Book a Service Appointment', subtitle: 'Catalog service session' },
      book_rental_appointment: { title: 'Book a Rental Appointment', subtitle: 'Reserve by date or resource' },
      send_review_request: { title: 'Send a Review Request', subtitle: 'Send link via SMS or Email' },
      create_opportunity: { title: 'Create an Opportunity', subtitle: 'New deal in pipeline' },
    },
    quickActionModal: {
      scheduledTitle: 'Quick Action',
      scheduledDesc: 'Quick action entry point ready inside the global shell. Full interactive forms connect in the dedicated sprints.',
      close: 'Close',
      saveDraft: 'Save draft',
      draftSaved: 'Draft recorded for this sub-account.',
    },
    header: {
      walletTooltip: 'Wallet Credits',
      dialerTooltip: 'Web Dialer',
      askAiTooltip: 'Ask AI Assistant',
      changelogTooltip: 'Latest Updates',
      notificationsTooltip: 'Notifications',
      profileTooltip: 'Profile Menu',
    },
    walletDrawer: {
      title: 'Wallet Credits',
      subtitle: 'Live balance for SMS, calls, email, and AI usage.',
      progressLabel: 'WALLET CREDITS',
      spendHeading: 'SPEND YOUR CREDITS',
      moreWays: 'More ways to use credits',
      openFullWallet: 'Open full wallet',
      balanceLabel: 'Available balance',
      aiLimitLabel: 'Monthly AI limit',
      autoRechargeOn: 'Auto-recharge active',
      autoRechargeOff: 'Auto-recharge disabled',
      items: [
        { title: 'SMS & WhatsApp', desc: 'Send campaigns and automated follow-ups' },
        { title: 'Voice AI & Dialer', desc: 'Call leads directly from the browser' },
        { title: 'Email Marketing', desc: 'Segmented sequences and newsletters' },
        { title: 'AI Agents', desc: 'Qualification and smart 24/7 replies' },
      ],
    },
    dialer: {
      title: 'Web Dialer',
      available: 'Available',
      busy: 'Busy',
      fromLabel: 'From:',
      keypad: 'Keypad',
      recentCalls: 'Recent Calls',
      contacts: 'Contacts',
      callBtn: 'Call',
      hangupBtn: 'Hang up',
      calling: 'Simulated call in progress...',
      noRecent: 'No recent calls recorded.',
      noContacts: 'Synced contacts will appear here in Sprint 04.',
    },
    askAiDrawer: {
      title: 'Ask AI Assistant',
      subtitle: 'Contextual copilot for this sub-account.',
      placeholder: 'Ask anything or type @ to mention an asset...',
      send: 'Send',
      askBeforeChanges: 'Ask before changes',
      openFullWorkspace: 'Open full Ask AI workspace',
      samplePrompt1: 'Summarize this sub-account status',
      samplePrompt2: 'How do I connect my Turbo-Static funnels?',
      cannedReply: 'Running in Global Shell copilot mode. Automated 63-asset provisioning ships in Sprint 03.',
    },
    changelog: {
      title: 'Latest Updates',
      seeAll: 'See all changes',
      newBadge: 'NEW',
      improvedBadge: 'IMPROVED',
      rssLabel: 'Updates RSS feed',
    },
    notifications: {
      title: 'Notifications',
      tabSystem: 'System',
      tabAlert: 'Alert',
      markAllRead: 'Mark all as read',
      empty: 'No notifications in this tab.',
    },
    profileMenu: {
      mobileQr: 'Mobile App QR Code',
      qrModalTitle: 'Quick Mobile Login',
      qrModalDesc: 'Scan this short-lived signed QR code in the mobile app.',
      qrLoading: 'Generating secure QR code...',
      qrExpires: 'Valid for 5 minutes (signed token).',
      language: 'Language',
      loginAs: 'Login As',
      loginAsTitle: 'Secure Impersonation (Login As)',
      loginAsDesc: 'Every user switch is recorded in immutable audit_logs.',
      loginAsSearch: 'Search user by name or email',
      loginAsAction: 'Switch',
      loginAsEmpty: 'No users available for impersonation.',
      impersonatingBanner: 'Impersonating session as',
      switchBack: 'Switch back to my account',
      signOut: 'Signout',
      koreProfile: 'Profile & 2FA',
      koreDashboard: 'Kore-Base Dashboard',
    },
    placeholder: {
      sprintLabel: 'Global Shell Ready',
      activeRoute: 'Active route',
      locationLabel: 'Sub-Account',
      agencyLabel: 'Agency',
      statusReadyShell: 'Navigation and sub-tabs loaded',
      statusBody: 'This view renders the faithful route and sub-navigation shell. Full module workflows activate in the corresponding roadmap sprint.',
      openSystemView: 'Open Kore-Base panel',
      quickJumpSettings: 'Go to settings',
    },
  },
};

export function getCrmShellTranslations(locale?: string | null): CrmShellTranslations {
  if (!locale) return CRM_SHELL_TRANSLATIONS['pt-BR'];
  const lowered = locale.trim().toLowerCase();
  if (lowered.startsWith('es')) return CRM_SHELL_TRANSLATIONS.es;
  if (lowered.startsWith('en')) return CRM_SHELL_TRANSLATIONS.en;
  return CRM_SHELL_TRANSLATIONS['pt-BR'];
}

export interface ResolvedSubAccountRoute {
  mode: 'sub_account' | 'sub_account_settings';
  moduleKey: CrmModuleKey;
  settingKey?: SubAccountSettingsKey;
  canonicalSubPath: string;
}

export interface ResolvedAgencyRoute {
  mode: 'agency' | 'agency_settings';
  moduleKey: CrmAgencyModuleKey;
  settingKey?: AgencySettingsKey;
  canonicalSubPath: string;
}

const SUB_ACCOUNT_PREFIX_ALIASES: Array<{
  prefix: string;
  moduleKey: CrmModuleKey;
  canonicalWhenExact?: string;
}> = [
  { prefix: '/ai-studio', moduleKey: 'ai_studio', canonicalWhenExact: '/vibe' },
  { prefix: '/vibe', moduleKey: 'ai_studio' },
  { prefix: '/launchpad', moduleKey: 'launchpad', canonicalWhenExact: '/ask-ai' },
  { prefix: '/ask-ai', moduleKey: 'launchpad' },
  { prefix: '/dashboard', moduleKey: 'dashboard' },
  { prefix: '/conversations', moduleKey: 'conversations' },
  { prefix: '/calendars', moduleKey: 'calendars' },
  { prefix: '/contacts', moduleKey: 'contacts' },
  { prefix: '/tasks', moduleKey: 'contacts' },
  { prefix: '/businesses', moduleKey: 'contacts' },
  { prefix: '/opportunities', moduleKey: 'opportunities' },
  { prefix: '/payments', moduleKey: 'payments' },
  { prefix: '/ai-agents', moduleKey: 'ai_agents' },
  { prefix: '/marketing', moduleKey: 'marketing' },
  { prefix: '/automation', moduleKey: 'automation' },
  { prefix: '/sites', moduleKey: 'sites', canonicalWhenExact: '/funnels-websites/funnels' },
  { prefix: '/funnels-websites', moduleKey: 'sites' },
  { prefix: '/analytics', moduleKey: 'sites' },
  { prefix: '/blogs', moduleKey: 'sites' },
  { prefix: '/wordpress', moduleKey: 'sites' },
  { prefix: '/form-builder', moduleKey: 'sites' },
  { prefix: '/survey-builder', moduleKey: 'sites' },
  { prefix: '/quiz-builder', moduleKey: 'sites' },
  { prefix: '/qr-codes', moduleKey: 'sites' },
  { prefix: '/memberships', moduleKey: 'memberships' },
  { prefix: '/media-storage', moduleKey: 'media_storage' },
  { prefix: '/reputation', moduleKey: 'reputation' },
  { prefix: '/reporting', moduleKey: 'reporting' },
  { prefix: '/integration', moduleKey: 'app_marketplace' },
  { prefix: '/marketplace', moduleKey: 'app_marketplace' },
];

export function resolveSubAccountRoute(rawSubPath: string): ResolvedSubAccountRoute {
  const cleaned = (rawSubPath || '/dashboard').replace(/\/+$/, '') || '/dashboard';

  if (cleaned === '/settings' || cleaned.startsWith('/settings/') || cleaned === '/crm-settings') {
    const exactSetting = SUB_ACCOUNT_SETTINGS_NAV.find(
      (s) => s.path === cleaned || cleaned.startsWith(`${s.path}/`)
    );
    const settingKey: SubAccountSettingsKey = exactSetting?.key ?? 'business_profile';
    return {
      mode: 'sub_account_settings',
      moduleKey: 'settings',
      settingKey,
      canonicalSubPath: exactSetting ? cleaned : '/settings/company',
    };
  }

  for (const mod of SUB_ACCOUNT_NAV_MODULES) {
    if (mod.key === 'settings') continue;
    const exactMatch =
      cleaned === mod.path ||
      mod.tabs.some(
        (tb) => tb.path === cleaned || Boolean(tb.dropdown?.some((d) => d.path === cleaned))
      );
    if (exactMatch) {
      return {
        mode: 'sub_account',
        moduleKey: mod.key,
        canonicalSubPath: cleaned,
      };
    }
  }

  for (const alias of SUB_ACCOUNT_PREFIX_ALIASES) {
    if (cleaned === alias.prefix || cleaned.startsWith(`${alias.prefix}/`)) {
      const canonicalSubPath =
        alias.canonicalWhenExact && cleaned === alias.prefix ? alias.canonicalWhenExact : cleaned;
      return {
        mode: 'sub_account',
        moduleKey: alias.moduleKey,
        canonicalSubPath,
      };
    }
  }

  return {
    mode: 'sub_account',
    moduleKey: 'dashboard',
    canonicalSubPath: '/dashboard',
  };
}

export function resolveAgencyRoute(rawSubPath: string): ResolvedAgencyRoute {
  const cleaned = (rawSubPath || '/dashboard').replace(/\/+$/, '') || '/dashboard';

  if (cleaned === '/settings' || cleaned.startsWith('/settings/')) {
    const exactSetting = AGENCY_SETTINGS_NAV.find(
      (item) => item.path === cleaned || cleaned.startsWith(`${item.path}/`)
    );
    const settingKey: AgencySettingsKey =
      exactSetting?.key ?? (cleaned === '/settings/reselling' ? 'reselling' : 'my_profile');
    return {
      mode: 'agency_settings',
      moduleKey: 'agency_dashboard',
      settingKey,
      canonicalSubPath: exactSetting ? cleaned : '/settings/profile',
    };
  }

  for (const mod of AGENCY_NAV_MODULES) {
    if (
      cleaned === mod.path ||
      cleaned.startsWith(`${mod.path}/`) ||
      mod.tabs.some(
        (tb) =>
          tb.path === cleaned ||
          cleaned.startsWith(`${tb.path}/`) ||
          Boolean(tb.dropdown?.some((d) => d.path === cleaned || cleaned.startsWith(`${d.path}/`)))
      )
    ) {
      return {
        mode: 'agency',
        moduleKey: mod.key,
        canonicalSubPath: cleaned,
      };
    }
  }

  return {
    mode: 'agency',
    moduleKey: 'agency_dashboard',
    canonicalSubPath: '/dashboard',
  };
}

export function isValidAdminSpaRoute(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const staticPaths = new Set([
    '/',
    '/login',
    '/es',
    '/en',
    '/dashboard',
    '/workspace',
    '/users',
    '/settings',
    '/profile',
  ]);
  if (staticPaths.has(normalized)) return true;
  if (normalized === '/v2/agency' || normalized.startsWith('/v2/agency/')) {
    return /^\/v2\/agency(\/[A-Za-z0-9._~-]+)*$/.test(normalized);
  }
  if (normalized.startsWith('/v2/location/')) {
    return /^\/v2\/location\/[A-Za-z0-9._-]+(\/[A-Za-z0-9._~-]+)*$/.test(normalized);
  }
  if (normalized.startsWith('/widget/booking/')) {
    return /^\/widget\/booking\/[A-Za-z0-9._-]+$/.test(normalized);
  }
  return false;
}
