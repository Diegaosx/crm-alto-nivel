import { Locale } from './types';

// ============================================================================
// OPPORTUNITIES & PIPELINES CONTRACTS
// ============================================================================

export type OpportunityStatus = 'open' | 'won' | 'lost' | 'abandoned';
export type OpportunityDropZone = 'lost' | 'abandoned' | 'won' | 'delete';
export type OpportunityBulkOperation =
  | 'change_stage'
  | 'change_status'
  | 'assign_owner'
  | 'add_tag'
  | 'delete_opportunities';

export const OPPORTUNITY_STATUSES: OpportunityStatus[] = ['open', 'won', 'lost', 'abandoned'];
export const OPPORTUNITY_DROP_ZONES: OpportunityDropZone[] = ['lost', 'abandoned', 'won', 'delete'];
export const OPPORTUNITY_BULK_OPERATIONS: OpportunityBulkOperation[] = [
  'change_stage',
  'change_status',
  'assign_owner',
  'add_tag',
  'delete_opportunities',
];

export const OPPORTUNITY_CARD_FIELDS = [
  'value',
  'businessName',
  'source',
  'tags',
  'assignedTo',
  'createdAt',
  'quickActions',
] as const;
export type OpportunityCardFieldKey = (typeof OPPORTUNITY_CARD_FIELDS)[number];

export interface CrmPipelineStage {
  id: string;
  name: string;
  order: number;
  winProbabilityPct: number;
  visibleInFunnel: boolean;
  visibleInPie: boolean;
}

export interface CrmPipeline {
  id: string;
  locationId: string;
  name: string;
  isDefault: boolean;
  stages: CrmPipelineStage[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmOpportunity {
  id: string;
  locationId: string;
  pipelineId: string;
  stageId: string;
  title: string;
  contactId: string | null;
  contactName: string;
  businessName: string;
  source: string;
  valueCents: number;
  currency: string;
  status: OpportunityStatus;
  assignedTo: string;
  followers: string[];
  tags: string[];
  notes: string;
  tasksCount: number;
  expectedCloseDate: string;
  isExample?: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmOpportunityBulkAction {
  id: string;
  locationId: string;
  actionLabel: string;
  operation: OpportunityBulkOperation;
  status: 'queued' | 'in_progress' | 'complete' | 'failed';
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
}

export interface CrmOpportunityForecastRow {
  key: string;
  label: string;
  count: number;
  totalValueCents: number;
  weightedValueCents: number;
  wonValueCents: number;
  winProbabilityPct: number;
}

export interface CrmOpportunityForecast {
  pipelineId: string;
  pipelineName: string;
  period: string;
  quotaCents: number;
  openCount: number;
  openValueCents: number;
  weightedValueCents: number;
  wonValueCents: number;
  quotaAttainmentPct: number;
  byStage: CrmOpportunityForecastRow[];
  byOwner: CrmOpportunityForecastRow[];
}

// ============================================================================
// CALENDARS, APPOINTMENTS, SERVICES, RENTALS & CONNECTIONS CONTRACTS
// ============================================================================

export type CalendarType =
  | 'personal_booking'
  | 'round_robin'
  | 'class_booking'
  | 'collective_booking'
  | 'event_calendar';

export const CALENDAR_TYPES: CalendarType[] = [
  'personal_booking',
  'round_robin',
  'class_booking',
  'collective_booking',
  'event_calendar',
];

export type CalendarSettingsTabKey = 'meetings' | 'services' | 'rentals' | 'connections';
export const CALENDAR_SETTINGS_TABS: CalendarSettingsTabKey[] = [
  'meetings',
  'services',
  'rentals',
  'connections',
];

export type AppointmentStatus = 'confirmed' | 'showed' | 'no_show' | 'cancelled' | 'invalid';
export const APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'confirmed',
  'showed',
  'no_show',
  'cancelled',
  'invalid',
];

export type CalendarProviderKey =
  | 'google_calendar'
  | 'outlook_365'
  | 'icloud_calendar'
  | 'zoom'
  | 'google_meet'
  | 'microsoft_teams';

export const CALENDAR_PROVIDERS: CalendarProviderKey[] = [
  'google_calendar',
  'outlook_365',
  'icloud_calendar',
  'zoom',
  'google_meet',
  'microsoft_teams',
];

export type CalendarSyncMode = 'two_way' | 'one_way' | 'smart_sync';

export interface CrmCalendarGroup {
  id: string;
  locationId: string;
  name: string;
  description: string;
  slug: string;
  createdAt: string;
}

export interface CrmCalendar {
  id: string;
  locationId: string;
  groupId: string | null;
  type: CalendarType;
  name: string;
  slug: string;
  description: string;
  color: string;
  isActive: boolean;
  meetingDetails: {
    durationMinutes: number;
    meetingLocationUrl: string;
    assignedUsers: string[];
    distributionMode?: 'availability' | 'equal';
    maxSeatsPerClass?: number;
  };
  availability: {
    timezone: string;
    weeklyDays: number[];
    startHour: string;
    endHour: string;
    slotIntervalMinutes: number;
    bufferBeforeMinutes: number;
    bufferAfterMinutes: number;
    minNoticeHours: number;
    futureRangeDays: number;
    maxPerDay: number;
  };
  formsPayment: {
    formId: string;
    collectPayment: boolean;
    priceCents: number;
    currency: string;
    consentRequired: boolean;
    guestEmailsEnabled: boolean;
  };
  notifications: {
    sendConfirmation: boolean;
    sendReminder: boolean;
    includeIcs: boolean;
    allowRescheduleCancel: boolean;
    pixelId: string;
  };
  customization: {
    style: 'neo' | 'classic';
    primaryColor: string;
    buttonLabel: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface CrmAppointment {
  id: string;
  locationId: string;
  calendarId: string;
  calendarName: string;
  title: string;
  kind: 'appointment' | 'blocked_time';
  contactId: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  assignedTo: string;
  status: AppointmentStatus;
  startTime: string;
  endTime: string;
  timezone: string;
  meetingUrl: string;
  notes: string;
  color: string;
  isExample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmServiceItem {
  id: string;
  locationId: string;
  name: string;
  category: string;
  durationMinutes: number;
  priceCents: number;
  currency: string;
  staffName: string;
  resourceRoom: string;
  prepaymentRequired: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface CrmRentalItem {
  id: string;
  locationId: string;
  name: string;
  unitLabel: string;
  quantityAvailable: number;
  pricePerDayCents: number;
  depositCents: number;
  currency: string;
  isActive: boolean;
  createdAt: string;
}

export interface CrmCalendarConnection {
  id: string;
  locationId: string;
  provider: CalendarProviderKey;
  connected: boolean;
  accountEmail: string;
  syncMode: CalendarSyncMode;
  lastSyncedAt: string | null;
}

// ============================================================================
// I18N BUNDLE (100% PARITY ACROSS pt-BR, es, en — ZERO EMOJIS)
// ============================================================================

export interface CrmS05I18nBundle {
  opportunities: {
    tabs: {
      list: string;
      forecast: string;
      pipelines: string;
      bulkActions: string;
    };
    addBtn: string;
    importBtn: string;
    exportBtn: string;
    kanbanBtn: string;
    listBtn: string;
    manageFields: string;
    searchPlaceholder: string;
    countTemplate: string;
    statusLabels: Record<OpportunityStatus | 'all', string>;
    dropZones: Record<OpportunityDropZone, string>;
    bulkActions: Record<OpportunityBulkOperation, string>;
    cardFields: Record<OpportunityCardFieldKey, string>;
    emptyColumn: string;
    emptyTable: string;
    modalTabs: {
      details: string;
      appointments: string;
      tasks: string;
      notes: string;
      payments: string;
      associations: string;
    };
    forecast: {
      title: string;
      openPipeline: string;
      weightedValue: string;
      wonRevenue: string;
      quotaLabel: string;
      quotaAttainment: string;
      byStage: string;
      byOwner: string;
      stageCol: string;
      ownerCol: string;
      dealsCol: string;
      totalCol: string;
      probCol: string;
      weightedCol: string;
      wonCol: string;
    };
    pipelines: {
      createBtn: string;
      nameCol: string;
      stagesCol: string;
      updatedCol: string;
      actionsCol: string;
      addStage: string;
      stageName: string;
      winProb: string;
      funnelVisible: string;
      pieVisible: string;
      clone: string;
      delete: string;
    };
    bulkTable: {
      actionLabel: string;
      operation: string;
      status: string;
      user: string;
      created: string;
      completed: string;
      statistics: string;
      empty: string;
    };
  };
  calendars: {
    tabs: {
      view: string;
      appointments: string;
      settings: string;
    };
    today: string;
    day: string;
    week: string;
    month: string;
    newBtn: string;
    bookAppointment: string;
    addBlockedTime: string;
    filters: string;
    filterGroups: {
      users: string;
      calendars: string;
      groups: string;
      services: string;
      rentals: string;
    };
    listTabs: {
      upcoming: string;
      cancelled: string;
      all: string;
    };
    statuses: Record<AppointmentStatus, string>;
    tableCols: {
      title: string;
      contact: string;
      status: string;
      requestedTime: string;
      calendar: string;
      owner: string;
      actions: string;
    };
    settingsTabs: Record<CalendarSettingsTabKey, string>;
    calendarTypes: Record<CalendarType, string>;
    createCalendar: string;
    configTabs: {
      meetingDetails: string;
      availability: string;
      formsPayment: string;
      notifications: string;
      customizations: string;
    };
    previewWidget: string;
    copyEmbed: string;
    embedCopied: string;
    servicesTitle: string;
    addService: string;
    rentalsTitle: string;
    addRental: string;
    connectionsTitle: string;
    connect: string;
    disconnect: string;
    syncModes: Record<CalendarSyncMode, string>;
    providers: Record<CalendarProviderKey, string>;
    publicWidget: {
      title: string;
      selectDate: string;
      selectSlot: string;
      nameLabel: string;
      emailLabel: string;
      phoneLabel: string;
      confirmBtn: string;
      successTitle: string;
      successMsg: string;
    };
  };
  common: {
    save: string;
    cancel: string;
    close: string;
    edit: string;
    delete: string;
    create: string;
    all: string;
    exportCsv: string;
    loading: string;
    search: string;
  };
}

export const CRM_S05_TRANSLATIONS: Record<Locale, CrmS05I18nBundle> = {
  'pt-BR': {
    opportunities: {
      tabs: {
        list: 'Oportunidades',
        forecast: 'Previsão',
        pipelines: 'Pipelines',
        bulkActions: 'Ações em Massa',
      },
      addBtn: '+ Nova Oportunidade',
      importBtn: 'Importar',
      exportBtn: 'Exportar',
      kanbanBtn: 'Kanban',
      listBtn: 'Lista',
      manageFields: 'Gerenciar campos',
      searchPlaceholder: 'Buscar oportunidade, empresa ou contato...',
      countTemplate: '{count} oportunidades',
      statusLabels: {
        all: 'Todas',
        open: 'Abertas',
        won: 'Ganhas',
        lost: 'Perdidas',
        abandoned: 'Abandonadas',
      },
      dropZones: {
        lost: 'Perdida',
        abandoned: 'Abandonada',
        won: 'Ganha',
        delete: 'Excluir',
      },
      bulkActions: {
        change_stage: 'Mover etapa',
        change_status: 'Alterar status',
        assign_owner: 'Alterar responsável',
        add_tag: 'Adicionar Tag',
        delete_opportunities: 'Excluir',
      },
      cardFields: {
        value: 'Valor',
        businessName: 'Empresa',
        source: 'Origem',
        tags: 'Tags',
        assignedTo: 'Responsável',
        createdAt: 'Criado em',
        quickActions: 'Ações rápidas',
      },
      emptyColumn: 'Arraste uma oportunidade para cá',
      emptyTable: 'Nenhuma oportunidade encontrada.',
      modalTabs: {
        details: 'Detalhes',
        appointments: 'Agendamentos',
        tasks: 'Tarefas',
        notes: 'Notas',
        payments: 'Pagamentos',
        associations: 'Vínculos',
      },
      forecast: {
        title: 'Previsão de Receita',
        openPipeline: 'Pipeline em aberto',
        weightedValue: 'Receita ponderada',
        wonRevenue: 'Receita ganha',
        quotaLabel: 'Meta mensal',
        quotaAttainment: 'Atingimento da meta',
        byStage: 'Detalhamento por etapa',
        byOwner: 'Desempenho por vendedor',
        stageCol: 'Etapa',
        ownerCol: 'Responsável',
        dealsCol: 'Negócios',
        totalCol: 'Total',
        probCol: 'Prob. %',
        weightedCol: 'Ponderado',
        wonCol: 'Ganho',
      },
      pipelines: {
        createBtn: '+ Criar Pipeline',
        nameCol: 'Nome do pipeline',
        stagesCol: 'Etapas',
        updatedCol: 'Atualizado em',
        actionsCol: 'Ações',
        addStage: '+ Adicionar etapa',
        stageName: 'Nome da etapa',
        winProb: 'Prob. ganho (%)',
        funnelVisible: 'Funil',
        pieVisible: 'Pizza',
        clone: 'Clonar',
        delete: 'Excluir',
      },
      bulkTable: {
        actionLabel: 'Rótulo',
        operation: 'Operação',
        status: 'Status',
        user: 'Usuário',
        created: 'Criado',
        completed: 'Concluído',
        statistics: 'Estatísticas',
        empty: 'Nenhuma operação em massa registrada.',
      },
    },
    calendars: {
      tabs: {
        view: 'Visualização de agenda',
        appointments: 'Lista de agendamentos',
        settings: 'Configurações de agenda',
      },
      today: 'Hoje',
      day: 'Dia',
      week: 'Semana',
      month: 'Mês',
      newBtn: '+ Novo',
      bookAppointment: 'Agendar compromisso',
      addBlockedTime: 'Bloquear horário',
      filters: 'Filtros',
      filterGroups: {
        users: 'Usuários',
        calendars: 'Calendários',
        groups: 'Grupos',
        services: 'Serviços',
        rentals: 'Locações',
      },
      listTabs: {
        upcoming: 'Próximos',
        cancelled: 'Cancelados',
        all: 'Todos',
      },
      statuses: {
        confirmed: 'Confirmado',
        showed: 'Compareceu',
        no_show: 'Não compareceu',
        cancelled: 'Cancelado',
        invalid: 'Inválido',
      },
      tableCols: {
        title: 'Título',
        contact: 'Contato',
        status: 'Status',
        requestedTime: 'Horário solicitado',
        calendar: 'Calendário',
        owner: 'Responsável',
        actions: 'Ações',
      },
      settingsTabs: {
        meetings: 'Reuniões',
        services: 'Serviços [Novo]',
        rentals: 'Locações [Novo]',
        connections: 'Conexões',
      },
      calendarTypes: {
        personal_booking: 'Agendamento Pessoal (1:1)',
        round_robin: 'Round Robin (Equipe)',
        class_booking: 'Turma / Aula (1:N)',
        collective_booking: 'Coletivo (Múltiplos)',
        event_calendar: 'Calendário de Evento',
      },
      createCalendar: '+ Criar Calendário',
      configTabs: {
        meetingDetails: 'Detalhes',
        availability: 'Disponibilidade',
        formsPayment: 'Formulário e Pagamento',
        notifications: 'Notificações',
        customizations: 'Personalização',
      },
      previewWidget: 'Abrir Widget',
      copyEmbed: 'Copiar iframe',
      embedCopied: 'Código embed copiado.',
      servicesTitle: 'Catálogo de Serviços',
      addService: '+ Novo Serviço',
      rentalsTitle: 'Locações e Recursos',
      addRental: '+ Nova Locação',
      connectionsTitle: 'Conexões e Sincronização',
      connect: 'Conectar',
      disconnect: 'Desconectar',
      syncModes: {
        two_way: 'Two-Way Sync',
        one_way: 'One-Way Sync',
        smart_sync: 'Smart Sync',
      },
      providers: {
        google_calendar: 'Google Calendar',
        outlook_365: 'Outlook / Office 365',
        icloud_calendar: 'iCloud Calendar',
        zoom: 'Zoom Meetings',
        google_meet: 'Google Meet',
        microsoft_teams: 'Microsoft Teams',
      },
      publicWidget: {
        title: 'Agendamento Público',
        selectDate: 'Selecione a data',
        selectSlot: 'Escolha um horário',
        nameLabel: 'Seu nome',
        emailLabel: 'Seu e-mail',
        phoneLabel: 'Telefone / WhatsApp',
        confirmBtn: 'Confirmar agendamento',
        successTitle: 'Agendamento confirmado',
        successMsg: 'Um convite foi enviado com o link da reunião.',
      },
    },
    common: {
      save: 'Salvar',
      cancel: 'Cancelar',
      close: 'Fechar',
      edit: 'Editar',
      delete: 'Excluir',
      create: 'Criar',
      all: 'Todos',
      exportCsv: 'Exportar CSV',
      loading: 'Carregando...',
      search: 'Buscar...',
    },
  },
  es: {
    opportunities: {
      tabs: {
        list: 'Oportunidades',
        forecast: 'Pronóstico',
        pipelines: 'Pipelines',
        bulkActions: 'Acciones Masivas',
      },
      addBtn: '+ Nueva Oportunidad',
      importBtn: 'Importar',
      exportBtn: 'Exportar',
      kanbanBtn: 'Kanban',
      listBtn: 'Lista',
      manageFields: 'Gestionar campos',
      searchPlaceholder: 'Buscar oportunidad, empresa o contacto...',
      countTemplate: '{count} oportunidades',
      statusLabels: {
        all: 'Todas',
        open: 'Abiertas',
        won: 'Ganadas',
        lost: 'Perdidas',
        abandoned: 'Abandonadas',
      },
      dropZones: {
        lost: 'Perdida',
        abandoned: 'Abandonada',
        won: 'Ganada',
        delete: 'Eliminar',
      },
      bulkActions: {
        change_stage: 'Mover etapa',
        change_status: 'Cambiar estado',
        assign_owner: 'Asignar dueño',
        add_tag: 'Agregar etiqueta',
        delete_opportunities: 'Eliminar',
      },
      cardFields: {
        value: 'Valor',
        businessName: 'Empresa',
        source: 'Fuente',
        tags: 'Etiquetas',
        assignedTo: 'Asignado a',
        createdAt: 'Creado',
        quickActions: 'Acciones rápidas',
      },
      emptyColumn: 'Arrastra una oportunidad aquí',
      emptyTable: 'No se encontraron oportunidades.',
      modalTabs: {
        details: 'Detalles',
        appointments: 'Citas',
        tasks: 'Tareas',
        notes: 'Notas',
        payments: 'Pagos',
        associations: 'Vínculos',
      },
      forecast: {
        title: 'Pronostico de Ingresos',
        openPipeline: 'Pipeline abierto',
        weightedValue: 'Valor ponderado',
        wonRevenue: 'Ingresos ganados',
        quotaLabel: 'Meta mensual',
        quotaAttainment: 'Cumplimiento de meta',
        byStage: 'Detalle por etapa',
        byOwner: 'Rendimiento por vendedor',
        stageCol: 'Etapa',
        ownerCol: 'Responsable',
        dealsCol: 'Negocios',
        totalCol: 'Total',
        probCol: 'Prob. %',
        weightedCol: 'Ponderado',
        wonCol: 'Ganado',
      },
      pipelines: {
        createBtn: '+ Crear Pipeline',
        nameCol: 'Nombre del pipeline',
        stagesCol: 'Etapas',
        updatedCol: 'Actualizado',
        actionsCol: 'Acciones',
        addStage: '+ Agregar etapa',
        stageName: 'Nombre de etapa',
        winProb: 'Prob. cierre (%)',
        funnelVisible: 'Embudo',
        pieVisible: 'Pastel',
        clone: 'Clonar',
        delete: 'Eliminar',
      },
      bulkTable: {
        actionLabel: 'Etiqueta',
        operation: 'Operación',
        status: 'Estado',
        user: 'Usuario',
        created: 'Creado',
        completed: 'Completado',
        statistics: 'Estadísticas',
        empty: 'No hay acciones masivas registradas.',
      },
    },
    calendars: {
      tabs: {
        view: 'Vista de calendario',
        appointments: 'Lista de citas',
        settings: 'Configuración de calendario',
      },
      today: 'Hoy',
      day: 'Día',
      week: 'Semana',
      month: 'Mes',
      newBtn: '+ Nuevo',
      bookAppointment: 'Agendar cita',
      addBlockedTime: 'Bloquear horario',
      filters: 'Filtros',
      filterGroups: {
        users: 'Usuarios',
        calendars: 'Calendarios',
        groups: 'Grupos',
        services: 'Servicios',
        rentals: 'Alquileres',
      },
      listTabs: {
        upcoming: 'Próximas',
        cancelled: 'Canceladas',
        all: 'Todas',
      },
      statuses: {
        confirmed: 'Confirmada',
        showed: 'Asistió',
        no_show: 'No asistió',
        cancelled: 'Cancelada',
        invalid: 'Inválida',
      },
      tableCols: {
        title: 'Título',
        contact: 'Contacto',
        status: 'Estado',
        requestedTime: 'Horario solicitado',
        calendar: 'Calendario',
        owner: 'Responsable',
        actions: 'Acciones',
      },
      settingsTabs: {
        meetings: 'Reuniones',
        services: 'Servicios [Nuevo]',
        rentals: 'Alquileres [Nuevo]',
        connections: 'Conexiones',
      },
      calendarTypes: {
        personal_booking: 'Reserva Personal (1:1)',
        round_robin: 'Round Robin (Equipo)',
        class_booking: 'Clase / Grupo (1:N)',
        collective_booking: 'Colectivo (Múltiples)',
        event_calendar: 'Calendario de Evento',
      },
      createCalendar: '+ Crear Calendario',
      configTabs: {
        meetingDetails: 'Detalles',
        availability: 'Disponibilidad',
        formsPayment: 'Formulario y Pago',
        notifications: 'Notificaciones',
        customizations: 'Personalización',
      },
      previewWidget: 'Abrir Widget',
      copyEmbed: 'Copiar iframe',
      embedCopied: 'Código embed copiado.',
      servicesTitle: 'Catálogo de Servicios',
      addService: '+ Nuevo Servicio',
      rentalsTitle: 'Alquileres y Recursos',
      addRental: '+ Nuevo Alquiler',
      connectionsTitle: 'Conexiones y Sincronización',
      connect: 'Conectar',
      disconnect: 'Desconectar',
      syncModes: {
        two_way: 'Two-Way Sync',
        one_way: 'One-Way Sync',
        smart_sync: 'Smart Sync',
      },
      providers: {
        google_calendar: 'Google Calendar',
        outlook_365: 'Outlook / Office 365',
        icloud_calendar: 'iCloud Calendar',
        zoom: 'Zoom Meetings',
        google_meet: 'Google Meet',
        microsoft_teams: 'Microsoft Teams',
      },
      publicWidget: {
        title: 'Reserva Pública',
        selectDate: 'Selecciona fecha',
        selectSlot: 'Elige un horario',
        nameLabel: 'Tu nombre',
        emailLabel: 'Tu correo',
        phoneLabel: 'Teléfono / WhatsApp',
        confirmBtn: 'Confirmar cita',
        successTitle: 'Cita confirmada',
        successMsg: 'Se envió una invitación con el enlace de la reunión.',
      },
    },
    common: {
      save: 'Guardar',
      cancel: 'Cancelar',
      close: 'Cerrar',
      edit: 'Editar',
      delete: 'Eliminar',
      create: 'Crear',
      all: 'Todos',
      exportCsv: 'Exportar CSV',
      loading: 'Cargando...',
      search: 'Buscar...',
    },
  },
  en: {
    opportunities: {
      tabs: {
        list: 'Opportunities',
        forecast: 'Forecast',
        pipelines: 'Pipelines',
        bulkActions: 'Bulk Actions',
      },
      addBtn: '+ Add opportunity',
      importBtn: 'Import',
      exportBtn: 'Export',
      kanbanBtn: 'Kanban Board',
      listBtn: 'List',
      manageFields: 'Manage fields',
      searchPlaceholder: 'Search opportunity, company or contact...',
      countTemplate: '{count} opportunities',
      statusLabels: {
        all: 'All',
        open: 'Open opportunities',
        won: 'Won',
        lost: 'Lost',
        abandoned: 'Abandoned',
      },
      dropZones: {
        lost: 'Lost',
        abandoned: 'Abandoned',
        won: 'Won',
        delete: 'Delete',
      },
      bulkActions: {
        change_stage: 'Move stage',
        change_status: 'Change status',
        assign_owner: 'Assign owner',
        add_tag: 'Add Tag',
        delete_opportunities: 'Delete',
      },
      cardFields: {
        value: 'Value',
        businessName: 'Business Name',
        source: 'Source',
        tags: 'Tags',
        assignedTo: 'Assigned To',
        createdAt: 'Created At',
        quickActions: 'Quick Actions',
      },
      emptyColumn: 'Drag an opportunity here',
      emptyTable: 'No opportunities found.',
      modalTabs: {
        details: 'Opportunity Details',
        appointments: 'Appointments',
        tasks: 'Tasks',
        notes: 'Notes',
        payments: 'Payments',
        associations: 'Associations',
      },
      forecast: {
        title: 'Revenue Forecast',
        openPipeline: 'Open Pipeline',
        weightedValue: 'Weighted Value',
        wonRevenue: 'Won Revenue',
        quotaLabel: 'Monthly Quota',
        quotaAttainment: 'Quota Attainment',
        byStage: 'Breakdown by Stage',
        byOwner: 'Breakdown by Owner',
        stageCol: 'Stage',
        ownerCol: 'Owner',
        dealsCol: 'Deals',
        totalCol: 'Total',
        probCol: 'Prob. %',
        weightedCol: 'Weighted',
        wonCol: 'Won',
      },
      pipelines: {
        createBtn: '+ Create pipeline',
        nameCol: 'Pipeline name',
        stagesCol: 'Total stages',
        updatedCol: 'Updated on',
        actionsCol: 'Actions',
        addStage: '+ Add stage',
        stageName: 'Stage name',
        winProb: 'Win prob. (%)',
        funnelVisible: 'Funnel',
        pieVisible: 'Pie',
        clone: 'Clone',
        delete: 'Delete',
      },
      bulkTable: {
        actionLabel: 'Action label',
        operation: 'Operation',
        status: 'Status',
        user: 'User',
        created: 'Created',
        completed: 'Completed',
        statistics: 'Statistics',
        empty: 'No bulk operations recorded yet.',
      },
    },
    calendars: {
      tabs: {
        view: 'Calendar view',
        appointments: 'Appointment list view',
        settings: 'Calendar settings',
      },
      today: 'Today',
      day: 'Day',
      week: 'Week',
      month: 'Month',
      newBtn: '+ New',
      bookAppointment: 'Book Appointment',
      addBlockedTime: 'Add Blocked Off Time',
      filters: 'Filters',
      filterGroups: {
        users: 'Users',
        calendars: 'Calendars',
        groups: 'Groups',
        services: 'Services',
        rentals: 'Rentals',
      },
      listTabs: {
        upcoming: 'Upcoming',
        cancelled: 'Cancelled',
        all: 'All',
      },
      statuses: {
        confirmed: 'Confirmed',
        showed: 'Showed',
        no_show: 'No-show',
        cancelled: 'Cancelled',
        invalid: 'Invalid',
      },
      tableCols: {
        title: 'Title',
        contact: 'Contact',
        status: 'Status',
        requestedTime: 'Requested Time',
        calendar: 'Calendar',
        owner: 'Appointment Owner',
        actions: 'Actions',
      },
      settingsTabs: {
        meetings: 'Meetings',
        services: 'Services [New]',
        rentals: 'Rentals [New]',
        connections: 'Connections',
      },
      calendarTypes: {
        personal_booking: 'Personal Booking (1:1)',
        round_robin: 'Round Robin (Team)',
        class_booking: 'Class Booking (1:N)',
        collective_booking: 'Collective Booking',
        event_calendar: 'Event Calendar',
      },
      createCalendar: '+ Create Calendar',
      configTabs: {
        meetingDetails: 'Meeting Details',
        availability: 'Availability',
        formsPayment: 'Forms & Payment',
        notifications: 'Notifications',
        customizations: 'Customizations',
      },
      previewWidget: 'Preview Widget',
      copyEmbed: 'Copy iframe',
      embedCopied: 'Embed code copied.',
      servicesTitle: 'Services Menu',
      addService: '+ Add Service',
      rentalsTitle: 'Rentals & Resources',
      addRental: '+ Add Rental',
      connectionsTitle: 'Connections & Two-Way Sync',
      connect: 'Connect',
      disconnect: 'Disconnect',
      syncModes: {
        two_way: 'Two-Way Sync',
        one_way: 'One-Way Sync',
        smart_sync: 'Smart Sync',
      },
      providers: {
        google_calendar: 'Google Calendar',
        outlook_365: 'Outlook / Office 365',
        icloud_calendar: 'iCloud Calendar',
        zoom: 'Zoom Meetings',
        google_meet: 'Google Meet',
        microsoft_teams: 'Microsoft Teams',
      },
      publicWidget: {
        title: 'Public Booking Widget',
        selectDate: 'Select a date',
        selectSlot: 'Choose a time slot',
        nameLabel: 'Full name',
        emailLabel: 'Email address',
        phoneLabel: 'Phone / WhatsApp',
        confirmBtn: 'Confirm booking',
        successTitle: 'Booking confirmed',
        successMsg: 'An invitation with your meeting link has been sent.',
      },
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      edit: 'Edit',
      delete: 'Delete',
      create: 'Create',
      all: 'All',
      exportCsv: 'Export CSV',
      loading: 'Loading...',
      search: 'Search...',
    },
  },
};

export function getCrmS05Translations(locale: string | undefined): CrmS05I18nBundle {
  if (locale === 'es' || locale === 'en' || locale === 'pt-BR') {
    return CRM_S05_TRANSLATIONS[locale];
  }
  const lower = String(locale || '').toLowerCase();
  if (lower.startsWith('es')) return CRM_S05_TRANSLATIONS.es;
  if (lower.startsWith('en')) return CRM_S05_TRANSLATIONS.en;
  return CRM_S05_TRANSLATIONS['pt-BR'];
}
