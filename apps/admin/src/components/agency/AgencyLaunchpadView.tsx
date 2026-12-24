import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrmAgencyLaunchpadState,
  CrmAgencyModuleKey,
  AgencySettingsKey,
  Locale,
} from '@kore-base/shared';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  DollarSign,
  Filter,
  Globe,
  Image as ImageIcon,
  Layers,
  Mail,
  Network,
  Palette,
  Phone,
  Play,
  Rocket,
  Settings,
  Sparkles,
  Sun,
  Users,
  Video,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

type SetupTabKey = 'foundational' | 'lead_generation' | 'brand_billing';

interface LaunchpadTaskDef {
  key: string;
  icon: React.FC<{ className?: string }>;
  title: Record<Locale, string>;
  description: Record<Locale, string>;
  tutorialTitle: Record<Locale, string>;
  tutorialSummary: Record<Locale, string>;
  ctaLabel: Record<Locale, string>;
  targetModule?: CrmAgencyModuleKey;
  targetSetting?: AgencySettingsKey;
  gradientClass: string;
}

const SETUP_TASKS: Record<SetupTabKey, LaunchpadTaskDef[]> = {
  foundational: [
    {
      key: 'import_hubspot_data',
      icon: Settings,
      title: {
        en: 'Import your HubSpot data',
        'pt-BR': 'Importar seus dados do HubSpot',
        es: 'Importar tus datos de HubSpot',
      },
      description: {
        en: "Skip the manual setup. Bring your existing contacts, pipelines, and notes over from HubSpot, we'll open your workspace to get started.",
        'pt-BR':
          'Pule a configuração manual. Traga seus contatos, pipelines e notas do HubSpot — abriremos seu workspace para começar.',
        es: 'Omite la configuración manual. Trae tus contactos, pipelines y notas desde HubSpot; abriremos tu espacio para comenzar.',
      },
      tutorialTitle: {
        en: 'Import your HubSpot data',
        'pt-BR': 'Importar dados do HubSpot',
        es: 'Importar datos de HubSpot',
      },
      tutorialSummary: {
        en: 'Connect HubSpot OAuth or upload a CSV export to migrate contacts, tags, pipelines and notes safely into any sub-account.',
        'pt-BR':
          'Conecte via OAuth ou envie um CSV para migrar contatos, tags, pipelines e notas com segurança para qualquer sub-conta.',
        es: 'Conecta por OAuth o sube un CSV para migrar contactos, etiquetas, pipelines y notas con seguridad.',
      },
      ctaLabel: {
        en: 'Import your HubSpot data',
        'pt-BR': 'Importar do HubSpot',
        es: 'Importar de HubSpot',
      },
      targetModule: 'sub_accounts',
      gradientClass: 'from-indigo-950 via-slate-900 to-rose-900',
    },
    {
      key: 'add_brand_logo',
      icon: ImageIcon,
      title: {
        en: 'Add a brand logo',
        'pt-BR': 'Adicionar logo da marca',
        es: 'Añadir logotipo de marca',
      },
      description: {
        en: "Upload your agency's logo to personalise your platform & reinforce your brand identity. Make your agency stand out with a fully branded dashboard!",
        'pt-BR':
          'Envie o logotipo da sua agência para personalizar a plataforma e reforçar sua identidade visual em todo o painel.',
        es: 'Sube el logotipo de tu agencia para personalizar la plataforma y reforzar tu identidad de marca.',
      },
      tutorialTitle: {
        en: 'Branding your agency logo',
        'pt-BR': 'Personalizar logo da agência',
        es: 'Personalizar logo de agencia',
      },
      tutorialSummary: {
        en: 'Upload a clean horizontal logo and favicon inside Agency Settings → Company so every sub-account inherits your brand.',
        'pt-BR':
          'Envie um logotipo horizontal e favicon em Configurações da Agência → Empresa para aplicar sua marca em todas as sub-contas.',
        es: 'Sube tu logotipo y favicon en Configuración de Agencia → Empresa para aplicarlo a cada subcuenta.',
      },
      ctaLabel: {
        en: 'Upload brand logo',
        'pt-BR': 'Enviar logo',
        es: 'Subir logo',
      },
      targetSetting: 'company',
      gradientClass: 'from-blue-950 via-indigo-900 to-slate-900',
    },
    {
      key: 'setup_api_domain',
      icon: Network,
      title: {
        en: 'Set up API domain',
        'pt-BR': 'Configurar domínio de API',
        es: 'Configurar dominio de API',
      },
      description: {
        en: 'Setting up your API domain strengthens your brand, improves email deliverability, and ensures seamless integrations—all while giving clients a more professional experience.',
        'pt-BR':
          'Configurar seu domínio de API fortalece sua marca, melhora a entregabilidade e garante integrações profissionais.',
        es: 'Configurar tu dominio de API fortalece tu marca, mejora la entregabilidad y ofrece una experiencia profesional.',
      },
      tutorialTitle: {
        en: 'Configuring custom API domain',
        'pt-BR': 'Configurando domínio de API',
        es: 'Configurando dominio de API',
      },
      tutorialSummary: {
        en: 'Point a CNAME record (e.g., api.yourdomain.com) to the platform host inside Agency Settings → Company.',
        'pt-BR':
          'Aponte um registro CNAME (ex.: api.seudominio.com) em Configurações da Agência → Empresa.',
        es: 'Apunta un registro CNAME (ej.: api.tudominio.com) en Configuración de Agencia → Empresa.',
      },
      ctaLabel: {
        en: 'Configure API domain',
        'pt-BR': 'Configurar domínio API',
        es: 'Configurar dominio API',
      },
      targetSetting: 'company',
      gradientClass: 'from-slate-900 via-blue-950 to-cyan-900',
    },
    {
      key: 'setup_whitelabel_domain',
      icon: Globe,
      title: {
        en: 'Set up white-label domain',
        'pt-BR': 'Configurar domínio white-label',
        es: 'Configurar dominio marca blanca',
      },
      description: {
        en: 'Customize your platform with your domain to replace default URLs. This strengthens your brand identity, builds trust, and ensures a professional experience.',
        'pt-BR':
          'Personalize a plataforma com seu próprio domínio para substituir URLs padrão e transmitir confiança aos clientes.',
        es: 'Personaliza la plataforma con tu dominio propio para reemplazar las URL predeterminadas.',
      },
      tutorialTitle: {
        en: 'White-label domain DNS guide',
        'pt-BR': 'Guia de domínio white-label',
        es: 'Guía de dominio marca blanca',
      },
      tutorialSummary: {
        en: 'Configure app.yourdomain.com with automatic TLS so clients log in strictly under your brand.',
        'pt-BR':
          'Configure app.seudominio.com com SSL automático para que seus clientes acessem exclusivamente pela sua marca.',
        es: 'Configura app.tudominio.com con SSL automático para que tus clientes accedan bajo tu marca.',
      },
      ctaLabel: {
        en: 'Set white-label domain',
        'pt-BR': 'Configurar domínio',
        es: 'Configurar dominio',
      },
      targetSetting: 'company',
      gradientClass: 'from-violet-950 via-slate-900 to-blue-900',
    },
    {
      key: 'setup_email_services',
      icon: Mail,
      title: {
        en: 'Setup email services',
        'pt-BR': 'Configurar serviços de e-mail',
        es: 'Configurar servicios de correo',
      },
      description: {
        en: 'Set up email services at the agency level to enable seamless communication for all sub-accounts. Ensure high deliverability, automate campaigns, and provide clients with a reliable email solution.',
        'pt-BR':
          'Configure os serviços de e-mail no nível da agência para habilitar envios confiáveis e automações em todas as sub-contas.',
        es: 'Configura el correo a nivel de agencia para garantizar alta entregabilidad en todas tus subcuentas.',
      },
      tutorialTitle: {
        en: 'Agency email & SMTP setup',
        'pt-BR': 'Configuração de e-mail e SMTP',
        es: 'Configuración de correo y SMTP',
      },
      tutorialSummary: {
        en: 'Connect Mailgun, SES or custom SMTP with SPF, DKIM and DMARC records verified.',
        'pt-BR': 'Conecte Mailgun, SES ou SMTP próprio com validação de SPF, DKIM e DMARC.',
        es: 'Conecta Mailgun, SES o SMTP propio con registros SPF, DKIM y DMARC verificados.',
      },
      ctaLabel: {
        en: 'Open Email Services',
        'pt-BR': 'Abrir E-mail',
        es: 'Abrir Correo',
      },
      targetSetting: 'email_services',
      gradientClass: 'from-emerald-950 via-slate-900 to-teal-900',
    },
    {
      key: 'setup_phone_services',
      icon: Phone,
      title: {
        en: 'Setup phone services',
        'pt-BR': 'Configurar serviços de telefonia',
        es: 'Configurar servicios de telefonía',
      },
      description: {
        en: 'Configure phone services at the agency level to provide calling and texting capabilities for all sub-accounts. Manage usage, automate outreach, and streamline client communications effortlessly.',
        'pt-BR':
          'Configure telefonia no nível da agência para liberar chamadas e SMS em todas as sub-contas com controle de uso.',
        es: 'Configura la telefonía de agencia para llamadas y SMS en todas las subcuentas.',
      },
      tutorialTitle: {
        en: 'Phone & SMS rebilling',
        'pt-BR': 'Telefonia e revenda de SMS',
        es: 'Telefonía y reventa de SMS',
      },
      tutorialSummary: {
        en: 'Enable Twilio / LC Phone credentials, caller IDs, call recording and automatic rebilling markup.',
        'pt-BR': 'Ative credenciais de telefonia, gravação de chamadas e markup de revenda automática.',
        es: 'Activa credenciales de telefonía, grabación de llamadas y margen de reventa.',
      },
      ctaLabel: {
        en: 'Manage Phone Integration',
        'pt-BR': 'Gerenciar Telefonia',
        es: 'Gestionar Telefonía',
      },
      targetSetting: 'phone_integration',
      gradientClass: 'from-slate-900 via-emerald-950 to-indigo-950',
    },
    {
      key: 'create_load_snapshot',
      icon: Layers,
      title: {
        en: 'Create & load a snapshot',
        'pt-BR': 'Criar e carregar um snapshot',
        es: 'Crear y cargar un snapshot',
      },
      description: {
        en: 'Use Snapshots to quickly set up new sub-accounts with pre-built funnels, automations, settings, and more. Streamline onboarding, maintain consistency, and scale your agency effortlessly by duplicating your best setups in just a few clicks.',
        'pt-BR':
          'Use Snapshots para provisionar novas sub-contas com funis, automações e configurações prontas em poucos cliques.',
        es: 'Usa Snapshots para duplicar embudos, automatizaciones y ajustes en nuevas subcuentas en pocos clics.',
      },
      tutorialTitle: {
        en: 'Scaling with Account Snapshots',
        'pt-BR': 'Escalando com Snapshots',
        es: 'Escalando con Snapshots',
      },
      tutorialSummary: {
        en: 'Package calendars, pipelines, workflows, custom fields and Turbo-Static funnels into reusable snapshots.',
        'pt-BR': 'Empacote agendas, pipelines, workflows, campos e funis Turbo-Static em snapshots reutilizáveis.',
        es: 'Empaqueta calendarios, pipelines, flujos, campos y embudos en snapshots reutilizables.',
      },
      ctaLabel: {
        en: 'Open Account Snapshots',
        'pt-BR': 'Abrir Snapshots',
        es: 'Abrir Snapshots',
      },
      targetModule: 'account_snapshots',
      gradientClass: 'from-purple-950 via-slate-900 to-indigo-900',
    },
    {
      key: 'create_subaccount',
      icon: Building2,
      title: {
        en: 'Create a subaccount',
        'pt-BR': 'Criar uma sub-conta',
        es: 'Crear una subcuenta',
      },
      description: {
        en: 'Set up a new sub-account to provide clients with a fully equipped CRM, automations, and marketing tools. Customize each account to match their needs and streamline their onboarding for a smooth start.',
        'pt-BR':
          'Crie uma nova sub-conta para entregar ao cliente um CRM completo com automações e ferramentas de marketing.',
        es: 'Crea una nueva subcuenta con CRM completo, automatizaciones y marketing para cada cliente.',
      },
      tutorialTitle: {
        en: 'Creating your first sub-account',
        'pt-BR': 'Criando sua primeira sub-conta',
        es: 'Creando tu primera subcuenta',
      },
      tutorialSummary: {
        en: 'Launch a client workspace pre-loaded with a niche snapshot and automated Ask AI onboarding.',
        'pt-BR': 'Lance um workspace de cliente pré-carregado com snapshot do nicho e onboarding guiado por IA.',
        es: 'Lanza un espacio de cliente con snapshot de nicho y onboarding guiado por IA.',
      },
      ctaLabel: {
        en: 'Manage Sub-Accounts',
        'pt-BR': 'Gerenciar Sub-contas',
        es: 'Gestionar Subcuentas',
      },
      targetModule: 'sub_accounts',
      gradientClass: 'from-sky-950 via-slate-900 to-blue-900',
    },
  ],
  lead_generation: [
    {
      key: 'launch_prospecting_funnel',
      icon: Filter,
      title: {
        en: 'Run your first prospecting audit',
        'pt-BR': 'Executar primeira auditoria de prospecção',
        es: 'Ejecutar primera auditoría de prospección',
      },
      description: {
        en: 'Find local B2B prospects, generate automated marketing audit reports, and convert warm leads directly into sub-accounts.',
        'pt-BR':
          'Encontre prospects locais B2B, gere relatórios de auditoria automática e converta leads em sub-contas.',
        es: 'Encuentra prospectos locales B2B, genera reportes de auditoría y conviértelos en subcuentas.',
      },
      tutorialTitle: {
        en: 'Local prospecting engine',
        'pt-BR': 'Motor de prospecção local',
        es: 'Motor de prospección local',
      },
      tutorialSummary: {
        en: 'Generate branded audit PDFs covering SEO, reviews, website speed and chat widget readiness.',
        'pt-BR': 'Gere diagnósticos com sua marca cobrindo SEO, avaliações, velocidade e chat widget.',
        es: 'Genera diagnósticos con tu marca cubriendo SEO, reseñas y velocidad.',
      },
      ctaLabel: {
        en: 'Open Prospecting',
        'pt-BR': 'Abrir Prospecção',
        es: 'Abrir Prospección',
      },
      targetModule: 'prospecting',
      gradientClass: 'from-blue-950 via-slate-900 to-emerald-900',
    },
    {
      key: 'publish_agency_template',
      icon: Rocket,
      title: {
        en: 'Publish a funnel in Template Library',
        'pt-BR': 'Publicar um funil na Biblioteca de Templates',
        es: 'Publicar un embudo en la Biblioteca',
      },
      description: {
        en: 'Create high-converting landing pages and funnel blueprints connected natively to Turbo-Static so every sub-account launches faster.',
        'pt-BR':
          'Crie landing pages e funis integrados ao Turbo-Static para acelerar o lançamento de cada sub-conta.',
        es: 'Crea landing pages y embudos integrados con Turbo-Static para acelerar cada subcuenta.',
      },
      tutorialTitle: {
        en: 'Turbo-Static template sync',
        'pt-BR': 'Sincronização Turbo-Static',
        es: 'Sincronización Turbo-Static',
      },
      tutorialSummary: {
        en: 'Design master templates in Turbo-Static and deploy them to any client sub-account in one click.',
        'pt-BR': 'Crie templates mestres no Turbo-Static e publique em qualquer sub-conta com um clique.',
        es: 'Diseña plantillas maestras en Turbo-Static y despliégalas en un clic.',
      },
      ctaLabel: {
        en: 'Open Template Library',
        'pt-BR': 'Abrir Biblioteca',
        es: 'Abrir Biblioteca',
      },
      targetModule: 'template_library',
      gradientClass: 'from-indigo-950 via-violet-950 to-slate-900',
    },
    {
      key: 'activate_ai_suite_limits',
      icon: Sparkles,
      title: {
        en: 'Configure AI Suite & HubAgy / OpenRouter',
        'pt-BR': 'Configurar AI Suite e HubAgy / OpenRouter',
        es: 'Configurar AI Suite y HubAgy / OpenRouter',
      },
      description: {
        en: 'Define fair-use AI spending limits across sub-accounts and connect HubAgy (default gemini-helium-low) or OpenRouter.',
        'pt-BR':
          'Defina limites de uso de IA nas sub-contas e conecte o HubAgy (padrão gemini-helium-low) ou OpenRouter.',
        es: 'Define límites de uso de IA en subcuentas y conecta HubAgy (gemini-helium-low) u OpenRouter.',
      },
      tutorialTitle: {
        en: 'AI Suite plans & limits',
        'pt-BR': 'Planos e limites AI Suite',
        es: 'Planes y límites AI Suite',
      },
      tutorialSummary: {
        en: 'Control monthly spending caps, markup rebilling and active LLM models globally.',
        'pt-BR': 'Controle tetos mensais de gasto, markup de revenda e modelos LLM ativos globalmente.',
        es: 'Controla límites mensuales, margen de reventa y modelos LLM activos.',
      },
      ctaLabel: {
        en: 'Open AI Suite',
        'pt-BR': 'Abrir AI Suite',
        es: 'Abrir AI Suite',
      },
      targetModule: 'ai_suite',
      gradientClass: 'from-violet-950 via-purple-900 to-slate-900',
    },
  ],
  brand_billing: [
    {
      key: 'connect_stripe_saas',
      icon: CreditCard,
      title: {
        en: 'Connect Stripe Connect for SaaS billing',
        'pt-BR': 'Conectar Stripe Connect para cobrança SaaS',
        es: 'Conectar Stripe Connect para SaaS',
      },
      description: {
        en: 'Enable automated recurring subscriptions, wallet auto-topups and live MRR analytics across your Agency Dashboard.',
        'pt-BR':
          'Habilite assinaturas recorrentes automáticas, recargas de carteira e KPIs de MRR ao vivo no Painel da Agência.',
        es: 'Habilita suscripciones recurrentes, recargas automáticas y métricas MRR en vivo.',
      },
      tutorialTitle: {
        en: 'Connecting Stripe Connect',
        'pt-BR': 'Conectando Stripe Connect',
        es: 'Conectando Stripe Connect',
      },
      tutorialSummary: {
        en: 'Connect your Stripe account in Agency Settings → Stripe to unlock SaaS mode and rebilling.',
        'pt-BR': 'Conecte sua conta Stripe em Configurações da Agência → Stripe para liberar modo SaaS e revenda.',
        es: 'Conecta tu cuenta Stripe en Configuración de Agencia → Stripe para activar SaaS.',
      },
      ctaLabel: {
        en: 'Connect Stripe',
        'pt-BR': 'Conectar Stripe',
        es: 'Conectar Stripe',
      },
      targetSetting: 'stripe',
      gradientClass: 'from-indigo-950 via-blue-900 to-slate-900',
    },
    {
      key: 'configure_reselling_plans',
      icon: DollarSign,
      title: {
        en: 'Configure SaaS pricing & reselling markup',
        'pt-BR': 'Configurar planos SaaS e markup de revenda',
        es: 'Configurar precios SaaS y margen',
      },
      description: {
        en: 'Set your customer price and profit margin for AI Employee, WhatsApp, Ad Manager, Listings, SEO and Workflow Pro.',
        'pt-BR':
          'Defina seu preço final e margem de lucro para AI Employee, WhatsApp, Ad Manager, Listings, SEO e Workflow Pro.',
        es: 'Define tu precio y margen para AI Employee, WhatsApp, Ad Manager, SEO y más.',
      },
      tutorialTitle: {
        en: 'Maximizing SaaS rebilling margins',
        'pt-BR': 'Maximizando margens de revenda',
        es: 'Maximizando márgenes SaaS',
      },
      tutorialSummary: {
        en: 'Adjust multipliers between 1.0x and 10.0x and toggle which add-ons appear to sub-accounts.',
        'pt-BR': 'Ajuste multiplicadores de 1.0x a 10.0x e defina quais add-ons ficam visíveis nas sub-contas.',
        es: 'Ajusta multiplicadores y elige qué complementos ven tus subcuentas.',
      },
      ctaLabel: {
        en: 'Open Reselling',
        'pt-BR': 'Abrir Revenda',
        es: 'Abrir Reventa',
      },
      targetModule: 'reselling',
      gradientClass: 'from-emerald-950 via-slate-900 to-blue-950',
    },
    {
      key: 'customize_whitelabel_apps',
      icon: Palette,
      title: {
        en: 'Customize white-label mobile & desktop apps',
        'pt-BR': 'Personalizar apps white-label mobile e desktop',
        es: 'Personalizar apps marca blanca',
      },
      description: {
        en: 'Brand the client mobile app and desktop wrapper with your colors, custom URLs and enabled navigation modules.',
        'pt-BR':
          'Personalize os apps mobile e desktop com suas cores, URLs próprias e módulos habilitados para seus clientes.',
        es: 'Personaliza las apps móvil y escritorio con tus colores, URLs y módulos.',
      },
      tutorialTitle: {
        en: 'White-label app customizer',
        'pt-BR': 'Customizador de apps white-label',
        es: 'Personalizador de apps',
      },
      tutorialSummary: {
        en: 'Preview light/dark branding themes and export PWA/desktop build manifests.',
        'pt-BR': 'Visualize temas de marca e exporte manifests PWA e desktop.',
        es: 'Previsualiza temas de marca y exporta manifiestos PWA y escritorio.',
      },
      ctaLabel: {
        en: 'Customize Mobile App',
        'pt-BR': 'Customizar App',
        es: 'Personalizar App',
      },
      targetModule: 'mobile_app',
      gradientClass: 'from-slate-900 via-fuchsia-950 to-indigo-950',
    },
    {
      key: 'invite_agency_team',
      icon: Users,
      title: {
        en: 'Invite agency team & enforce 2FA security',
        'pt-BR': 'Convidar equipe da agência e ativar 2FA',
        es: 'Invitar equipo y activar 2FA',
      },
      description: {
        en: 'Add admins and account managers with granular Kore-Base RBAC permissions, audit logs and mandatory TOTP 2FA.',
        'pt-BR':
          'Adicione administradores e gestores com permissões RBAC Kore-Base, trilha de auditoria e 2FA obrigatório.',
        es: 'Añade administradores y gestores con RBAC Kore-Base, auditoría y 2FA obligatorio.',
      },
      tutorialTitle: {
        en: 'Team roles & Kore-Base security',
        'pt-BR': 'Papéis de equipe e segurança Kore-Base',
        es: 'Roles y seguridad Kore-Base',
      },
      tutorialSummary: {
        en: 'Manage session timeouts, IP allowlists and role scopes in Agency Settings → Team / Security.',
        'pt-BR': 'Gerencie expiração de sessão, IP allowlist e papéis em Configurações da Agência.',
        es: 'Gestiona sesiones, lista de IPs y roles en Configuración de Agencia.',
      },
      ctaLabel: {
        en: 'Open Agency Team',
        'pt-BR': 'Abrir Equipe',
        es: 'Abrir Equipo',
      },
      targetSetting: 'team',
      gradientClass: 'from-slate-900 via-blue-950 to-violet-950',
    },
  ],
};

function ProgressRing({ completed }: { completed: boolean }) {
  if (completed) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 shrink-0">
        <span className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-500 flex items-center justify-center">
          <Check className="w-3 h-3 text-emerald-600" strokeWidth={2.5} />
        </span>
        <span className="w-8 text-right tabular-nums text-slate-600">100%</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 shrink-0">
      <span className="w-5 h-5 rounded-full border-2 border-slate-200 inline-block" />
      <span className="w-8 text-right tabular-nums">0%</span>
    </span>
  );
}

interface AgencyLaunchpadViewProps {
  token: string;
  agencyId: string;
  locale: Locale;
  userFirstName: string;
  onNavigateModule: (mod: CrmAgencyModuleKey) => void;
  onNavigateSetting: (setting: AgencySettingsKey) => void;
}

export const AgencyLaunchpadView: React.FC<AgencyLaunchpadViewProps> = ({
  token,
  agencyId,
  locale,
  userFirstName,
  onNavigateModule,
  onNavigateSetting,
}) => {
  const [activeTab, setActiveTab] = useState<SetupTabKey>('foundational');
  const [expandedKey, setExpandedKey] = useState<string | null>('import_hubspot_data');
  const [state, setState] = useState<CrmAgencyLaunchpadState>({
    completedTaskKeys: ['setup_phone_services'],
    callBooked: false,
    updatedAt: '',
  });
  const [loading, setLoading] = useState(true);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [tutorialTask, setTutorialTask] = useState<LaunchpadTaskDef | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);

  const apiBase = `/api/v1/agencies/${encodeURIComponent(agencyId)}`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`${apiBase}/launchpad`, { headers });
      if (res.ok) {
        const data = (await res.json()) as { launchpad: CrmAgencyLaunchpadState };
        if (data.launchpad) setState(data.launchpad);
      }
    } finally {
      setLoading(false);
    }
  }, [apiBase, headers]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const tasks = SETUP_TASKS[activeTab];
  const completedSet = useMemo(() => new Set(state.completedTaskKeys), [state.completedTaskKeys]);
  const completedCount = tasks.filter((t) => completedSet.has(t.key)).length;
  const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const tabMeta: Array<{ key: SetupTabKey; icon: React.FC<{ className?: string }>; label: string }> = [
    {
      key: 'foundational',
      icon: Sun,
      label:
        locale === 'pt-BR'
          ? 'Configuração inicial'
          : locale === 'es'
            ? 'Configuración base'
            : 'Foundational setup',
    },
    {
      key: 'lead_generation',
      icon: Filter,
      label:
        locale === 'pt-BR'
          ? 'Geração de leads'
          : locale === 'es'
            ? 'Generación de leads'
            : 'Lead generation',
    },
    {
      key: 'brand_billing',
      icon: DollarSign,
      label:
        locale === 'pt-BR'
          ? 'Marca e cobrança'
          : locale === 'es'
            ? 'Marca y facturación'
            : 'Brand & billing',
    },
  ];

  const activeTabLabel = tabMeta.find((t) => t.key === activeTab)?.label || '';

  const handleToggleTask = async (taskKey: string) => {
    const nextCompleted = !completedSet.has(taskKey);
    setTogglingKey(taskKey);
    try {
      const res = await apiFetch(`${apiBase}/launchpad/tasks/${encodeURIComponent(taskKey)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ completed: nextCompleted }),
      });
      if (res.ok) {
        const data = (await res.json()) as { launchpad: CrmAgencyLaunchpadState };
        setState(data.launchpad);
      }
    } finally {
      setTogglingKey(null);
    }
  };

  const handleBookCall = async () => {
    const res = await apiFetch(`${apiBase}/launchpad/book-call`, {
      method: 'POST',
      headers,
    });
    if (res.ok) {
      const data = (await res.json()) as { launchpad: CrmAgencyLaunchpadState };
      setState(data.launchpad);
    }
    setBookingOpen(false);
  };

  const handleAction = (task: LaunchpadTaskDef) => {
    if (task.targetSetting) onNavigateSetting(task.targetSetting);
    else if (task.targetModule) onNavigateModule(task.targetModule);
  };

  const greetingName = userFirstName || (locale === 'pt-BR' ? 'Admin' : 'Diego');

  return (
    <div className="min-h-full bg-white flex flex-col lg:flex-row">
      {/* Left Setup Guide Sidebar (matches GHL v2 Agency Launchpad) */}
      <aside className="w-full lg:w-[290px] xl:w-[310px] shrink-0 border-b lg:border-b-0 border-slate-200 px-6 lg:px-8 py-8 flex flex-col gap-6 bg-white">
        <div className="space-y-4">
          <h2 className="text-[15px] font-semibold text-slate-900">
            {locale === 'pt-BR'
              ? 'Guia de Configuração'
              : locale === 'es'
                ? 'Guía de Configuración'
                : 'Setup Guide'}
          </h2>

          <nav className="flex flex-col gap-1" aria-label="Setup Guide sections">
            {tabMeta.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.key);
                    setExpandedKey(SETUP_TASKS[tab.key][0]?.key ?? null);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[13.5px] font-medium text-left transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#1d6bf3] shadow-sm ring-1 ring-slate-200/80 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#1d6bf3]' : 'text-slate-500'}`}
                  />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="h-px bg-slate-200/80" />

        {/* Maximize Your Trial Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5">
          <div className="w-12 h-12 mx-auto rounded-full bg-gradient-to-br from-amber-300 via-orange-300 to-rose-300 p-0.5 shadow-sm flex items-center justify-center">
            <div className="w-full h-full rounded-full bg-gradient-to-b from-slate-800 to-indigo-900 flex items-center justify-center text-white text-sm font-bold">
              {greetingName.slice(0, 1).toUpperCase()}
            </div>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-[17px] font-semibold text-slate-900 tracking-tight">
              {locale === 'pt-BR'
                ? 'Maximize seu Teste'
                : locale === 'es'
                  ? 'Maximiza tu Prueba'
                  : 'Maximize Your Trial'}
            </h3>
            <p className="text-[12.5px] leading-relaxed text-slate-500">
              {locale === 'pt-BR'
                ? 'Alcance ótimos resultados desde o início com uma chamada personalizada de onboarding! É gratuita, economiza tempo e aumenta sua receita.'
                : locale === 'es'
                  ? 'Obtén grandes resultados desde el inicio con una llamada personalizada de onboarding. Es gratuita, ahorra tiempo e impulsa tus ingresos.'
                  : "Drive great results from the start with a personalized onboarding call just for you! It's free, time-saving, and boosts your revenue."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setBookingOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#155eef] hover:bg-[#004eeb] text-white text-[13px] font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <Video className="w-4 h-4 shrink-0" />
            <span>
              {state.callBooked
                ? locale === 'pt-BR'
                  ? 'Chamada confirmada!'
                  : locale === 'es'
                    ? '¡Llamada confirmada!'
                    : 'Onboarding call booked!'
                : locale === 'pt-BR'
                  ? 'Entrar na chamada agora!'
                  : locale === 'es'
                    ? '¡Unirme a la llamada ahora!'
                    : 'Join the onboarding call now!'}
            </span>
          </button>

          <p className="text-[12px] text-slate-500">
            {locale === 'pt-BR'
              ? '13 dias restantes, garanta sua vaga!'
              : locale === 'es'
                ? '¡13 días restantes, asegura tu lugar!'
                : '13 days left, secure your spot!'}
          </p>
        </div>
      </aside>

      {/* Right Main Setup Task List */}
      <section className="flex-1 min-w-0 px-6 lg:px-10 xl:px-14 py-8 bg-white">
        <div className="max-w-5xl space-y-5">
          {/* Greeting */}
          <h1 className="text-[15.5px] font-semibold text-slate-900">
            {locale === 'pt-BR'
              ? `Olá ${greetingName}, aqui está sua lista personalizada com tudo o que você precisa para começar.`
              : locale === 'es'
                ? `Hola ${greetingName}, aquí tienes tu lista personalizada con todo lo necesario para empezar.`
                : `Hey ${greetingName}, here's your personalized setup list with everything you need to get started.`}
          </h1>

          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="text-[13px] text-slate-600">
              {locale === 'pt-BR'
                ? `Seu progresso em ${activeTabLabel}.`
                : locale === 'es'
                  ? `Tu progreso en ${activeTabLabel}.`
                  : `Your ${activeTabLabel} Progress.`}
            </div>
            <div className="flex items-center gap-4">
              <div className="flex-1 h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#155eef] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-[13px] font-medium text-slate-600 tabular-nums w-10 text-right">
                {progressPct}%
              </span>
            </div>
          </div>

          {/* Expandable Accordion Task Container */}
          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200 overflow-hidden">
            {loading && (
              <div className="px-6 py-8 text-xs text-slate-400">
                {locale === 'pt-BR'
                  ? 'Carregando etapas...'
                  : locale === 'es'
                    ? 'Cargando pasos...'
                    : 'Loading setup tasks...'}
              </div>
            )}

            {!loading &&
              tasks.map((task) => {
                const Icon = task.icon;
                const isDone = completedSet.has(task.key);
                const isOpen = expandedKey === task.key;
                return (
                  <div
                    key={task.key}
                    className={`transition-colors ${isOpen ? 'bg-slate-50/40' : 'bg-white hover:bg-slate-50/30'}`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedKey(isOpen ? null : task.key)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedKey(isOpen ? null : task.key);
                        }
                      }}
                      className="w-full px-5 py-4 flex items-start justify-between gap-4 cursor-pointer"
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <Icon className="w-5 h-5 text-slate-600 mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-[13.5px] font-semibold text-[#155eef] hover:underline">
                            {task.title[locale]}
                          </div>
                          <p className="text-[13px] leading-relaxed text-slate-500">
                            {task.description[locale]}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 pt-0.5 shrink-0">
                        <ProgressRing completed={isDone} />
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500" />
                        )}
                      </div>
                    </div>

                    {isOpen && (
                      <div className="pl-14 pr-6 pb-5 pt-1 flex flex-wrap items-end justify-between gap-5">
                        <div className="space-y-2">
                          <div className="text-[13px] font-medium text-slate-800">
                            {locale === 'pt-BR'
                              ? 'Assista ao Tutorial'
                              : locale === 'es'
                                ? 'Mira el Tutorial'
                                : 'Watch the Tutorial'}
                          </div>
                          <button
                            type="button"
                            onClick={() => setTutorialTask(task)}
                            className={`relative w-[160px] h-[94px] rounded-lg overflow-hidden bg-gradient-to-br ${task.gradientClass} p-3 text-left text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer group`}
                          >
                            <div className="text-[11.5px] font-semibold leading-snug line-clamp-2 pr-2">
                              {task.tutorialTitle[locale]}
                            </div>
                            <span className="absolute left-3 bottom-2.5 w-6 h-6 rounded-full bg-white text-slate-900 flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                              <Play className="w-3 h-3 fill-slate-900 ml-0.5" />
                            </span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={togglingKey === task.key}
                            onClick={() => void handleToggleTask(task.key)}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              isDone
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {isDone
                              ? locale === 'pt-BR'
                                ? 'Concluído ✓'
                                : locale === 'es'
                                  ? 'Completado ✓'
                                  : 'Completed ✓'
                              : locale === 'pt-BR'
                                ? 'Marcar como concluído'
                                : locale === 'es'
                                  ? 'Marcar como completado'
                                  : 'Mark as complete'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleAction(task)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#155eef] hover:bg-[#004eeb] text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span>{task.ctaLabel[locale]}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      </section>

      {/* Tutorial Modal */}
      {tutorialTask && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setTutorialTask(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {tutorialTask.tutorialTitle[locale]}
              </h3>
              <button
                type="button"
                onClick={() => setTutorialTask(null)}
                className="p-1 rounded-md hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className={`aspect-video bg-gradient-to-br ${tutorialTask.gradientClass} flex flex-col items-center justify-center text-white p-8 text-center gap-3`}>
              <span className="w-14 h-14 rounded-full bg-white/15 backdrop-blur flex items-center justify-center border border-white/25">
                <Play className="w-6 h-6 fill-white ml-0.5" />
              </span>
              <p className="text-xs leading-relaxed text-white/90 max-w-sm">
                {tutorialTask.tutorialSummary[locale]}
              </p>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setTutorialTask(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {locale === 'pt-BR' ? 'Fechar' : locale === 'es' ? 'Cerrar' : 'Close'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = tutorialTask;
                  setTutorialTask(null);
                  handleAction(target);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#155eef] hover:bg-[#004eeb] text-white text-xs font-semibold cursor-pointer"
              >
                {tutorialTask.ctaLabel[locale]}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Onboarding Call Modal */}
      {bookingOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setBookingOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-lg bg-blue-50 text-[#155eef] flex items-center justify-center">
                  <Video className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {locale === 'pt-BR'
                      ? 'Chamada de Onboarding VIP'
                      : locale === 'es'
                        ? 'Llamada de Onboarding VIP'
                        : 'Personalized Onboarding Call'}
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    {locale === 'pt-BR'
                      ? '30 min · Sessão guiada para configurar sua agência'
                      : locale === 'es'
                        ? '30 min · Sesión guiada para tu agencia'
                        : '30 min · Guided agency setup session'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBookingOpen(false)}
                className="p-1 rounded-md hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {locale === 'pt-BR'
                ? 'Confirme seu agendamento para registrar no Launchpad e liberar o roteiro acelerado de ativação de sub-contas, domínios e revenda SaaS.'
                : locale === 'es'
                  ? 'Confirma tu reserva para registrarla en el Launchpad y desbloquear la guía acelerada de activación SaaS.'
                  : 'Confirm your spot to mark it on Launchpad and unlock our accelerated white-label & SaaS activation playbook.'}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBookingOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {locale === 'pt-BR' ? 'Agora não' : locale === 'es' ? 'Ahora no' : 'Not now'}
              </button>
              <button
                type="button"
                onClick={() => void handleBookCall()}
                className="px-4 py-2 rounded-lg bg-[#155eef] hover:bg-[#004eeb] text-white text-xs font-semibold cursor-pointer"
              >
                {locale === 'pt-BR'
                  ? 'Confirmar presença'
                  : locale === 'es'
                    ? 'Confirmar asistencia'
                    : 'Confirm my spot'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
