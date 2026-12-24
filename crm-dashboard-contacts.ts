import { Locale } from './types';

// ============================================================================
// DASHBOARD & 235-WIDGET CATALOG TYPES
// ============================================================================

export type DashboardWidgetCategoryKey =
  | 'general'
  | 'contacts'
  | 'appointments'
  | 'opportunities'
  | 'visitor_data'
  | 'emails'
  | 'sms'
  | 'calls'
  | 'conversations'
  | 'payments'
  | 'meta_ads'
  | 'google_ads'
  | 'social_planner'
  | 'reputation'
  | 'google_analytics';

export type DashboardChartType =
  | 'donut'
  | 'bar'
  | 'gauge'
  | 'funnel'
  | 'table'
  | 'list'
  | 'metric'
  | 'line'
  | 'text'
  | 'embed'
  | 'image';

export type DashboardThemeKey = 'clean_light' | 'slate_modern' | 'violet_pulse' | 'emerald_executive';

export interface DashboardWidgetCategoryDef {
  key: DashboardWidgetCategoryKey;
  count: number;
  defaultChartType: DashboardChartType;
}

export interface DashboardWidgetCatalogItem {
  id: string;
  key: string;
  title: string;
  description: string;
  category: DashboardWidgetCategoryKey;
  chartType: DashboardChartType;
  recommended?: boolean;
}

export interface DashboardWidgetInstance {
  id: string;
  widgetKey: string;
  title: string;
  category: DashboardWidgetCategoryKey | 'custom' | 'element';
  chartType: DashboardChartType;
  colSpan: 1 | 2 | 3;
  height: 'sm' | 'md' | 'lg';
  config: Record<string, unknown>;
}

export interface DashboardStickyNote {
  id: string;
  text: string;
  color: 'amber' | 'sky' | 'emerald' | 'violet';
  createdAt: string;
}

export interface DashboardCustomMetric {
  id: string;
  name: string;
  formula: string;
  unit: 'number' | 'currency' | 'percent';
  value: number;
  createdAt: string;
}

export interface CrmDashboard {
  id: string;
  locationId: string;
  name: string;
  isDefault: boolean;
  theme: DashboardThemeKey;
  dateRange: string;
  quickFilters: {
    pipeline: string;
    assignedTo: string;
    tag: string;
    source: string;
  };
  widgets: DashboardWidgetInstance[];
  stickyNotes: DashboardStickyNote[];
  customMetrics: DashboardCustomMetric[];
  history: Array<{ version: number; savedAt: string; widgetCount: number }>;
  updatedAt: string;
  createdAt: string;
}

export const DASHBOARD_WIDGET_CATEGORIES: DashboardWidgetCategoryDef[] = [
  { key: 'general', count: 15, defaultChartType: 'metric' },
  { key: 'contacts', count: 17, defaultChartType: 'bar' },
  { key: 'appointments', count: 37, defaultChartType: 'metric' },
  { key: 'opportunities', count: 17, defaultChartType: 'donut' },
  { key: 'visitor_data', count: 13, defaultChartType: 'line' },
  { key: 'emails', count: 11, defaultChartType: 'bar' },
  { key: 'sms', count: 5, defaultChartType: 'metric' },
  { key: 'calls', count: 13, defaultChartType: 'metric' },
  { key: 'conversations', count: 16, defaultChartType: 'bar' },
  { key: 'payments', count: 17, defaultChartType: 'metric' },
  { key: 'meta_ads', count: 16, defaultChartType: 'table' },
  { key: 'google_ads', count: 11, defaultChartType: 'table' },
  { key: 'social_planner', count: 18, defaultChartType: 'bar' },
  { key: 'reputation', count: 16, defaultChartType: 'gauge' },
  { key: 'google_analytics', count: 13, defaultChartType: 'line' },
];

export const DASHBOARD_CATALOG_TOTAL_COUNT = DASHBOARD_WIDGET_CATEGORIES.reduce(
  (sum, c) => sum + c.count,
  0
);

export const DEFAULT_DASHBOARD_WIDGET_KEYS = [
  'opportunity_status',
  'opportunity_value',
  'conversion_rate',
  'funnel',
  'stages_distribution',
  'tasks',
  'manual_actions',
  'lead_source_report',
  'google_analytics_count',
  'google_analytics_chart',
  'google_business_profile',
  'meta_ads_report',
  'google_ads_report',
  'email_health_sales_efficiency',
] as const;

export type DefaultDashboardWidgetKey = (typeof DEFAULT_DASHBOARD_WIDGET_KEYS)[number];

export const DASHBOARD_THEMES: Array<{
  key: DashboardThemeKey;
  canvasClass: string;
  cardClass: string;
  accentHex: string;
}> = [
  { key: 'clean_light', canvasClass: 'bg-slate-50', cardClass: 'bg-white border-slate-200', accentHex: '#2563eb' },
  { key: 'slate_modern', canvasClass: 'bg-slate-100', cardClass: 'bg-white border-slate-300', accentHex: '#0f172a' },
  { key: 'violet_pulse', canvasClass: 'bg-violet-50/50', cardClass: 'bg-white border-violet-200', accentHex: '#7c3aed' },
  { key: 'emerald_executive', canvasClass: 'bg-emerald-50/40', cardClass: 'bg-white border-emerald-200', accentHex: '#059669' },
];

export function buildDashboardWidgetCatalog(): DashboardWidgetCatalogItem[] {
  const recommended: DashboardWidgetCatalogItem[] = [
    {
      id: 'rec_contacts_count',
      key: 'contacts_count',
      title: 'Contacts count',
      description: 'See your total Contacts',
      category: 'contacts',
      chartType: 'metric',
      recommended: true,
    },
    {
      id: 'rec_opened_opps',
      key: 'opened_opportunities',
      title: 'Opened Opportunities',
      description: 'See how many are open',
      category: 'opportunities',
      chartType: 'metric',
      recommended: true,
    },
    {
      id: 'rec_funnel_views',
      key: 'total_funnel_views',
      title: 'Total funnel views',
      description: 'See total views across funnels',
      category: 'visitor_data',
      chartType: 'line',
      recommended: true,
    },
    {
      id: 'rec_contacts_source',
      key: 'contacts_by_source',
      title: 'Contacts by source',
      description: 'Compare Contacts by source',
      category: 'contacts',
      chartType: 'table',
      recommended: true,
    },
  ];

  const items: DashboardWidgetCatalogItem[] = [];
  for (const cat of DASHBOARD_WIDGET_CATEGORIES) {
    const label = cat.key.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
    for (let i = 1; i <= cat.count; i++) {
      items.push({
        id: `${cat.key}_w_${i}`,
        key: `${cat.key}_metric_${i}`,
        title: `${label} Widget #${i}`,
        description: `${label} KPI visualization (${cat.defaultChartType})`,
        category: cat.key,
        chartType: cat.defaultChartType,
      });
    }
  }
  return [...recommended, ...items];
}

// ============================================================================
// CONTACTS, SMART LISTS, BULK ACTIONS, TASKS & COMPANIES (14 EXACT COLUMNS)
// ============================================================================

export type ContactDndChannel =
  | 'all'
  | 'calls_voicemails'
  | 'sms'
  | 'emails'
  | 'whatsapp'
  | 'gmb'
  | 'facebook'
  | 'instagram'
  | 'inbound_calls_sms';

export const CONTACT_DND_CHANNELS: ContactDndChannel[] = [
  'all',
  'calls_voicemails',
  'sms',
  'emails',
  'whatsapp',
  'gmb',
  'facebook',
  'instagram',
  'inbound_calls_sms',
];

export type ContactBulkActionType =
  | 'add_contact'
  | 'pipeline_change'
  | 'add_to_automation'
  | 'send_sms'
  | 'send_email'
  | 'add_tag'
  | 'remove_tag'
  | 'delete_contacts'
  | 'send_review_request'
  | 'export_contacts'
  | 'import_contacts'
  | 'merge_contacts'
  | 'assign_company_owner'
  | 'whatsapp_broadcast';

export const CONTACT_BULK_ACTION_TYPES: ContactBulkActionType[] = [
  'add_contact',
  'pipeline_change',
  'add_to_automation',
  'send_sms',
  'send_email',
  'add_tag',
  'remove_tag',
  'delete_contacts',
  'send_review_request',
  'export_contacts',
  'import_contacts',
  'merge_contacts',
  'assign_company_owner',
  'whatsapp_broadcast',
];

export const COMPANY_TABLE_COLUMNS = [
  'companyName',
  'phone',
  'email',
  'website',
  'address',
  'state',
  'city',
  'description',
  'postalCode',
  'country',
  'domainName',
  'createdAt',
  'updatedAt',
  'createdBy',
] as const;

export type CompanyTableColumnKey = (typeof COMPANY_TABLE_COLUMNS)[number];

export interface CrmContact {
  id: string;
  locationId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  companyId: string | null;
  businessName: string;
  source: string;
  tags: string[];
  assignedTo: string;
  followers: string[];
  leadScore: number;
  city: string;
  state: string;
  country: string;
  timezone: string;
  website: string;
  birthday: string;
  dnd: Record<ContactDndChannel, boolean>;
  additionalEmails: string[];
  additionalPhones: string[];
  opportunitiesCount: number;
  activeAutomations: string[];
  customFields: Record<string, string>;
  lastActivityAt: string;
  isExample?: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmSmartListFilterRule {
  field: 'tag' | 'source' | 'assignedTo' | 'city' | 'state' | 'dnd' | 'businessName';
  operator: 'equals' | 'contains' | 'not_equals';
  value: string;
}

export interface CrmSmartList {
  id: string;
  locationId: string;
  name: string;
  logic: 'AND' | 'OR';
  filters: CrmSmartListFilterRule[];
  isShared: boolean;
  isSystem?: boolean;
  createdBy: string;
  createdAt: string;
}

export interface CrmContactTask {
  id: string;
  locationId: string;
  contactId: string | null;
  contactName: string;
  title: string;
  description: string;
  assignedTo: string;
  dueDate: string;
  status: 'pending' | 'completed';
  isExample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmContactNote {
  id: string;
  locationId: string;
  contactId: string;
  body: string;
  authorEmail: string;
  createdAt: string;
}

export interface CrmContactActivity {
  id: string;
  locationId: string;
  contactId: string;
  kind: 'system' | 'message' | 'task' | 'note' | 'pipeline' | 'form' | 'tag';
  channel?: 'sms' | 'email' | 'whatsapp' | 'internal_comment' | 'live_chat';
  direction?: 'inbound' | 'outbound' | 'internal';
  title: string;
  detail: string;
  createdAt: string;
}

export interface CrmCompany {
  id: string;
  locationId: string;
  companyName: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  state: string;
  city: string;
  description: string;
  postalCode: string;
  country: string;
  domainName: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  isExample?: boolean;
}

export interface CrmBulkActionRecord {
  id: string;
  locationId: string;
  actionLabel: string;
  operation: ContactBulkActionType;
  status: 'queued' | 'in_progress' | 'complete' | 'paused' | 'cancelled';
  userEmail: string;
  createdAt: string;
  completedAt: string | null;
  stats: {
    total: number;
    success: number;
    failed: number;
    skipped: number;
  };
  targetIds: string[];
  canUndo: boolean;
}

// ============================================================================
// I18N (100% PARITY ACROSS pt-BR, es, en — ZERO EMOJIS)
// ============================================================================

export interface CrmS04I18nBundle {
  dashboard: {
    newBtn: string;
    quickFilters: string;
    refresh: string;
    addStickyNote: string;
    summaryBtn: string;
    editBtn: string;
    backToView: string;
    savedBadge: string;
    undo: string;
    redo: string;
    versionHistory: string;
    sendReport: string;
    clearExamples: string;
    cloneDashboard: string;
    renameDashboard: string;
    deleteDashboard: string;
    deleteConfirmTitle: string;
    deleteConfirmBody: string;
    statusChangeSubtitle: string;
    totalRevenue: string;
    salesPipeline: string;
    marketingPipeline: string;
    cardFilterTitle: string;
    editStickyPlaceholder: string;
    funnelColumns: {
      stage: string;
      count: string;
      value: string;
      nextStepConversion: string;
      cumulative: string;
    };
    dateRangeOptions: Record<string, string>;
    allPipelines: string;
    allUsers: string;
    allTags: string;
    allSources: string;
    editorTabs: {
      widget: string;
      themes: string;
      builtIn: string;
      customMetrics: string;
      elements: string;
    };
    searchWidgetsPlaceholder: string;
    recommendedTitle: string;
    browseByCategory: string;
    catalogCountTemplate: string;
    customMetricName: string;
    customMetricFormula: string;
    addCustomMetric: string;
    addElement: string;
    addWidget: string;
    removeWidget: string;
    duplicateWidget: string;
    stickyPlaceholder: string;
    summaryModalTitle: string;
    summaryModalClose: string;
    reportSentToast: string;
    trialCardBadge: string;
    trialCardTitle: string;
    trialCardCta: string;
    trialCardFooter: string;
    widgets: Record<DefaultDashboardWidgetKey, string>;
    categories: Record<DashboardWidgetCategoryKey, string>;
    themes: Record<DashboardThemeKey, string>;
  };
  contacts: {
    tabs: {
      smartLists: string;
      bulkActions: string;
      restore: string;
      tasks: string;
      companies: string;
    };
    searchPlaceholder: string;
    moreFilters: string;
    saveSmartList: string;
    columnsBtn: string;
    selectedTemplate: string;
    selectAll: string;
    clearSelection: string;
    emptyState: string;
    addContactTitle: string;
    importTitle: string;
    mergeTitle: string;
    applyFilter: string;
    deleteConfirm: string;
    actions: Record<ContactBulkActionType, string>;
    tableCols: {
      name: string;
      phone: string;
      email: string;
      created: string;
      lastActivity: string;
      tags: string;
      assignedTo: string;
      businessName: string;
      source: string;
      city: string;
      state: string;
      country: string;
      dnd: string;
      leadScore: string;
    };
    bulkTable: {
      actionLabel: string;
      operation: string;
      status: string;
      user: string;
      created: string;
      completed: string;
      statistics: string;
      undo: string;
      empty: string;
    };
    restore: {
      title: string;
      subtitle: string;
      restoreBtn: string;
      empty: string;
      deletedAt: string;
    };
    tasks: {
      addBtn: string;
      pending: string;
      completed: string;
      overdue: string;
      dueToday: string;
      allUsers: string;
      titleLabel: string;
      dueDateLabel: string;
      contactLabel: string;
      empty: string;
    };
    companies: {
      addBtn: string;
      importBtn: string;
      countTemplate: string;
      empty: string;
      columns: Record<CompanyTableColumnKey, string>;
    };
    detail360: {
      backToList: string;
      owner: string;
      followers: string;
      leadScore: string;
      tags: string;
      addTagPlaceholder: string;
      dndTitle: string;
      dndChannels: Record<ContactDndChannel, string>;
      hideEmptyFields: string;
      generalInfo: string;
      additionalInfo: string;
      customFields: string;
      opportunities: string;
      automations: string;
      company: string;
      composerPlaceholder: string;
      sendBtn: string;
      rightTabs: {
        activity: string;
        tasks: string;
        notes: string;
        appointments: string;
        documents: string;
        payments: string;
        associations: string;
      };
      addNotePlaceholder: string;
      addNoteBtn: string;
    };
    common: {
      save: string;
      cancel: string;
      close: string;
      delete: string;
      edit: string;
      create: string;
      all: string;
      exportCsv: string;
      loading: string;
    };
  };
}

export const CRM_S04_TRANSLATIONS: Record<Locale, CrmS04I18nBundle> = {
  'pt-BR': {
    dashboard: {
      newBtn: '+ Novo',
      quickFilters: 'Filtros rápidos',
      refresh: 'Atualizar painel',
      addStickyNote: 'Nota adesiva',
      summaryBtn: 'Resumo IA',
      editBtn: 'Editar painel',
      backToView: 'Concluir edição',
      savedBadge: 'Salvo',
      undo: 'Desfazer',
      redo: 'Refazer',
      versionHistory: 'Histórico',
      sendReport: 'Enviar relatório',
      clearExamples: 'Limpar exemplos',
      cloneDashboard: 'Clonar painel',
      renameDashboard: 'Renomear painel',
      deleteDashboard: 'Excluir painel',
      deleteConfirmTitle: 'Excluir painel?',
      deleteConfirmBody: 'Esta ação remove o painel selecionado e seus widgets personalizados. Deseja continuar?',
      statusChangeSubtitle: '(Alteração de status)',
      totalRevenue: 'Receita total',
      salesPipeline: 'Pipeline de Vendas',
      marketingPipeline: 'Pipeline de Marketing',
      cardFilterTitle: 'Filtrar widget',
      editStickyPlaceholder: 'Editar nota adesiva...',
      funnelColumns: {
        stage: 'Etapa',
        count: 'Oportunidades',
        value: 'Valor',
        nextStepConversion: 'Conversão próxima etapa',
        cumulative: 'Cumulativo',
      },
      dateRangeOptions: {
        today: 'Hoje',
        yesterday: 'Ontem',
        last_7_days: 'Últimos 7 dias',
        last_30_days: 'Últimos 30 dias',
        this_month: 'Este mês',
        last_month: 'Mês anterior',
        this_year: 'Este ano',
      },
      allPipelines: 'Todos os pipelines',
      allUsers: 'Todos os usuários',
      allTags: 'Todas as tags',
      allSources: 'Todas as origens',
      editorTabs: {
        widget: 'Widget',
        themes: 'Temas',
        builtIn: 'Nativos',
        customMetrics: 'Métricas custom',
        elements: 'Elementos',
      },
      searchWidgetsPlaceholder: 'Buscar widgets...',
      recommendedTitle: 'Recomendados para seu negócio',
      browseByCategory: 'Navegar por categoria',
      catalogCountTemplate: '{count} widgets nativos disponíveis',
      customMetricName: 'Nome da métrica',
      customMetricFormula: 'Fórmula (ex.: Receita / Leads)',
      addCustomMetric: 'Adicionar métrica',
      addElement: 'Inserir elemento',
      addWidget: 'Adicionar',
      removeWidget: 'Remover',
      duplicateWidget: 'Duplicar',
      stickyPlaceholder: 'Escreva uma anotação rápida...',
      summaryModalTitle: 'Resumo Executivo por IA',
      summaryModalClose: 'Fechar',
      reportSentToast: 'Relatório enviado para fila de e-mail com sucesso.',
      trialCardBadge: 'Visível para Proprietários e Admins',
      trialCardTitle: 'Maximize seu Trial - Participe da chamada gratuita e ganhe $25 na hora!',
      trialCardCta: 'Entrar na chamada e ganhar $25',
      trialCardFooter: '13 dias restantes para garantir sua vaga.',
      widgets: {
        opportunity_status: 'Status das oportunidades',
        opportunity_value: 'Valor das oportunidades',
        conversion_rate: 'Taxa de conversão',
        funnel: 'Funil',
        stages_distribution: 'Distribuição por etapa',
        tasks: 'Tarefas',
        manual_actions: 'Ações manuais',
        lead_source_report: 'Relatório de origem de leads',
        google_analytics_count: 'Contagem Google Analytics',
        google_analytics_chart: 'Gráfico Google Analytics',
        google_business_profile: 'Perfil da Empresa Google',
        meta_ads_report: 'Relatório Meta Ads',
        google_ads_report: 'Relatório Google Ads',
        email_health_sales_efficiency: 'Saúde de e-mail e eficiência de vendas',
      },
      categories: {
        general: 'Geral',
        contacts: 'Contatos',
        appointments: 'Agendamentos',
        opportunities: 'Oportunidades',
        visitor_data: 'Dados de visitantes',
        emails: 'E-mails',
        sms: 'SMS',
        calls: 'Chamadas',
        conversations: 'Conversas',
        payments: 'Pagamentos',
        meta_ads: 'Meta Ads',
        google_ads: 'Google Ads',
        social_planner: 'Social Planner',
        reputation: 'Reputação',
        google_analytics: 'Google Analytics',
      },
      themes: {
        clean_light: 'Claro Profissional',
        slate_modern: 'Slate Moderno',
        violet_pulse: 'Pulso Violeta',
        emerald_executive: 'Esmeralda Executivo',
      },
    },
    contacts: {
      tabs: {
        smartLists: 'Smart Lists',
        bulkActions: 'Ações em Massa',
        restore: 'Restaurar',
        tasks: 'Tarefas',
        companies: 'Empresas',
      },
      searchPlaceholder: 'Buscar por nome, e-mail, telefone ou tag...',
      moreFilters: 'Mais Filtros',
      saveSmartList: 'Salvar como Smart List',
      columnsBtn: 'Colunas',
      selectedTemplate: '{count} selecionado(s)',
      selectAll: 'Selecionar todos',
      clearSelection: 'Limpar',
      emptyState: 'Nenhum contato encontrado para este filtro.',
      addContactTitle: 'Adicionar contato',
      importTitle: 'Importar contatos (CSV)',
      mergeTitle: 'Mesclar contatos selecionados',
      applyFilter: 'Aplicar',
      deleteConfirm: 'Mover contatos selecionados para a lixeira recuperável (Restore)?',
      actions: {
        add_contact: '+ Novo Contato',
        pipeline_change: 'Pipeline',
        add_to_automation: 'Automação',
        send_sms: 'SMS',
        send_email: 'E-mail',
        add_tag: 'Adicionar Tag',
        remove_tag: 'Remover Tag',
        delete_contacts: 'Excluir',
        send_review_request: 'Avaliação',
        export_contacts: 'Exportar',
        import_contacts: 'Importar',
        merge_contacts: 'Mesclar',
        assign_company_owner: 'Empresa/Dono',
        whatsapp_broadcast: 'WhatsApp',
      },
      tableCols: {
        name: 'Nome',
        phone: 'Telefone',
        email: 'E-mail',
        created: 'Criado em',
        lastActivity: 'Última atividade',
        tags: 'Tags',
        assignedTo: 'Responsável',
        businessName: 'Empresa',
        source: 'Origem',
        city: 'Cidade',
        state: 'Estado',
        country: 'País',
        dnd: 'DND',
        leadScore: 'Score',
      },
      bulkTable: {
        actionLabel: 'Rótulo da ação',
        operation: 'Operação',
        status: 'Status',
        user: 'Usuário',
        created: 'Criado',
        completed: 'Concluído',
        statistics: 'Estatísticas',
        undo: 'Desfazer',
        empty: 'Nenhuma operação em massa registrada ainda.',
      },
      restore: {
        title: 'Contatos excluídos (Restore)',
        subtitle: 'Contatos permanecem recuperáveis por 60 dias com histórico e tags intactos.',
        restoreBtn: 'Restaurar selecionados',
        empty: 'Nenhum contato na lixeira no momento.',
        deletedAt: 'Excluído em',
      },
      tasks: {
        addBtn: '+ Nova Tarefa',
        pending: 'Pendentes',
        completed: 'Concluídas',
        overdue: 'Atrasadas',
        dueToday: 'Hoje',
        allUsers: 'Todos os usuários',
        titleLabel: 'Título da tarefa',
        dueDateLabel: 'Vencimento',
        contactLabel: 'Contato vinculado',
        empty: 'Nenhuma tarefa encontrada.',
      },
      companies: {
        addBtn: '+ Nova Empresa',
        importBtn: 'Importar',
        countTemplate: '{count} empresas',
        empty: 'Nenhuma empresa cadastrada ainda.',
        columns: {
          companyName: 'Nome da Empresa',
          phone: 'Telefone',
          email: 'E-mail',
          website: 'Site',
          address: 'Endereço',
          state: 'Estado',
          city: 'Cidade',
          description: 'Descrição',
          postalCode: 'CEP',
          country: 'País',
          domainName: 'Domínio',
          createdAt: 'Criado em',
          updatedAt: 'Atualizado em',
          createdBy: 'Criado por',
        },
      },
      detail360: {
        backToList: 'Voltar para Contatos',
        owner: 'Responsável',
        followers: 'Seguidores',
        leadScore: 'Lead Score',
        tags: 'Tags',
        addTagPlaceholder: 'Nova tag...',
        dndTitle: 'Não Perturbe (DND)',
        dndChannels: {
          all: 'Todos os canais',
          calls_voicemails: 'Chamadas e voicemail',
          sms: 'Mensagens SMS',
          emails: 'E-mails',
          whatsapp: 'WhatsApp',
          gmb: 'Google Messages',
          facebook: 'Facebook',
          instagram: 'Instagram',
          inbound_calls_sms: 'Chamadas e SMS recebidos',
        },
        hideEmptyFields: 'Ocultar campos vazios',
        generalInfo: 'Informações Gerais',
        additionalInfo: 'Informações Adicionais',
        customFields: 'Campos Personalizados',
        opportunities: 'Oportunidades',
        automations: 'Automações Ativas',
        company: 'Empresa Vinculada',
        composerPlaceholder: 'Digite sua mensagem para este contato...',
        sendBtn: 'Enviar',
        rightTabs: {
          activity: 'Atividade',
          tasks: 'Tarefas',
          notes: 'Notas',
          appointments: 'Agendas',
          documents: 'Docs',
          payments: 'Pagamentos',
          associations: 'Vínculos',
        },
        addNotePlaceholder: 'Escreva uma nota interna...',
        addNoteBtn: 'Salvar nota',
      },
      common: {
        save: 'Salvar',
        cancel: 'Cancelar',
        close: 'Fechar',
        delete: 'Excluir',
        edit: 'Editar',
        create: 'Criar',
        all: 'Todos',
        exportCsv: 'Exportar CSV',
        loading: 'Carregando...',
      },
    },
  },
  es: {
    dashboard: {
      newBtn: '+ Nuevo',
      quickFilters: 'Filtros rápidos',
      refresh: 'Actualizar panel',
      addStickyNote: 'Nota adhesiva',
      summaryBtn: 'Resumen IA',
      editBtn: 'Editar panel',
      backToView: 'Finalizar edición',
      savedBadge: 'Guardado',
      undo: 'Deshacer',
      redo: 'Rehacer',
      versionHistory: 'Historial',
      sendReport: 'Enviar informe',
      clearExamples: 'Limpiar ejemplos',
      cloneDashboard: 'Clonar panel',
      renameDashboard: 'Renombrar panel',
      deleteDashboard: 'Eliminar panel',
      deleteConfirmTitle: '¿Eliminar panel?',
      deleteConfirmBody: 'Esta acción elimina el panel seleccionado y sus widgets personalizados. ¿Deseas continuar?',
      statusChangeSubtitle: '(Cambio de estado)',
      totalRevenue: 'Ingresos totales',
      salesPipeline: 'Pipeline de Ventas',
      marketingPipeline: 'Pipeline de Marketing',
      cardFilterTitle: 'Filtrar widget',
      editStickyPlaceholder: 'Editar nota adhesiva...',
      funnelColumns: {
        stage: 'Etapa',
        count: 'Oportunidades',
        value: 'Valor',
        nextStepConversion: 'Conversión siguiente etapa',
        cumulative: 'Acumulado',
      },
      dateRangeOptions: {
        today: 'Hoy',
        yesterday: 'Ayer',
        last_7_days: 'Últimos 7 días',
        last_30_days: 'Últimos 30 días',
        this_month: 'Este mes',
        last_month: 'Mes anterior',
        this_year: 'Este año',
      },
      allPipelines: 'Todos los pipelines',
      allUsers: 'Todos los usuarios',
      allTags: 'Todas las etiquetas',
      allSources: 'Todas las fuentes',
      editorTabs: {
        widget: 'Widget',
        themes: 'Temas',
        builtIn: 'Integrados',
        customMetrics: 'Métricas custom',
        elements: 'Elementos',
      },
      searchWidgetsPlaceholder: 'Buscar widgets...',
      recommendedTitle: 'Recomendados para tu negocio',
      browseByCategory: 'Explorar por categoría',
      catalogCountTemplate: '{count} widgets integrados disponibles',
      customMetricName: 'Nombre de métrica',
      customMetricFormula: 'Fórmula (ej.: Ingresos / Leads)',
      addCustomMetric: 'Agregar métrica',
      addElement: 'Insertar elemento',
      addWidget: 'Agregar',
      removeWidget: 'Eliminar',
      duplicateWidget: 'Duplicar',
      stickyPlaceholder: 'Escribe una nota rápida...',
      summaryModalTitle: 'Resumen Ejecutivo por IA',
      summaryModalClose: 'Cerrar',
      reportSentToast: 'Informe enviado a la cola de correo.',
      trialCardBadge: 'Visible para Propietarios y Admins',
      trialCardTitle: 'Maximiza tu prueba — ¡Únete a la llamada gratuita y recibe $25 al instante!',
      trialCardCta: 'Unirse a la llamada y ganar $25',
      trialCardFooter: '13 días restantes para asegurar tu lugar.',
      widgets: {
        opportunity_status: 'Estado de oportunidades',
        opportunity_value: 'Valor de oportunidades',
        conversion_rate: 'Tasa de conversión',
        funnel: 'Embudo',
        stages_distribution: 'Distribución por etapa',
        tasks: 'Tareas',
        manual_actions: 'Acciones manuales',
        lead_source_report: 'Informe por origen',
        google_analytics_count: 'Conteo Google Analytics',
        google_analytics_chart: 'Gráfico Google Analytics',
        google_business_profile: 'Perfil de Empresa Google',
        meta_ads_report: 'Informe Meta Ads',
        google_ads_report: 'Informe Google Ads',
        email_health_sales_efficiency: 'Salud de correo y eficiencia comercial',
      },
      categories: {
        general: 'General',
        contacts: 'Contactos',
        appointments: 'Citas',
        opportunities: 'Oportunidades',
        visitor_data: 'Datos de visitantes',
        emails: 'Correos',
        sms: 'SMS',
        calls: 'Llamadas',
        conversations: 'Conversaciones',
        payments: 'Pagos',
        meta_ads: 'Meta Ads',
        google_ads: 'Google Ads',
        social_planner: 'Social Planner',
        reputation: 'Reputación',
        google_analytics: 'Google Analytics',
      },
      themes: {
        clean_light: 'Claro Profesional',
        slate_modern: 'Slate Moderno',
        violet_pulse: 'Pulso Violeta',
        emerald_executive: 'Esmeralda Ejecutivo',
      },
    },
    contacts: {
      tabs: {
        smartLists: 'Smart Lists',
        bulkActions: 'Acciones Masivas',
        restore: 'Restaurar',
        tasks: 'Tareas',
        companies: 'Empresas',
      },
      searchPlaceholder: 'Buscar por nombre, correo, teléfono o etiqueta...',
      moreFilters: 'Más Filtros',
      saveSmartList: 'Guardar como Smart List',
      columnsBtn: 'Columnas',
      selectedTemplate: '{count} seleccionado(s)',
      selectAll: 'Seleccionar todos',
      clearSelection: 'Limpiar',
      emptyState: 'No se encontraron contactos para este filtro.',
      addContactTitle: 'Agregar contacto',
      importTitle: 'Importar contactos (CSV)',
      mergeTitle: 'Combinar contactos seleccionados',
      applyFilter: 'Aplicar',
      deleteConfirm: '¿Mover los contactos seleccionados a la papelera recuperable (Restaurar)?',
      actions: {
        add_contact: '+ Nuevo Contacto',
        pipeline_change: 'Pipeline',
        add_to_automation: 'Automatización',
        send_sms: 'SMS',
        send_email: 'Correo',
        add_tag: 'Agregar etiqueta',
        remove_tag: 'Quitar Tag',
        delete_contacts: 'Eliminar',
        send_review_request: 'Reseña',
        export_contacts: 'Exportar',
        import_contacts: 'Importar',
        merge_contacts: 'Combinar',
        assign_company_owner: 'Empresa/Dueño',
        whatsapp_broadcast: 'WhatsApp',
      },
      tableCols: {
        name: 'Nombre',
        phone: 'Teléfono',
        email: 'Correo',
        created: 'Creado',
        lastActivity: 'Última actividad',
        tags: 'Etiquetas',
        assignedTo: 'Asignado a',
        businessName: 'Empresa',
        source: 'Fuente',
        city: 'Ciudad',
        state: 'Estado',
        country: 'País',
        dnd: 'DND',
        leadScore: 'Puntaje',
      },
      bulkTable: {
        actionLabel: 'Etiqueta de acción',
        operation: 'Operación',
        status: 'Estado',
        user: 'Usuario',
        created: 'Creado',
        completed: 'Completado',
        statistics: 'Estadísticas',
        undo: 'Deshacer',
        empty: 'No hay acciones masivas registradas aún.',
      },
      restore: {
        title: 'Contactos eliminados (Restore)',
        subtitle: 'Los contactos permanecen recuperables por 60 días con historial intacto.',
        restoreBtn: 'Restaurar seleccionados',
        empty: 'No hay contactos en la papelera.',
        deletedAt: 'Eliminado el',
      },
      tasks: {
        addBtn: '+ Nueva Tarea',
        pending: 'Pendientes',
        completed: 'Completadas',
        overdue: 'Vencidas',
        dueToday: 'Hoy',
        allUsers: 'Todos los usuarios',
        titleLabel: 'Título de la tarea',
        dueDateLabel: 'Vencimiento',
        contactLabel: 'Contacto vinculado',
        empty: 'No se encontraron tareas.',
      },
      companies: {
        addBtn: '+ Nueva Empresa',
        importBtn: 'Importar',
        countTemplate: '{count} empresas',
        empty: 'No hay empresas registradas.',
        columns: {
          companyName: 'Nombre de Empresa',
          phone: 'Teléfono',
          email: 'Email',
          website: 'Sitio web',
          address: 'Dirección',
          state: 'Estado',
          city: 'Ciudad',
          description: 'Descripción',
          postalCode: 'Código postal',
          country: 'País',
          domainName: 'Dominio',
          createdAt: 'Creado el',
          updatedAt: 'Actualizado el',
          createdBy: 'Creado por',
        },
      },
      detail360: {
        backToList: 'Volver a Contactos',
        owner: 'Asignado a',
        followers: 'Seguidores',
        leadScore: 'Lead Score',
        tags: 'Etiquetas',
        addTagPlaceholder: 'Nueva etiqueta...',
        dndTitle: 'No Molestar (DND)',
        dndChannels: {
          all: 'Todos los canales',
          calls_voicemails: 'Llamadas y buzón',
          sms: 'Mensajes SMS',
          emails: 'Correos',
          whatsapp: 'WhatsApp',
          gmb: 'Google Messages',
          facebook: 'Facebook',
          instagram: 'Instagram',
          inbound_calls_sms: 'Llamadas y SMS entrantes',
        },
        hideEmptyFields: 'Ocultar campos vacíos',
        generalInfo: 'Información General',
        additionalInfo: 'Información Adicional',
        customFields: 'Campos Personalizados',
        opportunities: 'Oportunidades',
        automations: 'Automatizaciones Activas',
        company: 'Empresa Vinculada',
        composerPlaceholder: 'Escribe tu mensaje para este contacto...',
        sendBtn: 'Enviar',
        rightTabs: {
          activity: 'Actividad',
          tasks: 'Tareas',
          notes: 'Notas',
          appointments: 'Citas',
          documents: 'Docs',
          payments: 'Pagos',
          associations: 'Vínculos',
        },
        addNotePlaceholder: 'Escribe una nota interna...',
        addNoteBtn: 'Guardar nota',
      },
      common: {
        save: 'Guardar',
        cancel: 'Cancelar',
        close: 'Cerrar',
        delete: 'Eliminar',
        edit: 'Editar',
        create: 'Crear',
        all: 'Todos',
        exportCsv: 'Exportar CSV',
        loading: 'Cargando...',
      },
    },
  },
  en: {
    dashboard: {
      newBtn: '+ New',
      quickFilters: 'Quick filters',
      refresh: 'Refresh dashboard',
      addStickyNote: 'Add sticky note',
      summaryBtn: 'Dashboard summary',
      editBtn: 'Edit dashboard',
      backToView: 'Done editing',
      savedBadge: 'Saved',
      undo: 'Undo',
      redo: 'Redo',
      versionHistory: 'History',
      sendReport: 'Send as report',
      clearExamples: 'Clear examples',
      cloneDashboard: 'Clone dashboard',
      renameDashboard: 'Rename dashboard',
      deleteDashboard: 'Delete dashboard',
      deleteConfirmTitle: 'Delete dashboard?',
      deleteConfirmBody: 'This action removes the selected dashboard and its custom widgets. Do you want to continue?',
      statusChangeSubtitle: '(Status change)',
      totalRevenue: 'Total revenue',
      salesPipeline: 'Sales Pipeline',
      marketingPipeline: 'Marketing Pipeline',
      cardFilterTitle: 'Filter widget',
      editStickyPlaceholder: 'Edit sticky note...',
      funnelColumns: {
        stage: 'Stage',
        count: 'Opportunities',
        value: 'Value',
        nextStepConversion: 'Next step conversion',
        cumulative: 'Cumulative',
      },
      dateRangeOptions: {
        today: 'Today',
        yesterday: 'Yesterday',
        last_7_days: 'Last 7 days',
        last_30_days: 'Last 30 days',
        this_month: 'This month',
        last_month: 'Last month',
        this_year: 'This year',
      },
      allPipelines: 'All pipelines',
      allUsers: 'All users',
      allTags: 'All tags',
      allSources: 'All sources',
      editorTabs: {
        widget: 'Widget',
        themes: 'Themes',
        builtIn: 'Built-in',
        customMetrics: 'Custom metrics',
        elements: 'Elements',
      },
      searchWidgetsPlaceholder: 'Search widgets...',
      recommendedTitle: 'Recommended for your business',
      browseByCategory: 'Browse by category',
      catalogCountTemplate: '{count} built-in widgets available',
      customMetricName: 'Metric name',
      customMetricFormula: 'Formula (e.g. Revenue / Leads)',
      addCustomMetric: 'Add metric',
      addElement: 'Add element',
      addWidget: 'Add',
      removeWidget: 'Remove',
      duplicateWidget: 'Duplicate',
      stickyPlaceholder: 'Write a quick sticky note...',
      summaryModalTitle: 'AI Executive Summary',
      summaryModalClose: 'Close',
      reportSentToast: 'Report queued for email delivery.',
      trialCardBadge: 'Visible To Agency Owners And Admins',
      trialCardTitle: 'Maximize Your Trial - Join Your Free Onboarding Call Now & Get $25 instantly!',
      trialCardCta: 'Join Zoom onboarding call & get $25',
      trialCardFooter: '13 days left, secure your spot!',
      widgets: {
        opportunity_status: 'Opportunity status',
        opportunity_value: 'Opportunity value',
        conversion_rate: 'Conversion rate',
        funnel: 'Funnel',
        stages_distribution: 'Stages distribution',
        tasks: 'Tasks',
        manual_actions: 'Manual actions',
        lead_source_report: 'Lead source report',
        google_analytics_count: 'Google Analytics count',
        google_analytics_chart: 'Google Analytics chart',
        google_business_profile: 'Google Business Profile',
        meta_ads_report: 'Meta Ads report',
        google_ads_report: 'Google Ads report',
        email_health_sales_efficiency: 'Email health & sales efficiency',
      },
      categories: {
        general: 'General',
        contacts: 'Contacts',
        appointments: 'Appointments',
        opportunities: 'Opportunities',
        visitor_data: 'Visitor data',
        emails: 'Emails',
        sms: 'SMS',
        calls: 'Calls',
        conversations: 'Conversations',
        payments: 'Payments',
        meta_ads: 'Meta Ads',
        google_ads: 'Google Ads',
        social_planner: 'Social Planner',
        reputation: 'Reputation',
        google_analytics: 'Google Analytics',
      },
      themes: {
        clean_light: 'Clean Light',
        slate_modern: 'Slate Modern',
        violet_pulse: 'Violet Pulse',
        emerald_executive: 'Emerald Executive',
      },
    },
    contacts: {
      tabs: {
        smartLists: 'Smart Lists',
        bulkActions: 'Bulk Actions',
        restore: 'Restore',
        tasks: 'Tasks',
        companies: 'Companies',
      },
      searchPlaceholder: 'Search by name, email, phone or tag...',
      moreFilters: 'More Filters',
      saveSmartList: 'Save as Smart List',
      columnsBtn: 'Columns',
      selectedTemplate: '{count} selected',
      selectAll: 'Select all',
      clearSelection: 'Clear',
      emptyState: 'No contacts match this filter.',
      addContactTitle: 'Add contact',
      importTitle: 'Import contacts (CSV)',
      mergeTitle: 'Merge selected contacts',
      applyFilter: 'Apply',
      deleteConfirm: 'Move selected contacts to recoverable trash (Restore)?',
      actions: {
        add_contact: '+ Add Contact',
        pipeline_change: 'Pipeline',
        add_to_automation: 'Automation',
        send_sms: 'SMS',
        send_email: 'Email',
        add_tag: 'Add Tag',
        remove_tag: 'Remove Tag',
        delete_contacts: 'Delete',
        send_review_request: 'Review Req',
        export_contacts: 'Export',
        import_contacts: 'Import',
        merge_contacts: 'Merge',
        assign_company_owner: 'Company/Owner',
        whatsapp_broadcast: 'WhatsApp',
      },
      tableCols: {
        name: 'Name',
        phone: 'Phone',
        email: 'Email',
        created: 'Created',
        lastActivity: 'Last Activity',
        tags: 'Tags',
        assignedTo: 'Assigned To',
        businessName: 'Business Name',
        source: 'Source',
        city: 'City',
        state: 'State',
        country: 'Country',
        dnd: 'DND',
        leadScore: 'Lead Score',
      },
      bulkTable: {
        actionLabel: 'Action Label',
        operation: 'Operation',
        status: 'Status',
        user: 'User',
        created: 'Created',
        completed: 'Completed',
        statistics: 'Statistics',
        undo: 'Undo',
        empty: 'No bulk operations recorded yet.',
      },
      restore: {
        title: 'Deleted Contacts (Restore)',
        subtitle: 'Contacts stay recoverable for 60 days with history and tags intact.',
        restoreBtn: 'Restore selected',
        empty: 'No deleted contacts right now.',
        deletedAt: 'Deleted At',
      },
      tasks: {
        addBtn: '+ Add Task',
        pending: 'Pending',
        completed: 'Completed',
        overdue: 'Overdue',
        dueToday: 'Due today',
        allUsers: 'All users',
        titleLabel: 'Task title',
        dueDateLabel: 'Due date',
        contactLabel: 'Linked contact',
        empty: 'No tasks found.',
      },
      companies: {
        addBtn: '+ Add Company',
        importBtn: 'Import',
        countTemplate: '{count} Companies',
        empty: 'No companies created yet.',
        columns: {
          companyName: 'Company Name',
          phone: 'Phone',
          email: 'Email',
          website: 'Website',
          address: 'Address',
          state: 'State',
          city: 'City',
          description: 'Description',
          postalCode: 'Postal Code',
          country: 'Country',
          domainName: 'Domain name',
          createdAt: 'Created At',
          updatedAt: 'Updated At',
          createdBy: 'Created By',
        },
      },
      detail360: {
        backToList: 'Back to Contacts',
        owner: 'Owner',
        followers: 'Followers',
        leadScore: 'Lead Score',
        tags: 'Tags',
        addTagPlaceholder: 'Add tag...',
        dndTitle: 'Do Not Disturb (DND)',
        dndChannels: {
          all: 'All Channels',
          calls_voicemails: 'Calls & Voicemails',
          sms: 'Text Messages',
          emails: 'Emails',
          whatsapp: 'WhatsApp',
          gmb: 'Google Messages',
          facebook: 'Facebook',
          instagram: 'Instagram',
          inbound_calls_sms: 'Inbound Calls & SMS',
        },
        hideEmptyFields: 'Hide Empty Fields',
        generalInfo: 'General Info',
        additionalInfo: 'Additional Info',
        customFields: 'Custom Fields',
        opportunities: 'Opportunities',
        automations: 'Active Automations',
        company: 'Linked Company',
        composerPlaceholder: 'Type a message to this contact...',
        sendBtn: 'Send',
        rightTabs: {
          activity: 'Activity',
          tasks: 'Tasks',
          notes: 'Notes',
          appointments: 'Appointments',
          documents: 'Documents',
          payments: 'Payments',
          associations: 'Associations',
        },
        addNotePlaceholder: 'Write an internal note...',
        addNoteBtn: 'Save note',
      },
      common: {
        save: 'Save',
        cancel: 'Cancel',
        close: 'Close',
        delete: 'Delete',
        edit: 'Edit',
        create: 'Create',
        all: 'All',
        exportCsv: 'Export CSV',
        loading: 'Loading...',
      },
    },
  },
};

export function getCrmS04Translations(locale: string | undefined): CrmS04I18nBundle {
  if (locale === 'es' || locale === 'en' || locale === 'pt-BR') {
    return CRM_S04_TRANSLATIONS[locale];
  }
  const lower = String(locale || '').toLowerCase();
  if (lower.startsWith('es')) return CRM_S04_TRANSLATIONS.es;
  if (lower.startsWith('en')) return CRM_S04_TRANSLATIONS.en;
  return CRM_S04_TRANSLATIONS['pt-BR'];
}

export function buildEmptyDndMap(): Record<ContactDndChannel, boolean> {
  return {
    all: false,
    calls_voicemails: false,
    sms: false,
    emails: false,
    whatsapp: false,
    gmb: false,
    facebook: false,
    instagram: false,
    inbound_calls_sms: false,
  };
}
