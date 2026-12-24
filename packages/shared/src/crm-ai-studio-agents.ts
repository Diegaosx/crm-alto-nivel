import { Locale } from './types';

// ============================================================================
// AI STUDIO [BETA] & AI AGENTS (S09 — 8 EXACT TABS + 9 USE CASES)
// ============================================================================

export type AiAgentsTabKey =
  | 'managed_agents'
  | 'voice_ai'
  | 'conversation_ai'
  | 'knowledge_base'
  | 'agent_templates'
  | 'content_ai'
  | 'agent_logs'
  | 'ai_usage';

export const AI_AGENTS_TABS: AiAgentsTabKey[] = [
  'managed_agents',
  'voice_ai',
  'conversation_ai',
  'knowledge_base',
  'agent_templates',
  'content_ai',
  'agent_logs',
  'ai_usage',
];

export type ManagedAgentUseCaseId =
  | 'social_media_posting'
  | 'lead_research_scoring'
  | 'review_request'
  | 'new_deal_brief'
  | 'email_campaign'
  | 'weekly_creative_studio'
  | 'prospect_finder'
  | 'competitor_watch'
  | 'marketing_performance_report';

export interface ManagedAgentUseCaseDef {
  id: ManagedAgentUseCaseId;
  title: string;
  description: string;
  defaultTools: string[];
  defaultTrigger: 'manual' | 'schedule' | 'crm_event';
  autonomy: 'auto_execute' | 'ask_before_changes';
}

export const MANAGED_AGENT_USE_CASES: ManagedAgentUseCaseDef[] = [
  {
    id: 'social_media_posting',
    title: 'Social Media Posting',
    description: 'Plans and drafts multi-network posts aligned with Brand Voice.',
    defaultTools: ['Query Analytics', 'Create Draft Post'],
    defaultTrigger: 'schedule',
    autonomy: 'ask_before_changes',
  },
  {
    id: 'lead_research_scoring',
    title: 'Lead Research & Scoring',
    description: 'Enriches incoming leads and updates engagement scores.',
    defaultTools: ['Read/Update Contacts', 'Move Opportunity'],
    defaultTrigger: 'crm_event',
    autonomy: 'auto_execute',
  },
  {
    id: 'review_request',
    title: 'Review Request',
    description: 'Follows up with happy customers to capture Google reviews.',
    defaultTools: ['Read/Update Contacts', 'Send Email/SMS/WhatsApp'],
    defaultTrigger: 'crm_event',
    autonomy: 'auto_execute',
  },
  {
    id: 'new_deal_brief',
    title: 'New Deal Brief',
    description: 'Generates concise executive briefs when deals enter pipeline.',
    defaultTools: ['Read/Update Contacts', 'Move Opportunity'],
    defaultTrigger: 'crm_event',
    autonomy: 'auto_execute',
  },
  {
    id: 'email_campaign',
    title: 'Email Campaign',
    description: 'Drafts segmented email sequences with subject variants.',
    defaultTools: ['Read/Update Contacts', 'Send Email/SMS/WhatsApp'],
    defaultTrigger: 'manual',
    autonomy: 'ask_before_changes',
  },
  {
    id: 'weekly_creative_studio',
    title: 'Weekly Creative Studio',
    description: 'Produces weekly campaign concepts, hooks and ad copy.',
    defaultTools: ['Query Analytics'],
    defaultTrigger: 'schedule',
    autonomy: 'ask_before_changes',
  },
  {
    id: 'prospect_finder',
    title: 'Prospect Finder',
    description: 'Identifies local businesses and tags qualified outreach lists.',
    defaultTools: ['Read/Update Contacts', 'Trigger Workflow'],
    defaultTrigger: 'manual',
    autonomy: 'ask_before_changes',
  },
  {
    id: 'competitor_watch',
    title: 'Competitor Watch',
    description: 'Monitors competitor offers and summarizes positioning shifts.',
    defaultTools: ['Query Analytics'],
    defaultTrigger: 'schedule',
    autonomy: 'auto_execute',
  },
  {
    id: 'marketing_performance_report',
    title: 'Marketing Performance Report',
    description: 'Compiles weekly KPI reports across funnels, ads and inbox.',
    defaultTools: ['Query Analytics', 'Send Email/SMS/WhatsApp'],
    defaultTrigger: 'schedule',
    autonomy: 'auto_execute',
  },
];

export const MANAGED_AGENT_TOOLS = [
  'Read/Update Contacts',
  'Book Calendar',
  'Move Opportunity',
  'Send Email/SMS/WhatsApp',
  'Trigger Workflow',
  'Query Analytics',
];

export type ConversationAiChannel =
  | 'sms'
  | 'whatsapp'
  | 'live_chat'
  | 'instagram_dm'
  | 'fb_messenger'
  | 'google_business';

export const CONVERSATION_AI_CHANNELS: ConversationAiChannel[] = [
  'sms',
  'whatsapp',
  'live_chat',
  'instagram_dm',
  'fb_messenger',
  'google_business',
];

export type ConversationAiMode = 'off' | 'suggestive' | 'auto_pilot';

export type ContentAiSource =
  | 'all'
  | 'social_planner'
  | 'blog'
  | 'funnel'
  | 'website'
  | 'email'
  | 'conversation';

export const CONTENT_AI_SOURCES: ContentAiSource[] = [
  'all',
  'social_planner',
  'blog',
  'funnel',
  'website',
  'email',
  'conversation',
];

export type AgentLogView = 'sessions' | 'metrics' | 'monitor';
export const AGENT_LOG_VIEWS: AgentLogView[] = ['sessions', 'metrics', 'monitor'];

export type AiUsagePeriod = '1d' | '7d' | '30d' | '90d' | 'month' | 'custom';
export const AI_USAGE_PERIODS: AiUsagePeriod[] = ['1d', '7d', '30d', '90d', 'month', 'custom'];

export interface CrmManagedAgentFolder {
  id: string;
  locationId: string;
  name: string;
  agentCount: number;
  createdAt: string;
}

export interface CrmManagedAgent {
  id: string;
  locationId: string;
  folderId: string | null;
  name: string;
  useCaseId: ManagedAgentUseCaseId | null;
  systemPrompt: string;
  model: string;
  knowledgeBaseIds: string[];
  tools: string[];
  triggerType: 'manual' | 'schedule' | 'crm_event';
  autonomy: 'auto_execute' | 'ask_before_changes';
  status: 'active' | 'paused';
  runCount: number;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmVoiceAiAgent {
  id: string;
  locationId: string;
  name: string;
  businessName: string;
  direction: 'inbound' | 'outbound' | 'both';
  voiceName: string;
  language: Locale;
  speed: number;
  initialMessage: string;
  promptMode: 'basic' | 'advanced';
  systemPrompt: string;
  knowledgeBaseIds: string[];
  actions: Array<{ type: 'call_transfer' | 'trigger_workflow' | 'send_sms' | 'update_contact' | 'book_appointment'; label: string }>;
  phoneNumber: string;
  workingHours: string;
  testCallsCount: number;
  liveCallsCount: number;
  status: 'active' | 'draft';
  createdAt: string;
  updatedAt: string;
}

export interface CrmConversationAiAgent {
  id: string;
  locationId: string;
  name: string;
  direction: 'inbound' | 'outbound';
  mode: ConversationAiMode;
  channels: ConversationAiChannel[];
  knowledgeBaseIds: string[];
  systemPrompt: string;
  replyDelaySec: number;
  maxMessages: number;
  pauseOnHumanReply: boolean;
  bookCalendarEnabled: boolean;
  totalContacts: number;
  totalActions: number;
  totalAppointments: number;
  totalMessages: number;
  status: 'active' | 'paused';
  createdAt: string;
  updatedAt: string;
}

export interface CrmConversationAiSession {
  id: string;
  locationId: string;
  agentId: string;
  agentName: string;
  contactName: string;
  channel: ConversationAiChannel;
  lastMessageAt: string;
  messagesCount: number;
}

export interface CrmKnowledgeBaseSource {
  id: string;
  type: 'url' | 'sitemap' | 'text' | 'file';
  title: string;
  contentOrUrl: string;
  status: 'indexed' | 'pending';
  updatedAt: string;
}

export interface CrmKnowledgeBaseFaq {
  id: string;
  question: string;
  answer: string;
  updatedAt: string;
}

export interface CrmKnowledgeBaseGap {
  id: string;
  question: string;
  askedCount: number;
  detectedAt: string;
  resolved: boolean;
}

export interface CrmKnowledgeBase {
  id: string;
  locationId: string;
  name: string;
  description: string;
  sources: CrmKnowledgeBaseSource[];
  faqs: CrmKnowledgeBaseFaq[];
  gaps: CrmKnowledgeBaseGap[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmAgentTemplateDef {
  id: string;
  kind: 'voice_ai' | 'conversation_ai';
  name: string;
  description: string;
  category: string;
  useCase: string;
  niche: string;
  pricing: 'free' | 'paid';
  installs: number;
  rating: number;
  author: string;
  actions: string[];
  whoCanInstall: string;
  defaultPrompt: string;
}

export const AGENT_TEMPLATES_CATALOG: CrmAgentTemplateDef[] = [
  {
    id: 'tpl_voice_receptionist',
    kind: 'voice_ai',
    name: '24/7 AI Receptionist',
    description: 'Answers inbound calls, qualifies intent, books calendar slots and transfers VIPs.',
    category: 'Reception',
    useCase: 'Appointment Booking',
    niche: 'Clinics & Dental',
    pricing: 'free',
    installs: 14280,
    rating: 4.9,
    author: 'Kore Labs',
    actions: ['book_appointment', 'call_transfer', 'send_sms'],
    whoCanInstall: 'All Accounts',
    defaultPrompt: 'Greet callers warmly, capture name and reason for calling, and offer the next available calendar slot.',
  },
  {
    id: 'tpl_voice_missed_call',
    kind: 'voice_ai',
    name: 'Missed Call Callback Qualifier',
    description: 'Calls back missed leads within 60 seconds and qualifies urgency.',
    category: 'Sales',
    useCase: 'Lead Qualification',
    niche: 'Home Services',
    pricing: 'free',
    installs: 9640,
    rating: 4.8,
    author: 'Kore Labs',
    actions: ['update_contact', 'trigger_workflow', 'send_sms'],
    whoCanInstall: 'All Accounts',
    defaultPrompt: 'Reference the missed call politely, confirm project scope and schedule an inspection.',
  },
  {
    id: 'tpl_voice_noshow_rescue',
    kind: 'voice_ai',
    name: 'No-Show Appointment Rescue',
    description: 'Re-engages contacts who missed an appointment and rebooks smoothly.',
    category: 'Retention',
    useCase: 'Rebooking',
    niche: 'Fitness & MedSpa',
    pricing: 'free',
    installs: 6120,
    rating: 4.7,
    author: 'Growth Guild',
    actions: ['book_appointment', 'update_contact'],
    whoCanInstall: 'All Accounts',
    defaultPrompt: 'Check in politely about the missed visit and offer two alternative times this week.',
  },
  {
    id: 'tpl_voice_real_estate',
    kind: 'voice_ai',
    name: 'Real Estate Buyer Screener',
    description: 'Captures budget, neighborhood, financing status and preferred viewing dates.',
    category: 'Qualification',
    useCase: 'Lead Qualification',
    niche: 'Real Estate',
    pricing: 'paid',
    installs: 4310,
    rating: 4.8,
    author: 'EstateFlow',
    actions: ['update_contact', 'book_appointment', 'call_transfer'],
    whoCanInstall: 'Agency & Sub-Account',
    defaultPrompt: 'Ask about desired property type, timeline, pre-approval status and preferred viewing window.',
  },
  {
    id: 'tpl_voice_renewal',
    kind: 'voice_ai',
    name: 'Renewal & Retention Concierge',
    description: 'Calls expiring subscribers to answer questions and prevent churn.',
    category: 'Retention',
    useCase: 'Renewal',
    niche: 'SaaS & Agencies',
    pricing: 'paid',
    installs: 2890,
    rating: 4.6,
    author: 'ScaleOps',
    actions: ['trigger_workflow', 'call_transfer'],
    whoCanInstall: 'Agency & Sub-Account',
    defaultPrompt: 'Thank the customer for their loyalty, address any blockers and escalate custom plans to an advisor.',
  },
  {
    id: 'tpl_conv_speed_to_lead',
    kind: 'conversation_ai',
    name: 'Speed-to-Lead SMS & WhatsApp Bot',
    description: 'Replies in under 30 seconds across SMS, WhatsApp and Turbo-Static Live Chat.',
    category: 'Sales',
    useCase: 'Instant Reply',
    niche: 'General SMB',
    pricing: 'free',
    installs: 19450,
    rating: 4.9,
    author: 'Kore Labs',
    actions: ['Qualify Lead', 'Book Appointment'],
    whoCanInstall: 'All Accounts',
    defaultPrompt: 'Acknowledge the inquiry quickly, answer common pricing questions from the Knowledge Base, and book a discovery call.',
  },
  {
    id: 'tpl_conv_ig_dm',
    kind: 'conversation_ai',
    name: 'Instagram DM Setter',
    description: 'Converts story replies and keyword comments into booked consultations.',
    category: 'Social',
    useCase: 'DM Closing',
    niche: 'Coaching & Creators',
    pricing: 'free',
    installs: 11200,
    rating: 4.8,
    author: 'CreatorKit',
    actions: ['Qualify Lead', 'Send Booking Link'],
    whoCanInstall: 'All Accounts',
    defaultPrompt: 'Keep replies conversational and short. Ask one qualifying question at a time and share the booking link when ready.',
  },
  {
    id: 'tpl_conv_ecommerce_support',
    kind: 'conversation_ai',
    name: 'Store Order & Shipping Assistant',
    description: 'Answers tracking, return policy and checkout questions on Turbo-Static stores.',
    category: 'Support',
    useCase: 'Order Support',
    niche: 'E-Commerce',
    pricing: 'free',
    installs: 8420,
    rating: 4.7,
    author: 'CartPilot',
    actions: ['Lookup Order', 'Escalate to Human'],
    whoCanInstall: 'All Accounts',
    defaultPrompt: 'Help customers with shipping timelines, exchanges and abandoned carts using the Knowledge Base.',
  },
  {
    id: 'tpl_conv_dental_booking',
    kind: 'conversation_ai',
    name: 'Dental Clinic Booking Assistant',
    description: 'Collects insurance info, treatment interest and books patient evaluations.',
    category: 'Healthcare',
    useCase: 'Appointment Booking',
    niche: 'Clinics & Dental',
    pricing: 'paid',
    installs: 5790,
    rating: 4.9,
    author: 'MedBoost',
    actions: ['Book Appointment', 'Update Contact Field'],
    whoCanInstall: 'All Accounts',
    defaultPrompt: 'Assist prospective patients empathetically, answer clinic FAQs and schedule an initial evaluation.',
  },
  {
    id: 'tpl_conv_reactivation',
    kind: 'conversation_ai',
    name: 'Database Reactivation Bot',
    description: 'Re-opens cold leads with personalized offers and books warm responses.',
    category: 'Retention',
    useCase: 'Reactivation',
    niche: 'General SMB',
    pricing: 'free',
    installs: 13010,
    rating: 4.8,
    author: 'Kore Labs',
    actions: ['Qualify Lead', 'Book Appointment'],
    whoCanInstall: 'All Accounts',
    defaultPrompt: 'Follow up casually on our prior conversation, verify if they still need help and invite them to pick a time.',
  },
];

export interface CrmContentAiItem {
  id: string;
  locationId: string;
  kind: 'text' | 'image';
  source: Exclude<ContentAiSource, 'all'>;
  prompt: string;
  content: string;
  variations: number;
  transactionId: string;
  wordCount: number;
  createdAt: string;
}

export interface CrmAgentLogEntry {
  id: string;
  locationId: string;
  agentId: string;
  agentName: string;
  contactName: string;
  product: 'voice_ai' | 'conversation_ai' | 'managed_agent';
  channel: string;
  timestamp: string;
  durationMs: number;
  messagesCount: number;
  tokensUsed: number;
  costCents: number;
  status: 'completed' | 'escalated' | 'error';
  transcript: Array<{ role: 'user' | 'assistant' | 'tool'; text: string }>;
  retrievedChunks: string[];
  toolCalls: Array<{ name: string; status: 'ok' | 'error'; summary: string }>;
}

export interface CrmAiUsageOverview {
  period: AiUsagePeriod;
  plan: 'pay_per_use' | 'unlimited';
  balanceCents: number;
  spentMonthCents: number;
  spendingLimitCents: number;
  checklist: {
    conversationAi: { done: number; total: number; steps: Array<{ id: string; label: string; done: boolean }> };
    voiceAi: { done: number; total: number; steps: Array<{ id: string; label: string; done: boolean }> };
    managedAgents: { done: number; total: number; steps: Array<{ id: string; label: string; done: boolean }> };
    liveCount: number;
  };
  series: Array<{ date: string; costCents: number; tokens: number; events: number }>;
}

export type AiStudioAssetType = 'funnel' | 'website' | 'workflow' | 'email_campaign' | 'form';

export interface CrmAiStudioMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface CrmAiStudioProject {
  id: string;
  locationId: string;
  title: string;
  assetType: AiStudioAssetType;
  prompt: string;
  palette: { primary: string; secondary: string; background: string };
  headline: string;
  subheadline: string;
  sections: Array<{ id: string; heading: string; body: string }>;
  structuredJson: Record<string, unknown>;
  turboStaticSiteId: string | null;
  turboStaticSynced: boolean;
  status: 'draft' | 'published';
  messages: CrmAiStudioMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmS09I18nBundle {
  tabs: Record<AiAgentsTabKey, string>;
  studio: {
    title: string;
    subtitle: string;
    promptPlaceholder: string;
    generateBtn: string;
    iteratePlaceholder: string;
    sendBtn: string;
    publishBtn: string;
    publishedBadge: string;
    turboSyncedBadge: string;
    localBlueprintBadge: string;
    newProject: string;
  };
  managed: {
    title: string;
    subtitle: string;
    newFolder: string;
    createBtn: string;
    useCasesTitle: string;
    runNow: string;
    importFrom: string;
  };
  voice: {
    title: string;
    createBtn: string;
    testCallBtn: string;
    testCallActive: string;
    endCallBtn: string;
  };
  conv: {
    title: string;
    subtitle: string;
    manageKb: string;
    createBtn: string;
    totalConversations: string;
    kpiContacts: string;
    kpiActions: string;
    kpiAppointments: string;
    kpiTimeSaved: string;
    kpiMessages: string;
    kpiAvgMessages: string;
  };
  kb: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    searchBtn: string;
    createBtn: string;
    createAiBtn: string;
    convertGapBtn: string;
    addSourceBtn: string;
    addFaqBtn: string;
    gapsLabel: string;
  };
  templates: {
    title: string;
    searchPlaceholder: string;
    installBtn: string;
    installedMsg: string;
    free: string;
    paid: string;
  };
  contentAi: {
    title: string;
    subtitle: string;
    generateBtn: string;
    wordsGenerated: string;
    wordsPerDay: string;
    textTab: string;
    imageTab: string;
    copyBtn: string;
  };
  logs: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    sessions: string;
    metrics: string;
    monitor: string;
    transcriptTitle: string;
    kbChunksTitle: string;
    toolCallsTitle: string;
  };
  usage: {
    title: string;
    planLabel: string;
    usageMonth: string;
    spendingLimit: string;
    editLimit: string;
    setupTitle: string;
    usageOverTime: string;
    saveLimit: string;
  };
  common: {
    save: string;
    cancel: string;
    delete: string;
    close: string;
    actions: string;
    name: string;
    status: string;
  };
}

export const CRM_S09_TRANSLATIONS: Record<Locale, CrmS09I18nBundle> = {
  'pt-BR': {
    tabs: {
      managed_agents: 'Agentes Gerenciados',
      voice_ai: 'Voz IA',
      conversation_ai: 'Conversa IA',
      knowledge_base: 'Base de Conhecimento',
      agent_templates: 'Modelos de Agente',
      content_ai: 'Conteúdo IA',
      agent_logs: 'Logs de Agentes',
      ai_usage: 'Uso de IA',
    },
    studio: {
      title: "AI Studio — let's vibe",
      subtitle: 'Descreva seu negócio ou oferta para gerar funis, sites (Turbo-Static), workflows, e-mails ou formulários.',
      promptPlaceholder: 'Ex.: Criar funil de alta conversão para clínica odontológica com agendamento...',
      generateBtn: 'Gerar Ativo',
      iteratePlaceholder: 'Ex.: Trocar headline para focar em avaliação gratuita...',
      sendBtn: 'Iterar',
      publishBtn: 'Publicar',
      publishedBadge: 'Publicado',
      turboSyncedBadge: 'Sincronizado Turbo-Static',
      localBlueprintBadge: 'Blueprint Local',
      newProject: '+ Novo Projeto',
    },
    managed: {
      title: 'Agentes',
      subtitle: 'Crie e gerencie agentes de IA autônomos para sua operação.',
      newFolder: 'Nova Pasta',
      createBtn: '+ Criar Agente Gerenciado',
      useCasesTitle: 'Comece por um caso de uso (9 casos)',
      runNow: 'Executar Agora',
      importFrom: 'Importar',
    },
    voice: {
      title: 'Agentes de Voz IA',
      createBtn: '+ Criar Agente de Voz',
      testCallBtn: 'Fazer chamada de teste',
      testCallActive: 'Chamada WebRTC em andamento...',
      endCallBtn: 'Encerrar Chamada',
    },
    conv: {
      title: 'Agentes de Conversa IA',
      subtitle: 'Crie e gerencie multiplos agentes omnichannel (SMS, WhatsApp, Live Chat Turbo-Static).',
      manageKb: 'Gerenciar Base de Conhecimento',
      createBtn: '+ Criar Agente',
      totalConversations: 'Total de Conversas',
      kpiContacts: 'Contatos Únicos',
      kpiActions: 'Ações Disparadas',
      kpiAppointments: 'Agendamentos',
      kpiTimeSaved: 'Tempo Economizado',
      kpiMessages: 'Total Mensagens',
      kpiAvgMessages: 'Média por Contato',
    },
    kb: {
      title: 'Base de conhecimento',
      subtitle: 'Crie e gerencie bases de conhecimento para treinar seus agentes de IA.',
      searchPlaceholder: 'Pergunte qualquer coisa na sua Base de Conhecimento...',
      searchBtn: 'Buscar com IA',
      createBtn: '+ Criar Base de Conhecimento',
      createAiBtn: 'Criar com IA',
      convertGapBtn: 'Converter em FAQ',
      addSourceBtn: '+ Adicionar Fonte Web',
      addFaqBtn: '+ Adicionar FAQ',
      gapsLabel: 'Lacunas da Base',
    },
    templates: {
      title: 'Modelos de Agente',
      searchPlaceholder: 'Buscar agentes por nicho ou caso de uso...',
      installBtn: 'Instalar em 1 Clique',
      installedMsg: 'Template instalado na sub-conta.',
      free: 'Gratuito',
      paid: 'Pago',
    },
    contentAi: {
      title: 'Conteúdo IA',
      subtitle: 'Gerencie todo o conteúdo gerado por IA da sub-conta.',
      generateBtn: 'Gerar Conteúdo',
      wordsGenerated: 'Total de palavras geradas',
      wordsPerDay: 'Palavras / dia',
      textTab: 'Texto',
      imageTab: 'Imagem',
      copyBtn: 'Copiar',
    },
    logs: {
      title: 'Logs de Agentes',
      subtitle: 'Visualize e audite todas as sessões, transcrições e chamadas de ferramentas dos agentes.',
      searchPlaceholder: 'Buscar logs por agente ou contato...',
      sessions: 'Sessões',
      metrics: 'Métricas',
      monitor: 'Monitoramento',
      transcriptTitle: 'Transcrição Completa',
      kbChunksTitle: 'Chunks Recuperados da KB',
      toolCallsTitle: 'Tool Calls Executadas',
    },
    usage: {
      title: 'Uso de IA',
      planLabel: 'Plano Atual',
      usageMonth: 'Uso neste mês',
      spendingLimit: 'Limite Mensal',
      editLimit: 'Editar Limite',
      setupTitle: 'Configurar IA',
      usageOverTime: 'Uso ao longo do tempo',
      saveLimit: 'Salvar Limite',
    },
    common: {
      save: 'Salvar',
      cancel: 'Cancelar',
      delete: 'Excluir',
      close: 'Fechar',
      actions: 'Ações',
      name: 'Nome',
      status: 'Status',
    },
  },
  es: {
    tabs: {
      managed_agents: 'Agentes Gestionados',
      voice_ai: 'Voz IA',
      conversation_ai: 'Conversación IA',
      knowledge_base: 'Base de Conocimiento',
      agent_templates: 'Plantillas de Agente',
      content_ai: 'Contenido IA',
      agent_logs: 'Logs de Agentes',
      ai_usage: 'Uso de IA',
    },
    studio: {
      title: "AI Studio — let's vibe",
      subtitle: 'Describe tu negocio u oferta para generar embudos, sitios (Turbo-Static), workflows, correos o formularios.',
      promptPlaceholder: 'Ej.: Crear embudo de alta conversión para clínica dental con agenda...',
      generateBtn: 'Generar Activo',
      iteratePlaceholder: 'Ej.: Cambiar titular para destacar evaluación gratuita...',
      sendBtn: 'Iterar',
      publishBtn: 'Publicar',
      publishedBadge: 'Publicado',
      turboSyncedBadge: 'Sincronizado Turbo-Static',
      localBlueprintBadge: 'Blueprint Local',
      newProject: '+ Nuevo Proyecto',
    },
    managed: {
      title: 'Agentes',
      subtitle: 'Crea y administra agentes de IA autónomos para tu negocio.',
      newFolder: 'Nueva Carpeta',
      createBtn: '+ Crear Agente Gestionado',
      useCasesTitle: 'Empieza desde un caso de uso (9 casos)',
      runNow: 'Ejecutar Ahora',
      importFrom: 'Importar',
    },
    voice: {
      title: 'Agentes de Voz IA',
      createBtn: '+ Crear Agente de Voz',
      testCallBtn: 'Hacer llamada de prueba',
      testCallActive: 'Llamada WebRTC en curso...',
      endCallBtn: 'Finalizar Llamada',
    },
    conv: {
      title: 'Agentes de Conversación IA',
      subtitle: 'Crea y administra agentes omnicanal (SMS, WhatsApp, Live Chat Turbo-Static).',
      manageKb: 'Gestionar Base de Conocimiento',
      createBtn: '+ Crear Agente',
      totalConversations: 'Total de Conversaciones',
      kpiContacts: 'Contactos Únicos',
      kpiActions: 'Acciones Disparadas',
      kpiAppointments: 'Citas Agendadas',
      kpiTimeSaved: 'Tiempo Ahorrado',
      kpiMessages: 'Total Mensajes',
      kpiAvgMessages: 'Promedio por Contacto',
    },
    kb: {
      title: 'Base de conocimiento',
      subtitle: 'Crea y administra bases de conocimiento para entrenar tus agentes de IA.',
      searchPlaceholder: 'Pregunta lo que necesites en tu Base de Conocimiento...',
      searchBtn: 'Buscar con IA',
      createBtn: '+ Crear Base de Conocimiento',
      createAiBtn: 'Crear con IA',
      convertGapBtn: 'Convertir en FAQ',
      addSourceBtn: '+ Agregar Fuente Web',
      addFaqBtn: '+ Agregar FAQ',
      gapsLabel: 'Brechas KB',
    },
    templates: {
      title: 'Plantillas de Agente',
      searchPlaceholder: 'Buscar agentes por nicho o caso de uso...',
      installBtn: 'Instalar en 1 Clic',
      installedMsg: 'Plantilla instalada en la subcuenta.',
      free: 'Gratis',
      paid: 'Pago',
    },
    contentAi: {
      title: 'Contenido IA',
      subtitle: 'Administra todo el contenido generado por IA de la subcuenta.',
      generateBtn: 'Generar Contenido',
      wordsGenerated: 'Total de palabras generadas',
      wordsPerDay: 'Palabras / día',
      textTab: 'Texto',
      imageTab: 'Imagen',
      copyBtn: 'Copiar',
    },
    logs: {
      title: 'Logs de Agentes',
      subtitle: 'Visualiza y audita todas las sesiones, transcripciones y llamadas de herramientas.',
      searchPlaceholder: 'Buscar logs por agente o contacto...',
      sessions: 'Sessões',
      metrics: 'Métricas',
      monitor: 'Monitoramento',
      transcriptTitle: 'Transcripción Completa',
      kbChunksTitle: 'Chunks Recuperados de la KB',
      toolCallsTitle: 'Tool Calls Ejecutadas',
    },
    usage: {
      title: 'Uso de IA',
      planLabel: 'Plan Actual',
      usageMonth: 'Uso este mes',
      spendingLimit: 'Límite Mensual',
      editLimit: 'Editar Límite',
      setupTitle: 'Configurar IA',
      usageOverTime: 'Uso a lo largo del tiempo',
      saveLimit: 'Guardar Límite',
    },
    common: {
      save: 'Guardar',
      cancel: 'Cancelar',
      delete: 'Eliminar',
      close: 'Cerrar',
      actions: 'Acciones',
      name: 'Nombre',
      status: 'Estado',
    },
  },
  en: {
    tabs: {
      managed_agents: 'Managed Agents',
      voice_ai: 'Voice AI',
      conversation_ai: 'Conversation AI',
      knowledge_base: 'Knowledge Base',
      agent_templates: 'Agent Templates',
      content_ai: 'Content AI',
      agent_logs: 'Agent Logs',
      ai_usage: 'AI Usage',
    },
    studio: {
      title: "AI Studio — let's vibe",
      subtitle: 'Describe your business or offer to generate funnels, sites (Turbo-Static), workflows, emails or forms.',
      promptPlaceholder: 'e.g. Build a high-converting dental clinic funnel with booking...',
      generateBtn: 'Generate Asset',
      iteratePlaceholder: 'e.g. Change headline to highlight free consultation...',
      sendBtn: 'Iterate',
      publishBtn: 'Publish',
      publishedBadge: 'Published',
      turboSyncedBadge: 'Turbo-Static Synced',
      localBlueprintBadge: 'Local Blueprint',
      newProject: '+ New Project',
    },
    managed: {
      title: 'Agents',
      subtitle: 'Build and manage AI agents for your business.',
      newFolder: 'New Folder',
      createBtn: '+ Create Managed Agent',
      useCasesTitle: 'Start from a use case (9 use cases)',
      runNow: 'Run Now',
      importFrom: 'Import from',
    },
    voice: {
      title: 'Voice AI Agents',
      createBtn: '+ Create Voice Agent',
      testCallBtn: 'Make a test call',
      testCallActive: 'WebRTC test call active...',
      endCallBtn: 'End Call',
    },
    conv: {
      title: 'Conversation AI Agents',
      subtitle: 'Create and manage multiple omnichannel agents (SMS, WhatsApp, Turbo-Static Live Chat).',
      manageKb: 'Manage Knowledge Base',
      createBtn: '+ Create Agent',
      totalConversations: 'Total Conversations',
      kpiContacts: 'Total Unique Contacts',
      kpiActions: 'Total Actions Triggered',
      kpiAppointments: 'Total Appointment Booked',
      kpiTimeSaved: 'Time Saved',
      kpiMessages: 'Total Message',
      kpiAvgMessages: 'Avg Messages / Contact',
    },
    kb: {
      title: 'Knowledge base',
      subtitle: 'Create and manage multiple knowledge bases for your business.',
      searchPlaceholder: 'Ask a question across your Knowledge Base...',
      searchBtn: 'AI Search',
      createBtn: '+ Create knowledge base',
      createAiBtn: 'Create with AI',
      convertGapBtn: 'Convert to FAQ',
      addSourceBtn: '+ Add Web Source',
      addFaqBtn: '+ Add FAQ',
      gapsLabel: 'KB gaps',
    },
    templates: {
      title: 'Agent Templates',
      searchPlaceholder: 'Search for agents...',
      installBtn: '1-Click Install',
      installedMsg: 'Template installed into sub-account.',
      free: 'Free',
      paid: 'Paid',
    },
    contentAi: {
      title: 'Content AI',
      subtitle: 'Manage your AI generated content.',
      generateBtn: 'Generate Content',
      wordsGenerated: 'Total words generated',
      wordsPerDay: 'Words/day',
      textTab: 'Text',
      imageTab: 'Image',
      copyBtn: 'Copy',
    },
    logs: {
      title: 'Agent Logs',
      subtitle: 'View and manage agent activity logs.',
      searchPlaceholder: 'Search logs...',
      sessions: 'Sessions',
      metrics: 'Metrics',
      monitor: 'Monitor',
      transcriptTitle: 'Full Transcript',
      kbChunksTitle: 'Retrieved KB Chunks',
      toolCallsTitle: 'Tool Calls Executed',
    },
    usage: {
      title: 'AI Usage',
      planLabel: 'Plan',
      usageMonth: 'Usage this month',
      spendingLimit: 'Spending limit',
      editLimit: 'Edit Limit',
      setupTitle: 'Set up AI',
      usageOverTime: 'Usage over time',
      saveLimit: 'Save Limit',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      close: 'Close',
      actions: 'Actions',
      name: 'Name',
      status: 'Status',
    },
  },
};

export function getCrmS09Translations(locale: string | undefined): CrmS09I18nBundle {
  if (locale === 'es' || locale === 'en' || locale === 'pt-BR') {
    return CRM_S09_TRANSLATIONS[locale];
  }
  const lower = String(locale || '').toLowerCase();
  if (lower.startsWith('es')) return CRM_S09_TRANSLATIONS.es;
  if (lower.startsWith('en')) return CRM_S09_TRANSLATIONS.en;
  return CRM_S09_TRANSLATIONS['pt-BR'];
}
