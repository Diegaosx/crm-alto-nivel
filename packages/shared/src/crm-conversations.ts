import { Locale } from './types';

// ============================================================================
// CONVERSATIONS OMNICHANNEL CONTRACTS (S06)
// ============================================================================

export type ConversationChannel =
  | 'sms'
  | 'email'
  | 'whatsapp'
  | 'live_chat'
  | 'ig_dm'
  | 'fb_messenger'
  | 'gmb'
  | 'voice_call'
  | 'payment'
  | 'review'
  | 'internal_comment';

export const CONVERSATION_CHANNELS: ConversationChannel[] = [
  'sms',
  'email',
  'whatsapp',
  'live_chat',
  'ig_dm',
  'fb_messenger',
  'gmb',
  'voice_call',
  'payment',
  'review',
  'internal_comment',
];

export type ComposerChannel =
  | 'sms'
  | 'whatsapp'
  | 'email'
  | 'live_chat'
  | 'ig_dm'
  | 'fb_messenger'
  | 'internal_comment';

export const COMPOSER_CHANNELS: ComposerChannel[] = [
  'sms',
  'whatsapp',
  'email',
  'live_chat',
  'ig_dm',
  'fb_messenger',
  'internal_comment',
];

export type InboxScope = 'team_inbox' | 'my_inbox' | 'unassigned' | 'all';
export const INBOX_SCOPES: InboxScope[] = ['team_inbox', 'my_inbox', 'unassigned', 'all'];

export type InboxQuickTab = 'unread' | 'all' | 'recent' | 'starred';
export const INBOX_QUICK_TABS: InboxQuickTab[] = ['unread', 'all', 'recent', 'starred'];

export type MessageDirection = 'inbound' | 'outbound' | 'internal';
export type MessageDeliveryStatus = 'queued' | 'sent' | 'delivered' | 'opened' | 'read' | 'failed';
export type SlaStatus = 'ok' | 'warning' | 'breached';

export type ConversationBulkOperation =
  | 'mark_read'
  | 'mark_unread'
  | 'star'
  | 'unstar'
  | 'assign'
  | 'delete';

export const CONVERSATION_BULK_OPERATIONS: ConversationBulkOperation[] = [
  'mark_read',
  'mark_unread',
  'star',
  'unstar',
  'assign',
  'delete',
];

export type ManualActionType = 'call' | 'sms';
export type ManualActionOutcome = 'pending' | 'answered' | 'no_answer' | 'voicemail' | 'busy' | 'completed';

export interface CrmConversationMessage {
  id: string;
  locationId: string;
  threadId: string;
  channel: ConversationChannel;
  direction: MessageDirection;
  status: MessageDeliveryStatus;
  subject?: string;
  body: string;
  authorName: string;
  authorEmail?: string;
  attachments?: Array<{ name: string; url: string; sizeBytes?: number }>;
  durationSeconds?: number;
  recordingUrl?: string;
  transcript?: string;
  paymentAmountCents?: number;
  reviewRating?: number;
  scheduledFor?: string | null;
  createdAt: string;
}

export interface CrmConversationThread {
  id: string;
  locationId: string;
  contactId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  assignedTo: string | null;
  followers: string[];
  channels: ConversationChannel[];
  lastChannel: ConversationChannel;
  lastDirection: MessageDirection;
  lastMessagePreview: string;
  lastMessageAt: string;
  unreadCount: number;
  starred: boolean;
  archived: boolean;
  slaStatus: SlaStatus;
  tags: string[];
  dndEnabled: boolean;
  activeWorkflows: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmManualAction {
  id: string;
  locationId: string;
  workflowName: string;
  contactId: string;
  contactName: string;
  contactPhone: string;
  assignedTo: string;
  type: ManualActionType;
  status: ManualActionOutcome;
  notes: string;
  dateAdded: string;
  completedAt: string | null;
}

export interface CrmSnippet {
  id: string;
  locationId: string;
  name: string;
  folder: string;
  type: 'text' | 'email';
  subject: string;
  body: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CrmTriggerLink {
  id: string;
  locationId: string;
  name: string;
  shortCode: string;
  targetUrl: string;
  clickCount: number;
  uniqueContacts: number;
  lastClickedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmConversationsSettings {
  locationId: string;
  slaTargetMinutes: number;
  slaAlertEnabled: boolean;
  defaultReplyChannel: ComposerChannel;
  soundNotifications: boolean;
  desktopNotifications: boolean;
  showSystemMessages: boolean;
  turboStaticChatEnabled: boolean;
  updatedAt: string;
}

export interface CrmConversationsAnalytics {
  totalMessages: number;
  inboundCount: number;
  outboundCount: number;
  avgFirstResponseMinutes: number;
  avgResolutionMinutes: number;
  slaCompliancePct: number;
  byChannel: Array<{
    channel: ConversationChannel;
    inbound: number;
    outbound: number;
  }>;
  byAgent: Array<{
    agent: string;
    threads: number;
    messagesSent: number;
    avgResponseMinutes: number;
    slaPct: number;
  }>;
}

// ============================================================================
// I18N BUNDLE (100% PARITY ACROSS pt-BR, es, en — ZERO EMOJIS)
// ============================================================================

export interface CrmS06I18nBundle {
  tabs: {
    conversations: string;
    manualActions: string;
    snippets: string;
    triggerLinks: string;
    analytics: string;
    settings: string;
  };
  inbox: {
    scopes: Record<InboxScope, string>;
    quickTabs: Record<InboxQuickTab, string>;
    searchPlaceholder: string;
    composeBtn: string;
    filtersBtn: string;
    selectAll: string;
    emptyTitle: string;
    emptySubtitle: string;
    noThreadSelected: string;
    bulk: Record<ConversationBulkOperation, string>;
    channels: Record<ConversationChannel, string>;
    composerPlaceholder: string;
    internalCommentPlaceholder: string;
    sendBtn: string;
    scheduleBtn: string;
    aiSuggestBtn: string;
    insertSnippet: string;
    insertTriggerLink: string;
    requestPayment: string;
    calendarLink: string;
    customValues: string;
    attachFile: string;
    ownerLabel: string;
    unassigned: string;
    callBtn: string;
    archiveBtn: string;
    rightTabs: {
      contact: string;
      appointments: string;
      opportunities: string;
      payments: string;
      tasks: string;
      notes: string;
      documents: string;
    };
    viewFullContact: string;
    slaBadges: Record<SlaStatus, string>;
  };
  manualActions: {
    description: string;
    letsStart: string;
    workflowCol: string;
    assigneeCol: string;
    typeCol: string;
    statusCol: string;
    dateAddedCol: string;
    allWorkflows: string;
    allAssignees: string;
    allTypes: string;
    dialerTitle: string;
    nextLead: string;
    endSession: string;
    outcomes: Record<ManualActionOutcome, string>;
    empty: string;
  };
  snippets: {
    createBtn: string;
    textType: string;
    emailType: string;
    folderLabel: string;
    nameLabel: string;
    subjectLabel: string;
    bodyLabel: string;
    allFolders: string;
    variablesHint: string;
    empty: string;
  };
  triggerLinks: {
    linksTab: string;
    analyzeTab: string;
    createBtn: string;
    nameCol: string;
    urlCol: string;
    shortUrlCol: string;
    clicksCol: string;
    uniqueCol: string;
    lastClickCol: string;
    copied: string;
    copy: string;
    empty: string;
  };
  analytics: {
    totalMessages: string;
    avgFirstResponse: string;
    avgResolution: string;
    slaCompliance: string;
    volumeByChannel: string;
    agentPerformance: string;
    inbound: string;
    outbound: string;
    agentCol: string;
    threadsCol: string;
    sentCol: string;
    responseCol: string;
    slaCol: string;
  };
  settings: {
    title: string;
    slaTargetMinutes: string;
    slaAlertEnabled: string;
    defaultReplyChannel: string;
    soundNotifications: string;
    desktopNotifications: string;
    showSystemMessages: string;
    turboStaticChatEnabled: string;
    savedMsg: string;
  };
  common: {
    save: string;
    cancel: string;
    close: string;
    edit: string;
    delete: string;
    create: string;
    all: string;
    loading: string;
  };
}

export const CRM_S06_TRANSLATIONS: Record<Locale, CrmS06I18nBundle> = {
  'pt-BR': {
    tabs: {
      conversations: 'Conversas',
      manualActions: 'Ações Manuais',
      snippets: 'Snippets',
      triggerLinks: 'Trigger Links',
      analytics: 'Analytics',
      settings: 'Configurações',
    },
    inbox: {
      scopes: {
        team_inbox: 'Caixa da equipe',
        my_inbox: 'Minha caixa',
        unassigned: 'Não atribuídas',
        all: 'Todas',
      },
      quickTabs: {
        unread: 'Não lidas',
        all: 'Todas',
        recent: 'Recentes',
        starred: 'Favoritas',
      },
      searchPlaceholder: 'Buscar contato, telefone ou mensagem...',
      composeBtn: 'Nova Mensagem',
      filtersBtn: 'Filtros',
      selectAll: 'Selecionar todas',
      emptyTitle: 'Tudo em dia!',
      emptySubtitle: 'Nenhuma conversa pendente neste filtro.',
      noThreadSelected: 'Selecione uma conversa para visualizar a timeline.',
      bulk: {
        mark_read: 'Marcar lida',
        mark_unread: 'Não lida',
        star: 'Favoritar',
        unstar: 'Desfavoritar',
        assign: 'Atribuir',
        delete: 'Excluir',
      },
      channels: {
        sms: 'SMS',
        email: 'Email',
        whatsapp: 'WhatsApp',
        live_chat: 'Live Chat',
        ig_dm: 'Instagram DM',
        fb_messenger: 'Messenger',
        gmb: 'Google Business',
        voice_call: 'Ligação',
        payment: 'Pagamento',
        review: 'Avaliação',
        internal_comment: 'Comentário Interno',
      },
      composerPlaceholder: 'Digite sua mensagem (Ctrl+Enter para enviar)...',
      internalCommentPlaceholder: 'Escreva uma nota interna para a equipe (use @usuario)...',
      sendBtn: 'Enviar',
      scheduleBtn: 'Agendar',
      aiSuggestBtn: 'Content AI',
      insertSnippet: 'Snippet',
      insertTriggerLink: 'Trigger Link',
      requestPayment: 'Cobrar',
      calendarLink: 'Agenda',
      customValues: 'Variáveis',
      attachFile: 'Anexar',
      ownerLabel: 'Responsável',
      unassigned: 'Não atribuído',
      callBtn: 'Ligar',
      archiveBtn: 'Arquivar',
      rightTabs: {
        contact: 'Contato',
        appointments: 'Agenda',
        opportunities: 'Negócios',
        payments: 'Pagamentos',
        tasks: 'Tarefas',
        notes: 'Notas',
        documents: 'Documentos',
      },
      viewFullContact: 'Abrir ficha 360',
      slaBadges: {
        ok: 'SLA OK',
        warning: 'SLA Atenção',
        breached: 'SLA Estourado',
      },
    },
    manualActions: {
      description:
        'Ações manuais são tarefas que exigem realizar ligações ou enviar SMS manualmente para os contatos.',
      letsStart: 'Iniciar Fila',
      workflowCol: 'Workflow',
      assigneeCol: 'Responsável',
      typeCol: 'Tipo',
      statusCol: 'Status',
      dateAddedCol: 'Adicionado em',
      allWorkflows: 'Todos os workflows',
      allAssignees: 'Todos os responsáveis',
      allTypes: 'Todos os tipos',
      dialerTitle: 'Fila Power Dialer / SMS',
      nextLead: 'Próximo contato',
      endSession: 'Encerrar fila',
      outcomes: {
        pending: 'Pendente',
        answered: 'Atendeu',
        no_answer: 'Não atendeu',
        voicemail: 'Caixa postal',
        busy: 'Ocupado',
        completed: 'Concluído',
      },
      empty: 'Nenhuma ação manual pendente.',
    },
    snippets: {
      createBtn: '+ Novo Snippet',
      textType: 'Text Snippet (SMS/WhatsApp)',
      emailType: 'Email Snippet',
      folderLabel: 'Pasta',
      nameLabel: 'Nome do Snippet',
      subjectLabel: 'Assunto (Email)',
      bodyLabel: 'Conteúdo',
      allFolders: 'Todas as pastas',
      variablesHint: 'Variáveis: {{contact.first_name}}, {{user.name}}, {{location.name}}',
      empty: 'Nenhum snippet cadastrado.',
    },
    triggerLinks: {
      linksTab: 'Links',
      analyzeTab: 'Analyze',
      createBtn: '+ Criar Link',
      nameCol: 'Nome',
      urlCol: 'URL de Destino',
      shortUrlCol: 'Link Rastreável',
      clicksCol: 'Cliques',
      uniqueCol: 'Contatos Únicos',
      lastClickCol: 'Último Clique',
      copied: 'Copiado',
      copy: 'Copiar',
      empty: 'Nenhum trigger link criado.',
    },
    analytics: {
      totalMessages: 'Total de Mensagens',
      avgFirstResponse: '1a Resposta Média',
      avgResolution: 'Resolução Média',
      slaCompliance: 'Aderência de SLA',
      volumeByChannel: 'Volume por Canal (Inbound vs Outbound)',
      agentPerformance: 'Desempenho por Atendente',
      inbound: 'Inbound',
      outbound: 'Outbound',
      agentCol: 'Atendente',
      threadsCol: 'Conversas',
      sentCol: 'Enviadas',
      responseCol: 'Resp. Média',
      slaCol: 'SLA %',
    },
    settings: {
      title: 'Configurações de Conversas e SLA',
      slaTargetMinutes: 'Meta de SLA sem resposta (minutos)',
      slaAlertEnabled: 'Ativar alertas de SLA',
      defaultReplyChannel: 'Canal padrão de resposta',
      soundNotifications: 'Notificações sonoras',
      desktopNotifications: 'Notificações desktop',
      showSystemMessages: 'Exibir mensagens de sistema na timeline',
      turboStaticChatEnabled: 'Sincronizar Live Chat do Turbo-Static via webhook HMAC',
      savedMsg: 'Configurações salvas com sucesso.',
    },
    common: {
      save: 'Salvar',
      cancel: 'Cancelar',
      close: 'Fechar',
      edit: 'Editar',
      delete: 'Excluir',
      create: 'Criar',
      all: 'Todos',
      loading: 'Carregando...',
    },
  },
  es: {
    tabs: {
      conversations: 'Conversaciones',
      manualActions: 'Acciones Manuales',
      snippets: 'Snippets',
      triggerLinks: 'Trigger Links',
      analytics: 'Analytics',
      settings: 'Configuración',
    },
    inbox: {
      scopes: {
        team_inbox: 'Bandeja del equipo',
        my_inbox: 'Mi bandeja',
        unassigned: 'Sin asignar',
        all: 'Todas',
      },
      quickTabs: {
        unread: 'No leidas',
        all: 'Todas',
        recent: 'Recientes',
        starred: 'Destacadas',
      },
      searchPlaceholder: 'Buscar contacto, teléfono o mensaje...',
      composeBtn: 'Nuevo Mensaje',
      filtersBtn: 'Filtros',
      selectAll: 'Seleccionar todas',
      emptyTitle: 'Todo al día!',
      emptySubtitle: 'No hay conversaciones pendientes en este filtro.',
      noThreadSelected: 'Selecciona una conversación para ver la línea de tiempo.',
      bulk: {
        mark_read: 'Marcar leida',
        mark_unread: 'No leida',
        star: 'Destacar',
        unstar: 'Quitar destaque',
        assign: 'Asignar',
        delete: 'Eliminar',
      },
      channels: {
        sms: 'SMS',
        email: 'Email',
        whatsapp: 'WhatsApp',
        live_chat: 'Live Chat',
        ig_dm: 'Instagram DM',
        fb_messenger: 'Messenger',
        gmb: 'Google Business',
        voice_call: 'Llamada',
        payment: 'Pago',
        review: 'Reseña',
        internal_comment: 'Comentario Interno',
      },
      composerPlaceholder: 'Escribe tu mensaje (Ctrl+Enter para enviar)...',
      internalCommentPlaceholder: 'Escribe una nota interna para el equipo (usa @usuario)...',
      sendBtn: 'Enviar',
      scheduleBtn: 'Programar',
      aiSuggestBtn: 'Content AI',
      insertSnippet: 'Snippet',
      insertTriggerLink: 'Trigger Link',
      requestPayment: 'Cobrar',
      calendarLink: 'Agenda',
      customValues: 'Variables',
      attachFile: 'Adjuntar',
      ownerLabel: 'Responsable',
      unassigned: 'Sin asignar',
      callBtn: 'Llamar',
      archiveBtn: 'Archivar',
      rightTabs: {
        contact: 'Contacto',
        appointments: 'Citas',
        opportunities: 'Negocios',
        payments: 'Pagos',
        tasks: 'Tareas',
        notes: 'Notas',
        documents: 'Documentos',
      },
      viewFullContact: 'Abrir ficha 360',
      slaBadges: {
        ok: 'SLA OK',
        warning: 'SLA Alerta',
        breached: 'SLA Vencido',
      },
    },
    manualActions: {
      description:
        'Las acciones manuales son tareas que requieren realizar llamadas o enviar SMS manualmente a los contactos.',
      letsStart: 'Iniciar Cola',
      workflowCol: 'Workflow',
      assigneeCol: 'Asignado a',
      typeCol: 'Tipo',
      statusCol: 'Estado',
      dateAddedCol: 'Agregado el',
      allWorkflows: 'Todos los workflows',
      allAssignees: 'Todos los responsables',
      allTypes: 'Todos los tipos',
      dialerTitle: 'Cola Power Dialer / SMS',
      nextLead: 'Siguiente contacto',
      endSession: 'Finalizar cola',
      outcomes: {
        pending: 'Pendiente',
        answered: 'Contesto',
        no_answer: 'No contesto',
        voicemail: 'Buzón de voz',
        busy: 'Ocupado',
        completed: 'Completado',
      },
      empty: 'No hay acciones manuales pendientes.',
    },
    snippets: {
      createBtn: '+ Nuevo Snippet',
      textType: 'Text Snippet (SMS/WhatsApp)',
      emailType: 'Email Snippet',
      folderLabel: 'Carpeta',
      nameLabel: 'Nombre del Snippet',
      subjectLabel: 'Asunto (Email)',
      bodyLabel: 'Contenido',
      allFolders: 'Todas las carpetas',
      variablesHint: 'Variables: {{contact.first_name}}, {{user.name}}, {{location.name}}',
      empty: 'No hay snippets registrados.',
    },
    triggerLinks: {
      linksTab: 'Links',
      analyzeTab: 'Analyze',
      createBtn: '+ Crear Link',
      nameCol: 'Nombre',
      urlCol: 'URL de Destino',
      shortUrlCol: 'Link Rastreable',
      clicksCol: 'Clics',
      uniqueCol: 'Contactos Únicos',
      lastClickCol: 'Último Clic',
      copied: 'Copiado',
      copy: 'Copiar',
      empty: 'No hay trigger links creados.',
    },
    analytics: {
      totalMessages: 'Total de Mensajes',
      avgFirstResponse: '1a Respuesta Media',
      avgResolution: 'Resolución Media',
      slaCompliance: 'Cumplimiento SLA',
      volumeByChannel: 'Volumen por Canal (Inbound vs Outbound)',
      agentPerformance: 'Rendimiento por Agente',
      inbound: 'Inbound',
      outbound: 'Outbound',
      agentCol: 'Agente',
      threadsCol: 'Conversaciones',
      sentCol: 'Enviadas',
      responseCol: 'Resp. Media',
      slaCol: 'SLA %',
    },
    settings: {
      title: 'Configuración de Conversaciones y SLA',
      slaTargetMinutes: 'Meta de SLA sin respuesta (minutos)',
      slaAlertEnabled: 'Activar alertas de SLA',
      defaultReplyChannel: 'Canal predeterminado de respuesta',
      soundNotifications: 'Notificaciones de sonido',
      desktopNotifications: 'Notificaciones de escritorio',
      showSystemMessages: 'Mostrar mensajes del sistema en la línea de tiempo',
      turboStaticChatEnabled: 'Sincronizar Live Chat de Turbo-Static via webhook HMAC',
      savedMsg: 'Configuración guardada correctamente.',
    },
    common: {
      save: 'Guardar',
      cancel: 'Cancelar',
      close: 'Cerrar',
      edit: 'Editar',
      delete: 'Eliminar',
      create: 'Crear',
      all: 'Todos',
      loading: 'Cargando...',
    },
  },
  en: {
    tabs: {
      conversations: 'Conversations',
      manualActions: 'Manual Actions',
      snippets: 'Snippets',
      triggerLinks: 'Trigger Links',
      analytics: 'Analytics',
      settings: 'Settings',
    },
    inbox: {
      scopes: {
        team_inbox: 'Team inbox',
        my_inbox: 'My inbox',
        unassigned: 'Unassigned',
        all: 'All',
      },
      quickTabs: {
        unread: 'Unread',
        all: 'All',
        recent: 'Recent',
        starred: 'Starred',
      },
      searchPlaceholder: 'Search contact, phone or message...',
      composeBtn: 'Compose',
      filtersBtn: 'Filters',
      selectAll: 'Select all',
      emptyTitle: 'All Caught Up!',
      emptySubtitle: 'No pending conversations match this filter.',
      noThreadSelected: 'Select a conversation to view the timeline.',
      bulk: {
        mark_read: 'Mark read',
        mark_unread: 'Unread',
        star: 'Star',
        unstar: 'Unstar',
        assign: 'Assign',
        delete: 'Delete',
      },
      channels: {
        sms: 'SMS',
        email: 'Email',
        whatsapp: 'WhatsApp',
        live_chat: 'Live Chat',
        ig_dm: 'Instagram DM',
        fb_messenger: 'Messenger',
        gmb: 'Google Business',
        voice_call: 'Voice Call',
        payment: 'Payment',
        review: 'Review',
        internal_comment: 'Internal Comment',
      },
      composerPlaceholder: 'Type your message (Ctrl+Enter to send)...',
      internalCommentPlaceholder: 'Write an internal note for your team (use @user)...',
      sendBtn: 'Send',
      scheduleBtn: 'Schedule',
      aiSuggestBtn: 'Content AI',
      insertSnippet: 'Snippet',
      insertTriggerLink: 'Trigger Link',
      requestPayment: 'Request Pay',
      calendarLink: 'Calendar',
      customValues: 'Custom Values',
      attachFile: 'Attach',
      ownerLabel: 'Owner',
      unassigned: 'Unassigned',
      callBtn: 'Call',
      archiveBtn: 'Archive',
      rightTabs: {
        contact: 'Contact',
        appointments: 'Appointments',
        opportunities: 'Opportunities',
        payments: 'Payments',
        tasks: 'Tasks',
        notes: 'Notes',
        documents: 'Documents',
      },
      viewFullContact: 'Open 360 profile',
      slaBadges: {
        ok: 'SLA OK',
        warning: 'SLA Warning',
        breached: 'SLA Breached',
      },
    },
    manualActions: {
      description:
        'Manual Actions are tasks that require you to manually place calls or send SMS messages to contacts.',
      letsStart: "Let's Start",
      workflowCol: 'Workflow',
      assigneeCol: 'Assigned To',
      typeCol: 'Type',
      statusCol: 'Status',
      dateAddedCol: 'Date Added',
      allWorkflows: 'All workflows',
      allAssignees: 'All assignees',
      allTypes: 'All types',
      dialerTitle: 'Power Dialer / SMS Queue',
      nextLead: 'Next lead',
      endSession: 'End session',
      outcomes: {
        pending: 'Pending',
        answered: 'Answered',
        no_answer: 'No Answer',
        voicemail: 'Voicemail',
        busy: 'Busy',
        completed: 'Completed',
      },
      empty: 'No pending manual actions.',
    },
    snippets: {
      createBtn: '+ New Snippet',
      textType: 'Text Snippet (SMS/WhatsApp)',
      emailType: 'Email Snippet',
      folderLabel: 'Folder',
      nameLabel: 'Snippet Name',
      subjectLabel: 'Subject (Email)',
      bodyLabel: 'Body',
      allFolders: 'All folders',
      variablesHint: 'Variables: {{contact.first_name}}, {{user.name}}, {{location.name}}',
      empty: 'No snippets created yet.',
    },
    triggerLinks: {
      linksTab: 'Links',
      analyzeTab: 'Analyze',
      createBtn: '+ Add Link',
      nameCol: 'Name',
      urlCol: 'Link URL',
      shortUrlCol: 'Tracking Link',
      clicksCol: 'Clicks',
      uniqueCol: 'Unique Contacts',
      lastClickCol: 'Last Clicked',
      copied: 'Copied',
      copy: 'Copy',
      empty: 'No trigger links created yet.',
    },
    analytics: {
      totalMessages: 'Total Messages',
      avgFirstResponse: 'Avg First Response',
      avgResolution: 'Avg Resolution',
      slaCompliance: 'SLA Compliance',
      volumeByChannel: 'Volume by Channel (Inbound vs Outbound)',
      agentPerformance: 'Agent Performance',
      inbound: 'Inbound',
      outbound: 'Outbound',
      agentCol: 'Agent',
      threadsCol: 'Threads',
      sentCol: 'Sent',
      responseCol: 'Avg Resp.',
      slaCol: 'SLA %',
    },
    settings: {
      title: 'Conversations & SLA Settings',
      slaTargetMinutes: 'Unreplied SLA Target (minutes)',
      slaAlertEnabled: 'Enable SLA alerts',
      defaultReplyChannel: 'Default reply channel',
      soundNotifications: 'Sound notifications',
      desktopNotifications: 'Desktop notifications',
      showSystemMessages: 'Show system messages in timeline',
      turboStaticChatEnabled: 'Sync Turbo-Static Live Chat via HMAC webhook',
      savedMsg: 'Settings saved successfully.',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      edit: 'Edit',
      delete: 'Delete',
      create: 'Create',
      all: 'All',
      loading: 'Loading...',
    },
  },
};

export function getCrmS06Translations(locale: string | undefined): CrmS06I18nBundle {
  if (locale === 'es' || locale === 'en' || locale === 'pt-BR') {
    return CRM_S06_TRANSLATIONS[locale];
  }
  const lower = String(locale || '').toLowerCase();
  if (lower.startsWith('es')) return CRM_S06_TRANSLATIONS.es;
  if (lower.startsWith('en')) return CRM_S06_TRANSLATIONS.en;
  return CRM_S06_TRANSLATIONS['pt-BR'];
}
