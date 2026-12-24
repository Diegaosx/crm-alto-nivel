import {
  CrmAgencyModuleKey,
  CrmAgencyRole,
  CrmLocationRole,
  CrmModuleKey,
  CrmWalletTransactionType,
  Locale,
} from './types';

export interface CrmBaseTranslations {
  locale: Locale;
  roles: {
    agency: Record<CrmAgencyRole, string>;
    location: Record<CrmLocationRole, string>;
  };
  modules: {
    subAccount: Record<CrmModuleKey, string>;
    agency: Record<CrmAgencyModuleKey, string>;
  };
  wallet: {
    title: string;
    balance: string;
    welcomeCredit: string;
    spendingLimit: string;
    autoRecharge: string;
    transactions: Record<CrmWalletTransactionType, string>;
    insufficientBalance: string;
    spendingLimitExceeded: string;
  };
  onboarding: {
    statusPending: string;
    statusInProgress: string;
    statusCompleted: string;
    quickWinContact: string;
    quickWinCalendar: string;
    quickWinPipeline: string;
  };
  snapshots: {
    title: string;
    created: string;
    deployed: string;
    invalidChecksum: string;
  };
  errors: {
    locationRequired: string;
    locationNotFound: string;
    agencyNotFound: string;
    accessDenied: string;
    crossTenantBlocked: string;
    invalidSignature: string;
    replayBlocked: string;
    bridgeUnavailable: string;
  };
}

const CRM_TRANSLATIONS: Record<Locale, CrmBaseTranslations> = {
  'pt-BR': {
    locale: 'pt-BR',
    roles: {
      agency: {
        agency_owner: 'Proprietário da Agência',
        agency_admin: 'Administrador da Agência',
        agency_user: 'Usuário da Agência',
      },
      location: {
        ACCOUNT_ADMIN: 'Administrador da Sub-conta',
        ACCOUNT_USER: 'Usuário da Sub-conta',
      },
    },
    modules: {
      subAccount: {
        launchpad: 'Launchpad',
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
      agency: {
        holiday_promos: 'Promoções',
        ai_suite: 'Suite de IA',
        ask_ai_agency: 'Ask AI Agência',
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
    },
    wallet: {
      title: 'Carteira de Créditos',
      balance: 'Saldo Disponível',
      welcomeCredit: 'Crédito de Boas-vindas',
      spendingLimit: 'Limite Mensal de IA',
      autoRecharge: 'Recarga Automática',
      transactions: {
        welcome_credit: 'Crédito de boas-vindas',
        quick_win_bonus: 'Bônus de conquista rápida',
        onboarding_call_bonus: 'Bônus de chamada de onboarding',
        trial_skip_bonus: 'Bônus de ativação antecipada',
        topup: 'Recarga de saldo',
        sms_usage: 'Consumo de SMS',
        voice_usage: 'Consumo de voz',
        email_usage: 'Consumo de e-mail',
        ai_usage: 'Consumo de IA',
        workflow_pro: 'Execução de workflow pro',
        refund: 'Estorno',
      },
      insufficientBalance: 'Saldo insuficiente na carteira da sub-conta.',
      spendingLimitExceeded: 'Limite mensal de consumo de IA atingido.',
    },
    onboarding: {
      statusPending: 'Pendente',
      statusInProgress: 'Em andamento',
      statusCompleted: 'Concluído',
      quickWinContact: 'Adicionar primeiro contato',
      quickWinCalendar: 'Configurar primeiro calendário',
      quickWinPipeline: 'Revisar pipeline de vendas',
    },
    snapshots: {
      title: 'Snapshots',
      created: 'Snapshot criado com sucesso.',
      deployed: 'Snapshot aplicado na sub-conta com sucesso.',
      invalidChecksum: 'Checksum SHA-256 do snapshot inválido.',
    },
    errors: {
      locationRequired: 'Identificador de sub-conta (x-location-id) obrigatório.',
      locationNotFound: 'Sub-conta não encontrada.',
      agencyNotFound: 'Agência não encontrada.',
      accessDenied: 'Permissão insuficiente para acessar este módulo.',
      crossTenantBlocked: 'Acesso negado por isolamento multi-tenant.',
      invalidSignature: 'Assinatura HMAC-SHA256 do webhook inválida.',
      replayBlocked: 'Entrega duplicada de webhook rejeitada.',
      bridgeUnavailable: 'Integração com o serviço Turbo-Static indisponível no momento.',
    },
  },
  es: {
    locale: 'es',
    roles: {
      agency: {
        agency_owner: 'Propietario de la Agencia',
        agency_admin: 'Administrador de la Agencia',
        agency_user: 'Usuario de la Agencia',
      },
      location: {
        ACCOUNT_ADMIN: 'Administrador de Subcuenta',
        ACCOUNT_USER: 'Usuario de Subcuenta',
      },
    },
    modules: {
      subAccount: {
        launchpad: 'Launchpad',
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
        memberships: 'Membresias',
        media_storage: 'Almacenamiento de Medios',
        reputation: 'Reputación',
        reporting: 'Reportes',
        app_marketplace: 'Marketplace de Apps',
        settings: 'Configuración',
      },
      agency: {
        holiday_promos: 'Promociones',
        ai_suite: 'Suite de IA',
        ask_ai_agency: 'Ask AI Agencia',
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
        mobile_app: 'App Movil',
        desktop_app: 'App de Escritorio',
        app_marketplace: 'Marketplace de Apps',
      },
    },
    wallet: {
      title: 'Billetera de Créditos',
      balance: 'Saldo Disponible',
      welcomeCredit: 'Crédito de Bienvenida',
      spendingLimit: 'Límite Mensual de IA',
      autoRecharge: 'Recarga Automática',
      transactions: {
        welcome_credit: 'Crédito de bienvenida',
        quick_win_bonus: 'Bono de logro rápido',
        onboarding_call_bonus: 'Bono de llamada de onboarding',
        trial_skip_bonus: 'Bono de activación anticipada',
        topup: 'Recarga de saldo',
        sms_usage: 'Uso de SMS',
        voice_usage: 'Uso de voz',
        email_usage: 'Uso de correo',
        ai_usage: 'Uso de IA',
        workflow_pro: 'Ejecución de flujo pro',
        refund: 'Reembolso',
      },
      insufficientBalance: 'Saldo insuficiente en la billetera de la subcuenta.',
      spendingLimitExceeded: 'Límite mensual de consumo de IA alcanzado.',
    },
    onboarding: {
      statusPending: 'Pendiente',
      statusInProgress: 'En progreso',
      statusCompleted: 'Completado',
      quickWinContact: 'Agregar primer contacto',
      quickWinCalendar: 'Configurar primer calendario',
      quickWinPipeline: 'Revisar pipeline de ventas',
    },
    snapshots: {
      title: 'Snapshots',
      created: 'Snapshot creado con éxito.',
      deployed: 'Snapshot aplicado en la subcuenta con éxito.',
      invalidChecksum: 'Checksum SHA-256 del snapshot inválido.',
    },
    errors: {
      locationRequired: 'Identificador de subcuenta (x-location-id) obligatorio.',
      locationNotFound: 'Subcuenta no encontrada.',
      agencyNotFound: 'Agencia no encontrada.',
      accessDenied: 'Permiso insuficiente para acceder a este módulo.',
      crossTenantBlocked: 'Acceso denegado por aislamiento multi-tenant.',
      invalidSignature: 'Firma HMAC-SHA256 del webhook inválida.',
      replayBlocked: 'Entrega duplicada de webhook rechazada.',
      bridgeUnavailable: 'Integración con el servicio Turbo-Static no disponible.',
    },
  },
  en: {
    locale: 'en',
    roles: {
      agency: {
        agency_owner: 'Agency Owner',
        agency_admin: 'Agency Admin',
        agency_user: 'Agency User',
      },
      location: {
        ACCOUNT_ADMIN: 'Account Admin',
        ACCOUNT_USER: 'Account User',
      },
    },
    modules: {
      subAccount: {
        launchpad: 'Launchpad',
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
      agency: {
        holiday_promos: 'Holiday Promos',
        ai_suite: 'AI Suite',
        ask_ai_agency: 'Ask AI Agency',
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
    },
    wallet: {
      title: 'Credits Wallet',
      balance: 'Available Balance',
      welcomeCredit: 'Welcome Credit',
      spendingLimit: 'Monthly AI Spending Limit',
      autoRecharge: 'Auto Recharge',
      transactions: {
        welcome_credit: 'Welcome credit',
        quick_win_bonus: 'Quick win bonus',
        onboarding_call_bonus: 'Onboarding call bonus',
        trial_skip_bonus: 'Early activation bonus',
        topup: 'Balance top-up',
        sms_usage: 'SMS usage',
        voice_usage: 'Voice usage',
        email_usage: 'Email usage',
        ai_usage: 'AI usage',
        workflow_pro: 'Workflow pro execution',
        refund: 'Refund',
      },
      insufficientBalance: 'Insufficient balance in the sub-account wallet.',
      spendingLimitExceeded: 'Monthly AI spending limit reached.',
    },
    onboarding: {
      statusPending: 'Pending',
      statusInProgress: 'In progress',
      statusCompleted: 'Completed',
      quickWinContact: 'Add first contact',
      quickWinCalendar: 'Configure first calendar',
      quickWinPipeline: 'Review sales pipeline',
    },
    snapshots: {
      title: 'Snapshots',
      created: 'Snapshot created successfully.',
      deployed: 'Snapshot deployed to sub-account successfully.',
      invalidChecksum: 'Invalid snapshot SHA-256 checksum.',
    },
    errors: {
      locationRequired: 'Sub-account identifier (x-location-id) is required.',
      locationNotFound: 'Sub-account not found.',
      agencyNotFound: 'Agency not found.',
      accessDenied: 'Insufficient permission to access this module.',
      crossTenantBlocked: 'Access denied due to multi-tenant isolation.',
      invalidSignature: 'Invalid webhook HMAC-SHA256 signature.',
      replayBlocked: 'Duplicate webhook delivery rejected.',
      bridgeUnavailable: 'Turbo-Static bridge service is currently unavailable.',
    },
  },
};

export function normalizeCrmLocale(raw?: string | null): Locale {
  if (!raw) return 'pt-BR';
  const clean = raw.trim().toLowerCase();
  if (clean.startsWith('es')) return 'es';
  if (clean.startsWith('en')) return 'en';
  return 'pt-BR';
}

export function getCrmTranslations(locale?: string | null): CrmBaseTranslations {
  return CRM_TRANSLATIONS[normalizeCrmLocale(locale)];
}

export { CRM_TRANSLATIONS };
