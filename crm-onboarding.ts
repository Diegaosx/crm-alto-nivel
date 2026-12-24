import { Locale } from './types';

export type OnboardingUsageModelKey =
  | 'run_own_business'
  | 'marketing_agency'
  | 'saas_business'
  | 'freelancer_consultant';

export type OnboardingIndustryKey =
  | 'real_estate'
  | 'health_wellness'
  | 'home_services'
  | 'financial_services'
  | 'coaching_consulting'
  | 'ecommerce'
  | 'legal'
  | 'automotive'
  | 'restaurant_hospitality'
  | 'other';

export type OnboardingClientVolumeKey =
  | 'just_starting'
  | '1_10'
  | '11_50'
  | '50_plus';

export type OnboardingAssetCategoryKey =
  | 'email_templates'
  | 'text_email_templates'
  | 'workflow_automations'
  | 'funnels_websites'
  | 'forms'
  | 'conversation_ai'
  | 'pipelines'
  | 'calendar_groups'
  | 'calendars'
  | 'voice_ai_agents'
  | 'custom_fields'
  | 'custom_values'
  | 'tags'
  | 'review_settings'
  | 'contact_detail_views'
  | 'dashboards'
  | 'knowledge_bases';

export interface OnboardingToolOption {
  id: string;
  name: string;
  shortCode: string;
  accentColor: string;
  featured: boolean;
}

export interface OnboardingAssetItem {
  id: string;
  name: string;
  destination: string;
  source: 'crm_native' | 'turbo_static';
  isExample?: boolean;
}

export interface OnboardingAssetCategoryManifest {
  key: OnboardingAssetCategoryKey;
  order: number;
  count: number;
  destination: string;
  source: 'crm_native' | 'turbo_static';
  items: OnboardingAssetItem[];
}

export interface OnboardingAssetsManifest {
  industry: OnboardingIndustryKey;
  locale: Locale;
  totalCount: number;
  categoriesCount: number;
  provisionedAt: string;
  turboStaticSynced: boolean;
  turboStaticSiteId: string | null;
  categories: OnboardingAssetCategoryManifest[];
}

export interface OnboardingAnswers {
  usageModel?: OnboardingUsageModelKey;
  industry?: OnboardingIndustryKey;
  clientVolume?: OnboardingClientVolumeKey;
  currentTools?: string[];
  toolsSkipped?: boolean;
}

export interface OnboardingQuickWinRecords {
  contacts: Array<{
    id: string;
    name: string;
    email?: string;
    phone?: string;
    source: string;
    createdAt: string;
  }>;
  calendars: Array<{
    id: string;
    name: string;
    durationMinutes: number;
    type: 'personal';
    bookingPath: string;
    createdAt: string;
  }>;
  pipelines: Array<{
    id: string;
    name: string;
    stages: string[];
    createdAt: string;
  }>;
  skippedWins: Array<'contact' | 'calendar' | 'pipeline'>;
}

export interface OnboardingChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  createdAt: string;
  provider?: string;
  model?: string;
  liveApiUsed?: boolean;
}

export interface OnboardingWalletChecklistItem {
  key: 'welcome_credit' | 'quick_win_bonus' | 'onboarding_call_bonus' | 'trial_skip_bonus';
  amountCents: number;
  completed: boolean;
  isStarter: boolean;
}

export interface OnboardingI18nBundle {
  sidebar: {
    openSidebar: string;
    closeSidebar: string;
    newChat: string;
    historyTitle: string;
    currentSession: string;
    emptyHistory: string;
  };
  welcome: {
    badge: string;
    greetingTemplate: string;
    subtitle: string;
    domainFallback: string;
  };
  actions: {
    change: string;
    skip: string;
    skipForNow: string;
    submit: string;
    continueBtn: string;
    cancel: string;
    close: string;
    copy: string;
    copied: string;
    send: string;
    chatPlaceholder: string;
  };
  questions: {
    q1Title: string;
    q1Options: Record<OnboardingUsageModelKey, string>;
    q2Title: string;
    q2Context: string;
    q2Options: Record<OnboardingIndustryKey, string>;
    q3Title: string;
    q3Context: string;
    q3Options: Record<OnboardingClientVolumeKey, string>;
    q4Title: string;
    q4SearchPlaceholder: string;
    q4NoResults: string;
    q4SelectedSuffix: string;
    q4SkippedLabel: string;
    q4ConfirmBtn: string;
  };
  provisioning: {
    settingUpTitle: string;
    assetsAddedBadgeTemplate: string;
    stage1Label: string;
    stage1DescTemplate: string;
    stage2LabelTemplate: string;
    stage2Desc: string;
    stage3Label: string;
    stage3Desc: string;
    compactTitleTemplate: string;
    compactSubtitle: string;
    seeWhatWeAdded: string;
    turboStaticSyncedNote: string;
    turboStaticLocalNote: string;
  };
  modal: {
    eyebrow: string;
    titleTemplate: string;
    subtitle: string;
    starterCreditFooter: string;
    letsBuild: string;
    turboStaticBadge: string;
    exampleBadge: string;
    destinationLabel: string;
  };
  assetCategories: Record<OnboardingAssetCategoryKey, string>;
  quickWins: {
    stepLabelTemplate: string;
    completeBadge: string;
    skippedBadge: string;
    incentiveBadge: string;
    watchHowItWorks: string;
    videoModalTitle: string;
    videoModalBody: string;
    win1Title: string;
    win1ImportTitleTemplate: string;
    win1ImportSubtitle: string;
    win1ManualTitle: string;
    win1ManualSubtitle: string;
    win1NameLabel: string;
    win1EmailLabel: string;
    win1PhoneLabel: string;
    win1CompleteTitleTemplate: string;
    win1CompleteMeta: string;
    win1ValidationError: string;
    win2Title: string;
    win2DefaultName: string;
    win2CompleteMeta: string;
    win2ViewLink: string;
    win2PreviewHint: string;
    win3Title: string;
    win3DefaultName: string;
    win3CompleteMetaTemplate: string;
    bonusUnlockedTitle: string;
    bonusUnlockedBody: string;
    summaryTitleTemplate: string;
    summaryContactLabel: string;
    summaryContactAction: string;
    summaryPipelineLabel: string;
    summaryPipelineAction: string;
    summaryCalendarLabel: string;
    summaryCalendarAction: string;
    recommendedNextEyebrow: string;
    recommendedNextTitle: string;
    recommendedNextMeta: string;
    notNow: string;
    joinOnboardingCall: string;
    callBookedNote: string;
  };
  rightRail: {
    callCardTitle: string;
    callCardAmount: string;
    callCardMeta: string;
    callCardBtn: string;
    callCardDone: string;
    walletCardTitle: string;
    checklistHeaderTemplate: string;
    checklistSteps: Record<
      'welcome_credit' | 'quick_win_bonus' | 'onboarding_call_bonus' | 'trial_skip_bonus',
      { title: string; subtitle: string; actionLabel?: string }
    >;
    skipTrialNote: string;
  };
  chatResponses: {
    contactHint: string;
    calendarHint: string;
    pipelineHint: string;
    assetsHintTemplate: string;
    pendingQuestionsTemplate: string;
    pendingProvisioningTemplate: string;
    genericReply: string;
  };
}

export const ONBOARDING_USAGE_MODELS: OnboardingUsageModelKey[] = [
  'run_own_business',
  'marketing_agency',
  'saas_business',
  'freelancer_consultant',
];

export const ONBOARDING_INDUSTRIES: OnboardingIndustryKey[] = [
  'real_estate',
  'health_wellness',
  'home_services',
  'financial_services',
  'coaching_consulting',
  'ecommerce',
  'legal',
  'automotive',
  'restaurant_hospitality',
  'other',
];

export const ONBOARDING_CLIENT_VOLUMES: OnboardingClientVolumeKey[] = [
  'just_starting',
  '1_10',
  '11_50',
  '50_plus',
];

export const ONBOARDING_TOOL_OPTIONS: OnboardingToolOption[] = [
  { id: 'calendly', name: 'Calendly', shortCode: 'Ca', accentColor: '#006bff', featured: true },
  { id: 'wordpress', name: 'WordPress', shortCode: 'WP', accentColor: '#21759b', featured: true },
  { id: 'clickfunnels', name: 'ClickFunnels', shortCode: 'CF', accentColor: '#e95623', featured: true },
  { id: 'mailchimp', name: 'Mailchimp', shortCode: 'MC', accentColor: '#d97706', featured: true },
  { id: 'activecampaign', name: 'ActiveCampaign', shortCode: 'AC', accentColor: '#2563eb', featured: true },
  { id: 'wix', name: 'Wix', shortCode: 'Wx', accentColor: '#0f172a', featured: true },
  { id: 'hubspot', name: 'HubSpot', shortCode: 'HS', accentColor: '#ea580c', featured: true },
  { id: 'squarespace', name: 'Squarespace', shortCode: 'Sq', accentColor: '#1e293b', featured: true },
  { id: 'pipedrive', name: 'Pipedrive', shortCode: 'Pd', accentColor: '#15803d', featured: false },
  { id: 'salesforce', name: 'Salesforce', shortCode: 'SF', accentColor: '#0284c7', featured: false },
  { id: 'rd_station', name: 'RD Station', shortCode: 'RD', accentColor: '#0d9488', featured: false },
  { id: 'zoho', name: 'Zoho', shortCode: 'Zh', accentColor: '#dc2626', featured: false },
  { id: 'typeform', name: 'Typeform', shortCode: 'Tf', accentColor: '#334155', featured: false },
  { id: 'keap', name: 'Keap', shortCode: 'Kp', accentColor: '#16a34a', featured: false },
  { id: 'kajabi', name: 'Kajabi', shortCode: 'Kj', accentColor: '#4f46e5', featured: false },
];

export const ONBOARDING_ASSET_CATEGORY_ORDER: Array<{
  key: OnboardingAssetCategoryKey;
  count: number;
  destination: string;
  source: 'crm_native' | 'turbo_static';
}> = [
  { key: 'email_templates', count: 3, destination: 'Marketing > Emails > Templates', source: 'crm_native' },
  { key: 'text_email_templates', count: 2, destination: 'Conversations > Snippets', source: 'crm_native' },
  { key: 'workflow_automations', count: 7, destination: 'Automation > Workflows', source: 'crm_native' },
  { key: 'funnels_websites', count: 3, destination: 'Sites > Funnels & Websites (Turbo-Static)', source: 'turbo_static' },
  { key: 'forms', count: 1, destination: 'Sites > Forms (Turbo-Static)', source: 'turbo_static' },
  { key: 'conversation_ai', count: 1, destination: 'AI Agents > Conversation AI', source: 'crm_native' },
  { key: 'pipelines', count: 2, destination: 'Opportunities > Pipelines', source: 'crm_native' },
  { key: 'calendar_groups', count: 1, destination: 'Calendars > Settings > Groups', source: 'crm_native' },
  { key: 'calendars', count: 2, destination: 'Calendars', source: 'crm_native' },
  { key: 'voice_ai_agents', count: 1, destination: 'AI Agents > Voice AI', source: 'crm_native' },
  { key: 'custom_fields', count: 30, destination: 'Settings > Custom Fields', source: 'crm_native' },
  { key: 'custom_values', count: 3, destination: 'Settings > Custom Values', source: 'crm_native' },
  { key: 'tags', count: 3, destination: 'Settings > Tags', source: 'crm_native' },
  { key: 'review_settings', count: 1, destination: 'Reputation > Settings', source: 'crm_native' },
  { key: 'contact_detail_views', count: 1, destination: 'Contacts > Detail View Layout', source: 'crm_native' },
  { key: 'dashboards', count: 1, destination: 'Dashboard (Example)', source: 'crm_native' },
  { key: 'knowledge_bases', count: 1, destination: 'AI Agents > Knowledge Base', source: 'crm_native' },
];

export const ONBOARDING_TOTAL_ASSETS_COUNT = ONBOARDING_ASSET_CATEGORY_ORDER.reduce(
  (acc, item) => acc + item.count,
  0
);

export const ONBOARDING_WELCOME_CREDIT_CENTS = 200;
export const ONBOARDING_QUICK_WIN_BONUS_CENTS = 1500;
export const ONBOARDING_CALL_BONUS_CENTS = 2500;
export const ONBOARDING_TRIAL_SKIP_BONUS_CENTS = 5000;

export const DEFAULT_PIPELINE_STAGES_BY_LOCALE: Record<Locale, string[]> = {
  'pt-BR': ['Novo Lead', 'Contatado', 'Qualificado', 'Proposta Enviada', 'Negociação', 'Fechado', 'Ganho'],
  es: ['Nuevo Lead', 'Contactado', 'Calificado', 'Propuesta Enviada', 'Negociación', 'Cerrado', 'Ganado'],
  en: ['New Lead', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Closed', 'Won'],
};

const ASSET_NAMES_BY_CATEGORY: Record<OnboardingAssetCategoryKey, string[]> = {
  email_templates: [
    'Welcome & First Impression',
    'Proposal Follow-Up Sequence',
    'Reactivation & Special Offer',
  ],
  text_email_templates: [
    'Quick Lead Intro Snippet',
    'Appointment Confirmation Snippet',
  ],
  workflow_automations: [
    'New Lead Instant Response',
    'Appointment Reminder 24h & 1h',
    'No-Show Rebooking Flow',
    'Missed Call Text-Back',
    'Pipeline Stage Notification',
    'Post-Service Review Request',
    'Long-Term Nurture (30 Days)',
  ],
  funnels_websites: [
    'High-Converting Lead Capture Funnel',
    'Authority Business Website',
    'Booking & Qualification Funnel',
  ],
  forms: ['Main Lead Intake Form'],
  conversation_ai: ['24/7 Front Desk Assistant'],
  pipelines: ['Sales Pipeline', 'Client Onboarding Pipeline'],
  calendar_groups: ['Core Team Schedules'],
  calendars: ['Discovery Call (30 min)', 'Strategy Consultation (45 min)'],
  voice_ai_agents: ['Inbound Qualification Voice Agent'],
  custom_fields: [
    'Lead Source Detail',
    'Budget Range',
    'Preferred Contact Channel',
    'Service Interest',
    'Project Timeline',
    'Company Size',
    'Annual Revenue Estimate',
    'Decision Maker Name',
    'Decision Maker Role',
    'Urgency Score',
    'Referral Partner',
    'Primary Pain Point',
    'Desired Outcome',
    'Current Tool Stack',
    'Consultation Notes',
    'Follow-Up Date',
    'Last Campaign ID',
    'UTM Source',
    'UTM Medium',
    'UTM Campaign',
    'UTM Content',
    'UTM Term',
    'Consent SMS Status',
    'Consent Email Status',
    'WhatsApp Opt-In',
    'Account Tier',
    'Estimated Deal Value',
    'Competitor Mentioned',
    'Onboarding Phase',
    'Customer Health Score',
  ],
  custom_values: [
    'company_booking_link',
    'company_support_email',
    'company_review_url',
  ],
  tags: ['new-lead', 'booked-call', 'customer-won'],
  review_settings: ['Automated Google Review Request Config'],
  contact_detail_views: ['360 Lead & Deal Layout'],
  dashboards: ['Executive Overview Dashboard (Example)'],
  knowledge_bases: ['Business FAQ & Services Knowledge Base'],
};

export const CRM_ONBOARDING_TRANSLATIONS: Record<Locale, OnboardingI18nBundle> = {
  'pt-BR': {
    sidebar: {
      openSidebar: 'Abrir barra lateral',
      closeSidebar: 'Recolher barra lateral',
      newChat: 'Nova conversa',
      historyTitle: 'Conversas recentes',
      currentSession: 'Configuração inicial',
      emptyHistory: 'Nenhuma conversa anterior ainda.',
    },
    welcome: {
      badge: 'ASSISTENTE DE ONBOARDING',
      greetingTemplate: 'Olá {name}, bem-vindo! Sou seu assistente de onboarding.',
      subtitle:
        'Já analisei {domain}. Responda a algumas perguntas rápidas e vou configurar sua conta exatamente para o jeito que você trabalha.',
      domainFallback: 'seu negócio',
    },
    actions: {
      change: 'Alterar',
      skip: 'Pular',
      skipForNow: 'Pular por enquanto',
      submit: 'Enviar',
      continueBtn: 'Continuar',
      cancel: 'Cancelar',
      close: 'Fechar',
      copy: 'Copiar link',
      copied: 'Copiado',
      send: 'Enviar',
      chatPlaceholder: 'Pergunte qualquer coisa...',
    },
    questions: {
      q1Title: 'Como você planeja usar a plataforma?',
      q1Options: {
        run_own_business: 'Operar meu próprio negócio',
        marketing_agency: 'Agência de marketing',
        saas_business: 'Negócio SaaS',
        freelancer_consultant: 'Freelancer / Consultor',
      },
      q2Title: 'Qual nicho ou indústria é o seu foco principal?',
      q2Context:
        'Agora vamos identificar seu mercado. Isso me ajuda a instalar os funis, automações e modelos de e-mail mais relevantes desde o primeiro dia.',
      q2Options: {
        real_estate: 'Imobiliário',
        health_wellness: 'Saúde e bem-estar',
        home_services: 'Serviços residenciais',
        financial_services: 'Serviços financeiros',
        coaching_consulting: 'Coaching e consultoria',
        ecommerce: 'E-commerce',
        legal: 'Jurídico',
        automotive: 'Automotivo',
        restaurant_hospitality: 'Restaurantes e hotelaria',
        other: 'Outro',
      },
      q3Title: 'Quantos clientes você gerencia atualmente ou espera gerenciar?',
      q3Context:
        'Isso ajuda a dimensionar seu workspace e priorizar os passos ideais para o momento atual.',
      q3Options: {
        just_starting: 'Começando agora',
        '1_10': '1 - 10',
        '11_50': '11 - 50',
        '50_plus': '50+',
      },
      q4Title:
        'Última pergunta. Quais ferramentas você usa hoje? Isso ajuda a trazer seus contatos sem começar do zero.',
      q4SearchPlaceholder: 'Buscar ferramentas (Pipedrive, Salesforce, RD Station...)',
      q4NoResults: 'Nenhuma ferramenta encontrada.',
      q4SelectedSuffix: 'selecionada(s)',
      q4SkippedLabel: 'Configurar ferramentas depois',
      q4ConfirmBtn: 'Concluir e configurar conta',
    },
    provisioning: {
      settingUpTitle: 'Configurando sua conta',
      assetsAddedBadgeTemplate: '{count} ativos adicionados',
      stage1Label: 'LENDO SUAS RESPOSTAS',
      stage1DescTemplate: 'Personalizando a plataforma para {industry}',
      stage2LabelTemplate: 'INSTALANDO SEU KIT DE {industry}',
      stage2Desc: 'Provisionando modelos, funis, automações e campos personalizados',
      stage3Label: 'ABASTECENDO SUA CARTEIRA',
      stage3Desc: '$2 em créditos iniciais aplicados',
      compactTitleTemplate: '{count} modelos adicionados - $2 em créditos na carteira',
      compactSubtitle: 'Próximo: 3 vitórias rápidas, cerca de um minuto cada',
      seeWhatWeAdded: 'Ver o que adicionamos',
      turboStaticSyncedNote: 'Funis e formulário sincronizados com o motor Turbo-Static.',
      turboStaticLocalNote: 'Manifesto local provisionado; pronto para sincronizar com Turbo-Static.',
    },
    modal: {
      eyebrow: 'ADICIONADO À SUA CONTA',
      titleTemplate: '{count} ativos prontos para uso estão configurados!',
      subtitle: 'Tudo foi instalado com base no seu nicho e pode ser editado a qualquer momento.',
      starterCreditFooter: '$2 em créditos iniciais aplicados',
      letsBuild: 'Vamos construir',
      turboStaticBadge: 'Turbo-Static',
      exampleBadge: 'Exemplo',
      destinationLabel: 'Destino',
    },
    assetCategories: {
      email_templates: 'Modelos de e-mail',
      text_email_templates: 'Modelos de SMS e e-mail',
      workflow_automations: 'Automações de workflow',
      funnels_websites: 'Funis e sites',
      forms: 'Formulários',
      conversation_ai: 'IA de Conversa',
      pipelines: 'Pipelines',
      calendar_groups: 'Grupos de calendário',
      calendars: 'Calendários',
      voice_ai_agents: 'Agentes de IA de Voz',
      custom_fields: 'Campos personalizados',
      custom_values: 'Valores personalizados',
      tags: 'Tags',
      review_settings: 'Configurações de avaliação',
      contact_detail_views: 'Visualizações de contato',
      dashboards: 'Painéis',
      knowledge_bases: 'Bases de conhecimento',
    },
    quickWins: {
      stepLabelTemplate: 'PASSO {step} DE 3',
      completeBadge: 'CONCLUÍDO',
      skippedBadge: 'PULADO',
      incentiveBadge: '+$15 em créditos',
      watchHowItWorks: 'Ver como funciona (2 min)',
      videoModalTitle: 'Guia rápido: colocando sua sub-conta em operação',
      videoModalBody:
        'Em menos de 2 minutos você pode importar contatos da sua ferramenta atual, ativar sua agenda pública e organizar seu pipeline comercial.',
      win1Title: 'Como você quer trazer seus contatos?',
      win1ImportTitleTemplate: 'Importar de {tool}',
      win1ImportSubtitle: '5 min - Tags, responsáveis e campos personalizados preservados',
      win1ManualTitle: 'Adicionar um contato manualmente',
      win1ManualSubtitle: 'Informe nome e e-mail ou telefone que eu crio para você',
      win1NameLabel: 'Nome completo',
      win1EmailLabel: 'E-mail',
      win1PhoneLabel: 'Telefone (opcional)',
      win1CompleteTitleTemplate: '{name} adicionado',
      win1CompleteMeta: 'Contato criado e pronto para campanhas e automações.',
      win1ValidationError: 'Informe o nome e pelo menos um e-mail ou telefone.',
      win2Title: 'Qual nome você quer dar ao seu calendário?',
      win2DefaultName: 'Discovery Call',
      win2CompleteMeta: 'Calendário pessoal - reuniões de 30 min',
      win2ViewLink: 'Ver link do calendário',
      win2PreviewHint: 'Link público de agendamento gerado para sua sub-conta.',
      win3Title: 'Qual nome você quer dar ao seu pipeline?',
      win3DefaultName: 'Sales',
      win3CompleteMetaTemplate: '{count} etapas configuradas no funil comercial',
      bonusUnlockedTitle: 'Você desbloqueou $15 em créditos!',
      bonusUnlockedBody:
        'Adicionado à sua carteira — use quando quiser para comprar domínios, enviar SMS ou e-mails ou usar nossos recursos de IA.',
      summaryTitleTemplate: '{done} DE 3 CONCLUÍDOS',
      summaryContactLabel: 'Contato',
      summaryContactAction: 'Adicionar contato',
      summaryPipelineLabel: 'Pipeline',
      summaryPipelineAction: 'Criar pipeline',
      summaryCalendarLabel: 'Calendário',
      summaryCalendarAction: 'Ver link da agenda',
      recommendedNextEyebrow: 'PRÓXIMO RECOMENDADO',
      recommendedNextTitle: 'Participar da chamada de onboarding',
      recommendedNextMeta: '+$25 em créditos - 30 min - Especialista online agora - Ofertas exclusivas',
      notNow: 'Agora não',
      joinOnboardingCall: 'Entrar na chamada',
      callBookedNote: 'Bônus de +$25 creditado em sua carteira.',
    },
    rightRail: {
      callCardTitle: 'Chamada de onboarding',
      callCardAmount: '$25',
      callCardMeta: 'Sessão ao vivo de 30 min com especialista para acelerar seu lançamento.',
      callCardBtn: 'Agendar e ganhar $25',
      callCardDone: 'Bônus creditado',
      walletCardTitle: 'Créditos na carteira',
      checklistHeaderTemplate: 'CRÉDITOS NA CARTEIRA ({done}/4 - {left} restante(s))',
      checklistSteps: {
        welcome_credit: {
          title: 'Crédito de boas-vindas',
          subtitle: 'Aplicado ao criar sua conta',
        },
        quick_win_bonus: {
          title: 'Concluir qualquer ação',
          subtitle: 'Contato, calendário ou pipeline',
        },
        onboarding_call_bonus: {
          title: 'Participar da sessão ao vivo',
          subtitle: 'Setup guiado de 30 min',
          actionLabel: 'Resgatar',
        },
        trial_skip_bonus: {
          title: 'Pular trial e ativar plano pago',
          subtitle: 'Bônus exclusivo de ativação',
          actionLabel: 'Ativar',
        },
      },
      skipTrialNote: 'Bônus promocional de ativação aplicado com segurança.',
    },
    chatResponses: {
      contactHint: 'Você pode adicionar seu primeiro contato no card do Passo 1 acima (manual ou importando da sua ferramenta).',
      calendarHint: 'No Passo 2 acima você pode definir o nome da sua agenda de 30 minutos e copiar o link público.',
      pipelineHint: 'No Passo 3 acima você cria seu pipeline comercial com 7 etapas padrão prontas.',
      assetsHintTemplate: 'Já adicionei {count} ativos em 17 categorias para o nicho {industry}. Clique em "Ver o que adicionamos" para inspecionar todos.',
      pendingQuestionsTemplate: 'Ainda falta concluir a pergunta {step} de 4 acima para eu personalizar sua sub-conta e preparar os 63 ativos iniciais.',
      pendingProvisioningTemplate: 'Suas respostas já estão prontas! Clique em "Concluir e configurar conta" na pergunta 4 acima para gerar seus 63 ativos iniciais e liberar os 3 passos rápidos.',
      genericReply: 'Entendi sua mensagem. Você pode concluir qualquer um dos 3 passos rápidos acima para desbloquear +$15 em créditos ou abrir a lista completa de 63 ativos.',
    },
  },
  es: {
    sidebar: {
      openSidebar: 'Abrir barra lateral',
      closeSidebar: 'Contraer barra lateral',
      newChat: 'Nuevo chat',
      historyTitle: 'Conversaciones recientes',
      currentSession: 'Configuración inicial',
      emptyHistory: 'Sin conversaciones previas todavía.',
    },
    welcome: {
      badge: 'ASISTENTE DE ONBOARDING',
      greetingTemplate: '¡Hola {name}, bienvenido! Soy tu asistente de onboarding.',
      subtitle:
        'Ya revisé {domain}. Unas preguntas rápidas y configuraré tu cuenta alrededor de cómo trabajas.',
      domainFallback: 'tu negocio',
    },
    actions: {
      change: 'Cambiar',
      skip: 'Omitir',
      skipForNow: 'Omitir por ahora',
      submit: 'Enviar',
      continueBtn: 'Continuar',
      cancel: 'Cancelar',
      close: 'Cerrar',
      copy: 'Copiar enlace',
      copied: 'Copiado',
      send: 'Enviar',
      chatPlaceholder: 'Pregunta lo que necesites...',
    },
    questions: {
      q1Title: '¿Cómo planeas usar la plataforma?',
      q1Options: {
        run_own_business: 'Gestionar mi propio negocio',
        marketing_agency: 'Agencia de marketing',
        saas_business: 'Negocio SaaS',
        freelancer_consultant: 'Freelancer / Consultor',
      },
      q2Title: '¿En qué industria te enfocas?',
      q2Context:
        'Ahora definamos tu industria. Esto me permite instalar los embudos, automatizaciones y plantillas de correo más relevantes desde el primer día.',
      q2Options: {
        real_estate: 'Bienes raíces',
        health_wellness: 'Salud y bienestar',
        home_services: 'Servicios del hogar',
        financial_services: 'Servicios financieros',
        coaching_consulting: 'Coaching y consultoría',
        ecommerce: 'E-commerce',
        legal: 'Legal',
        automotive: 'Automotriz',
        restaurant_hospitality: 'Restaurantes y hotelería',
        other: 'Otro',
      },
      q3Title: '¿Cuántos clientes gestionas actualmente o esperas gestionar?',
      q3Context:
        'Esto me ayuda a dimensionar tu espacio de trabajo y priorizar los pasos correctos.',
      q3Options: {
        just_starting: 'Recién empezando',
        '1_10': '1 - 10',
        '11_50': '11 - 50',
        '50_plus': '50+',
      },
      q4Title:
        'Última pregunta. ¿Qué herramientas usas hoy? Esto ayuda a traer tus contactos sin empezar desde cero.',
      q4SearchPlaceholder: 'Buscar herramientas (Pipedrive, Salesforce, HubSpot...)',
      q4NoResults: 'No se encontraron herramientas.',
      q4SelectedSuffix: 'seleccionada(s)',
      q4SkippedLabel: 'Configurar herramientas más tarde',
      q4ConfirmBtn: 'Finalizar y configurar cuenta',
    },
    provisioning: {
      settingUpTitle: 'Configurando tu cuenta',
      assetsAddedBadgeTemplate: '{count} activos agregados',
      stage1Label: 'LEYENDO TUS RESPUESTAS',
      stage1DescTemplate: 'Adaptando la plataforma para {industry}',
      stage2LabelTemplate: 'INSTALANDO TU KIT DE {industry}',
      stage2Desc: 'Provisionando plantillas, embudos, automatizaciones y campos personalizados',
      stage3Label: 'FONDEANDO TU CARTERA',
      stage3Desc: '$2 de crédito inicial aplicado',
      compactTitleTemplate: '{count} plantillas agregadas - $2 en créditos de cartera',
      compactSubtitle: 'Siguiente: 3 victorias rápidas, cerca de un minuto cada una',
      seeWhatWeAdded: 'Ver lo que agregamos',
      turboStaticSyncedNote: 'Embudos y formulario sincronizados con el motor Turbo-Static.',
      turboStaticLocalNote: 'Manifiesto local aprovisionado; listo para sincronizar con Turbo-Static.',
    },
    modal: {
      eyebrow: 'AGREGADO A TU CUENTA',
      titleTemplate: '¡{count} activos listos para usar ya están disponibles!',
      subtitle: 'Todo se instaló según tu industria y puedes editarlo cuando quieras.',
      starterCreditFooter: '$2 de crédito inicial aplicado',
      letsBuild: 'A construir',
      turboStaticBadge: 'Turbo-Static',
      exampleBadge: 'Ejemplo',
      destinationLabel: 'Destino',
    },
    assetCategories: {
      email_templates: 'Plantillas de correo',
      text_email_templates: 'Plantillas de SMS y correo',
      workflow_automations: 'Automatizaciones de flujo',
      funnels_websites: 'Embudos y sitios web',
      forms: 'Formularios',
      conversation_ai: 'IA de Conversación',
      pipelines: 'Pipelines',
      calendar_groups: 'Grupos de calendario',
      calendars: 'Calendarios',
      voice_ai_agents: 'Agentes de IA de Voz',
      custom_fields: 'Campos personalizados',
      custom_values: 'Valores personalizados',
      tags: 'Etiquetas',
      review_settings: 'Ajustes de reseñas',
      contact_detail_views: 'Vistas de detalle de contacto',
      dashboards: 'Paneles',
      knowledge_bases: 'Bases de conocimiento',
    },
    quickWins: {
      stepLabelTemplate: 'PASO {step} DE 3',
      completeBadge: 'COMPLETADO',
      skippedBadge: 'OMITIDO',
      incentiveBadge: '+$15 en créditos',
      watchHowItWorks: 'Ver cómo funciona (2 min)',
      videoModalTitle: 'Guía rápida: poniendo tu sub-cuenta en marcha',
      videoModalBody:
        'En menos de 2 minutos puedes importar contactos, activar tu agenda pública y organizar tu pipeline comercial.',
      win1Title: '¿Cómo quieres traer tus contactos?',
      win1ImportTitleTemplate: 'Importar desde {tool}',
      win1ImportSubtitle: '5 min - Etiquetas, responsables y campos personalizados conservados',
      win1ManualTitle: 'Agregar un contacto manualmente',
      win1ManualSubtitle: 'Ingresa nombre y correo o teléfono y lo crearé por ti',
      win1NameLabel: 'Nombre completo',
      win1EmailLabel: 'Correo electrónico',
      win1PhoneLabel: 'Teléfono (opcional)',
      win1CompleteTitleTemplate: '{name} agregado',
      win1CompleteMeta: 'Contacto creado y listo para campañas y automatizaciones.',
      win1ValidationError: 'Ingresa el nombre y al menos un correo o teléfono.',
      win2Title: '¿Cómo quieres nombrar tu calendario?',
      win2DefaultName: 'Discovery Call',
      win2CompleteMeta: 'Calendario personal - citas de 30 min',
      win2ViewLink: 'Ver enlace del calendario',
      win2PreviewHint: 'Enlace público de reservas generado para tu sub-cuenta.',
      win3Title: '¿Cómo quieres nombrar tu pipeline?',
      win3DefaultName: 'Sales',
      win3CompleteMetaTemplate: '{count} etapas configuradas en el embudo comercial',
      bonusUnlockedTitle: '¡Desbloqueaste $15 en créditos!',
      bonusUnlockedBody:
        'Agregado a tu cartera — úsalo cuando quieras para comprar dominios, enviar SMS o correos o usar nuestras funciones de IA.',
      summaryTitleTemplate: '{done} DE 3 COMPLETADOS',
      summaryContactLabel: 'Contacto',
      summaryContactAction: 'Agregar contacto',
      summaryPipelineLabel: 'Pipeline',
      summaryPipelineAction: 'Crear pipeline',
      summaryCalendarLabel: 'Calendario',
      summaryCalendarAction: 'Ver enlace de agenda',
      recommendedNextEyebrow: 'SIGUIENTE RECOMENDADO',
      recommendedNextTitle: 'Unirse a la llamada de onboarding',
      recommendedNextMeta: '+$25 en créditos - 30 min - Experto en línea - Ofertas exclusivas',
      notNow: 'Ahora no',
      joinOnboardingCall: 'Unirme a la llamada',
      callBookedNote: 'Bono de +$25 acreditado en tu cartera.',
    },
    rightRail: {
      callCardTitle: 'Llamada de onboarding',
      callCardAmount: '$25',
      callCardMeta: 'Sesión en vivo de 30 min con un especialista para acelerar tu lanzamiento.',
      callCardBtn: 'Agendar y ganar $25',
      callCardDone: 'Bono acreditado',
      walletCardTitle: 'Créditos en cartera',
      checklistHeaderTemplate: 'CRÉDITOS EN CARTERA ({done}/4 - {left} restante(s))',
      checklistSteps: {
        welcome_credit: {
          title: 'Crédito de bienvenida',
          subtitle: 'Aplicado al crear tu cuenta',
        },
        quick_win_bonus: {
          title: 'Completar cualquier acción',
          subtitle: 'Contacto, calendario o pipeline',
        },
        onboarding_call_bonus: {
          title: 'Unirse a sesión en vivo',
          subtitle: 'Configuración guiada de 30 min',
          actionLabel: 'Reclamar',
        },
        trial_skip_bonus: {
          title: 'Omitir prueba y pasar a pago',
          subtitle: 'Bono exclusivo de activación',
          actionLabel: 'Activar',
        },
      },
      skipTrialNote: 'Bono promocional de activación aplicado de forma segura.',
    },
    chatResponses: {
      contactHint: 'Puedes agregar tu primer contacto en la tarjeta del Paso 1 arriba.',
      calendarHint: 'En el Paso 2 arriba puedes nombrar tu calendario de 30 minutos y copiar el enlace público.',
      pipelineHint: 'En el Paso 3 arriba creas tu pipeline comercial con 7 etapas listas.',
      assetsHintTemplate: 'Ya agregué {count} activos en 17 categorías para {industry}. Haz clic en "Ver lo que agregamos" para revisarlos.',
      pendingQuestionsTemplate: 'Aún falta completar la pregunta {step} de 4 arriba para personalizar tu subcuenta y preparar los 63 activos iniciales.',
      pendingProvisioningTemplate: '¡Tus respuestas están listas! Haz clic en "Finalizar y configurar cuenta" en la pregunta 4 arriba para generar tus 63 activos iniciales y desbloquear los 3 pasos rápidos.',
      genericReply: 'Entendí tu mensaje. Puedes completar cualquiera de los 3 pasos rápidos arriba para desbloquear +$15 en créditos o abrir los 63 activos instalados.',
    },
  },
  en: {
    sidebar: {
      openSidebar: 'Open sidebar',
      closeSidebar: 'Collapse sidebar',
      newChat: 'New chat',
      historyTitle: 'Recent conversations',
      currentSession: 'Initial setup',
      emptyHistory: 'No previous conversations yet.',
    },
    welcome: {
      badge: 'ONBOARDING ASSISTANT',
      greetingTemplate: "Hey {name}, welcome! I'm your onboarding assistant.",
      subtitle:
        "I've already looked at {domain}. A few quick questions and I'll set up your account around the way you do business.",
      domainFallback: 'your business',
    },
    actions: {
      change: 'Change',
      skip: 'Skip',
      skipForNow: 'Skip for now',
      submit: 'Submit',
      continueBtn: 'Continue',
      cancel: 'Cancel',
      close: 'Close',
      copy: 'Copy link',
      copied: 'Copied',
      send: 'Send',
      chatPlaceholder: 'Ask anything...',
    },
    questions: {
      q1Title: 'How do you plan to use the platform?',
      q1Options: {
        run_own_business: 'Run my own business',
        marketing_agency: 'Marketing agency',
        saas_business: 'SaaS business',
        freelancer_consultant: 'Freelancer / Consultant',
      },
      q2Title: 'Which industry are you focused on?',
      q2Context:
        "Now let's figure out which industry you're focused on. This helps me install the most relevant funnels, workflows and email templates — so your account is ready for your specific market from day one.",
      q2Options: {
        real_estate: 'Real estate',
        health_wellness: 'Health & wellness',
        home_services: 'Home services',
        financial_services: 'Financial services',
        coaching_consulting: 'Coaching & consulting',
        ecommerce: 'E-commerce',
        legal: 'Legal',
        automotive: 'Automotive',
        restaurant_hospitality: 'Restaurant & hospitality',
        other: 'Other',
      },
      q3Title: 'How many clients do you currently manage, or expect to manage?',
      q3Context:
        'This helps me size your workspace and prioritise the right setup steps for where you are now.',
      q3Options: {
        just_starting: 'Just starting out',
        '1_10': '1 - 10',
        '11_50': '11 - 50',
        '50_plus': '50+',
      },
      q4Title:
        "Last one. Which tools do you use today? This helps me bring your contacts over, so you don't start from scratch.",
      q4SearchPlaceholder: 'Search tools (Pipedrive, Salesforce, HubSpot...)',
      q4NoResults: 'No matching tools found.',
      q4SelectedSuffix: 'selected',
      q4SkippedLabel: 'Set up tools later',
      q4ConfirmBtn: 'Finish and set up account',
    },
    provisioning: {
      settingUpTitle: 'Setting up your account',
      assetsAddedBadgeTemplate: '{count} assets added',
      stage1Label: 'READING YOUR ANSWERS',
      stage1DescTemplate: 'Tailoring the platform for {industry}',
      stage2LabelTemplate: 'INSTALLING YOUR {industry} TOOLKIT',
      stage2Desc: 'Provisioning templates, funnels, workflows and custom fields',
      stage3Label: 'FUNDING YOUR WALLET',
      stage3Desc: '$2 starter credit added',
      compactTitleTemplate: '{count} templates added - $2 in wallet credits',
      compactSubtitle: 'Next: 3 quick wins, about a minute each',
      seeWhatWeAdded: 'See what we added',
      turboStaticSyncedNote: 'Funnels and form synced with the Turbo-Static engine.',
      turboStaticLocalNote: 'Local manifest provisioned; ready to sync with Turbo-Static.',
    },
    modal: {
      eyebrow: 'ADDED TO YOUR ACCOUNT',
      titleTemplate: '{count} done-for-you assets are ready!',
      subtitle: 'Everything was installed for your market and can be customized anytime.',
      starterCreditFooter: '$2 starter credit applied',
      letsBuild: "Let's build",
      turboStaticBadge: 'Turbo-Static',
      exampleBadge: 'Example',
      destinationLabel: 'Destination',
    },
    assetCategories: {
      email_templates: 'Email templates',
      text_email_templates: 'Text & email templates',
      workflow_automations: 'Workflow automations',
      funnels_websites: 'Funnels & websites',
      forms: 'Forms',
      conversation_ai: 'Conversation AI',
      pipelines: 'Pipelines',
      calendar_groups: 'Calendar groups',
      calendars: 'Calendars',
      voice_ai_agents: 'Voice AI agents',
      custom_fields: 'Custom fields',
      custom_values: 'Custom values',
      tags: 'Tags',
      review_settings: 'Review settings',
      contact_detail_views: 'Contact Detail Views',
      dashboards: 'Dashboards',
      knowledge_bases: 'Knowledge Bases',
    },
    quickWins: {
      stepLabelTemplate: 'STEP {step} OF 3',
      completeBadge: 'COMPLETE',
      skippedBadge: 'SKIPPED',
      incentiveBadge: '+$15 wallet credits',
      watchHowItWorks: 'Watch how it works (2 min)',
      videoModalTitle: 'Quick walkthrough: getting your sub-account live',
      videoModalBody:
        'In under 2 minutes you can import contacts from your current tool, publish your booking calendar and organize your sales pipeline.',
      win1Title: 'How do you want to get your contacts in?',
      win1ImportTitleTemplate: 'Import from {tool}',
      win1ImportSubtitle: '5 min - Tags, owners and custom fields kept',
      win1ManualTitle: 'Add a contact manually',
      win1ManualSubtitle: "Enter a name and email or phone, and I'll create it for you",
      win1NameLabel: 'Full name',
      win1EmailLabel: 'Email',
      win1PhoneLabel: 'Phone (optional)',
      win1CompleteTitleTemplate: '{name} added',
      win1CompleteMeta: 'Contact created and ready for campaigns and workflows.',
      win1ValidationError: 'Enter a name and at least an email or phone number.',
      win2Title: 'What would you like to name your calendar?',
      win2DefaultName: 'Discovery Call',
      win2CompleteMeta: 'Personal calendar - 30-min appointments',
      win2ViewLink: 'View calendar link',
      win2PreviewHint: 'Public booking link generated for your sub-account.',
      win3Title: 'What would you like to name your pipeline?',
      win3DefaultName: 'Sales',
      win3CompleteMetaTemplate: '{count} stages configured in your sales pipeline',
      bonusUnlockedTitle: 'You unlocked $15 in credits!',
      bonusUnlockedBody:
        'Added to your wallet - use it anytime to purchase a domain, send texts or emails, or access our latest AI features.',
      summaryTitleTemplate: '{done} OF 3 DONE',
      summaryContactLabel: 'Contact',
      summaryContactAction: 'Add a contact',
      summaryPipelineLabel: 'Pipeline',
      summaryPipelineAction: 'Build my pipeline',
      summaryCalendarLabel: 'Calendar',
      summaryCalendarAction: 'View calendar link',
      recommendedNextEyebrow: 'RECOMMENDED NEXT',
      recommendedNextTitle: 'Join onboarding call',
      recommendedNextMeta: '+$25 wallet credits - 30 min - Expert online now - Exclusive offers',
      notNow: 'Not now',
      joinOnboardingCall: 'Join onboarding call',
      callBookedNote: '+$25 bonus credited to your wallet.',
    },
    rightRail: {
      callCardTitle: 'Onboarding call',
      callCardAmount: '$25',
      callCardMeta: 'Live 30-min setup session with an expert to accelerate your launch.',
      callCardBtn: 'Book & get $25',
      callCardDone: 'Bonus credited',
      walletCardTitle: 'Wallet credits',
      checklistHeaderTemplate: 'WALLET CREDITS ({done}/4 - {left} left)',
      checklistSteps: {
        welcome_credit: {
          title: 'Welcome credit',
          subtitle: 'Applied when your account is created',
        },
        quick_win_bonus: {
          title: 'Complete any action',
          subtitle: 'Contact, calendar or pipeline',
        },
        onboarding_call_bonus: {
          title: 'Join live setup call',
          subtitle: '30-min guided walkthrough',
          actionLabel: 'Claim',
        },
        trial_skip_bonus: {
          title: 'Skip trial & become paid',
          subtitle: 'Exclusive activation bonus',
          actionLabel: 'Activate',
        },
      },
      skipTrialNote: 'Promotional activation bonus applied securely.',
    },
    chatResponses: {
      contactHint: 'You can add your first contact in the Step 1 card above (manually or by importing from your tool).',
      calendarHint: 'In Step 2 above you can name your 30-minute personal calendar and copy the public booking link.',
      pipelineHint: 'In Step 3 above you can build your sales pipeline with 7 default stages ready to go.',
      assetsHintTemplate: 'I already added {count} assets across 17 categories for {industry}. Click "See what we added" to inspect each item.',
      pendingQuestionsTemplate: 'Please finish question {step} of 4 above so I can tailor your sub-account and prepare your 63 starter assets.',
      pendingProvisioningTemplate: 'Your answers are ready! Click "Finish and set up account" on question 4 above to provision your 63 starter assets and unlock the 3 quick wins.',
      genericReply: 'Got it. Complete any of the 3 quick wins above to unlock +$15 in wallet credits or open the full list of 63 assets.',
    },
  },
};

export function getCrmOnboardingTranslations(locale: string | undefined): OnboardingI18nBundle {
  if (locale === 'es' || locale === 'en' || locale === 'pt-BR') {
    return CRM_ONBOARDING_TRANSLATIONS[locale];
  }
  const lower = String(locale || '').toLowerCase();
  if (lower.startsWith('es')) return CRM_ONBOARDING_TRANSLATIONS.es;
  if (lower.startsWith('en')) return CRM_ONBOARDING_TRANSLATIONS.en;
  return CRM_ONBOARDING_TRANSLATIONS['pt-BR'];
}

export function buildOnboardingAssetsManifest(params: {
  industry: OnboardingIndustryKey;
  locale: Locale;
  turboStaticSynced?: boolean;
  turboStaticSiteId?: string | null;
  provisionedAt?: string;
}): OnboardingAssetsManifest {
  const t = getCrmOnboardingTranslations(params.locale);
  const industryLabel = t.questions.q2Options[params.industry] || t.questions.q2Options.other;
  const categories: OnboardingAssetCategoryManifest[] = ONBOARDING_ASSET_CATEGORY_ORDER.map(
    (def, idx) => {
      const baseNames = ASSET_NAMES_BY_CATEGORY[def.key];
      const items: OnboardingAssetItem[] = baseNames.slice(0, def.count).map((baseName, itemIdx) => ({
        id: `${def.key}_${itemIdx + 1}`,
        name:
          def.key === 'custom_fields' || def.key === 'custom_values' || def.key === 'tags'
            ? baseName
            : `${industryLabel} - ${baseName}`,
        destination: def.destination,
        source: def.source,
        isExample: def.key === 'dashboards',
      }));
      return {
        key: def.key,
        order: idx + 1,
        count: items.length,
        destination: def.destination,
        source: def.source,
        items,
      };
    }
  );
  const totalCount = categories.reduce((sum, c) => sum + c.count, 0);
  return {
    industry: params.industry,
    locale: params.locale,
    totalCount,
    categoriesCount: categories.length,
    provisionedAt: params.provisionedAt || new Date().toISOString(),
    turboStaticSynced: Boolean(params.turboStaticSynced),
    turboStaticSiteId: params.turboStaticSiteId ?? null,
    categories,
  };
}

export function buildWalletChecklist(walletStepsCompleted: string[]): OnboardingWalletChecklistItem[] {
  const completedSet = new Set(walletStepsCompleted);
  return [
    {
      key: 'welcome_credit',
      amountCents: ONBOARDING_WELCOME_CREDIT_CENTS,
      completed: completedSet.has('welcome_credit'),
      isStarter: true,
    },
    {
      key: 'quick_win_bonus',
      amountCents: ONBOARDING_QUICK_WIN_BONUS_CENTS,
      completed: completedSet.has('quick_win_bonus'),
      isStarter: false,
    },
    {
      key: 'onboarding_call_bonus',
      amountCents: ONBOARDING_CALL_BONUS_CENTS,
      completed: completedSet.has('onboarding_call_bonus'),
      isStarter: false,
    },
    {
      key: 'trial_skip_bonus',
      amountCents: ONBOARDING_TRIAL_SKIP_BONUS_CENTS,
      completed: completedSet.has('trial_skip_bonus'),
      isStarter: false,
    },
  ];
}
