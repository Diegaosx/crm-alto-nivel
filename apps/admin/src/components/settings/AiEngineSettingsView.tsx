import React, { useCallback, useEffect, useState } from 'react';
import {
  AiConnectionTestResult,
  AiProviderProtocol,
  LLMProviderId,
  Locale,
  SafePlatformAiSettings,
} from '@kore-base/shared';
import {
  Bot,
  CheckCircle2,
  KeyRound,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../api';

interface AiEngineSettingsViewProps {
  token: string;
  locale: Locale;
}

type RecommendedCatalog = Record<LLMProviderId, Array<{ id: string; label: string }>>;

const DEFAULT_RECOMMENDED: RecommendedCatalog = {
  hubagy: [
    { id: 'gemini-helium-low', label: 'Gemini Helium (Low · Padrão HubAgy)' },
    { id: 'gemini-helium-medium', label: 'Gemini Helium (Medium)' },
    { id: 'gemini-helium-high', label: 'Gemini Helium (High)' },
    { id: 'gemini-helium-xhigh', label: 'Gemini Helium (Extra High)' },
    { id: 'gemini-4-hydrogen-low', label: 'Gemini 4 Hydrogen (Low)' },
    { id: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen (Medium)' },
    { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)' },
    { id: 'claude-opus-5.5', label: 'Claude Opus 5.5 (Beta Antigravity)' },
    { id: 'beta-opus-5-5', label: 'Claude Opus 5.5 Beta' },
    { id: 'claude-3-7-sonnet-20250219', label: 'Claude 3.7 Sonnet (Compatibilidade)' },
  ],
  openrouter: [
    { id: 'meta-llama/llama-3.3-70b-instruct', label: 'Meta Llama 3.3 70B Instruct' },
    { id: 'google/gemini-2.5-flash', label: 'Google Gemini 2.5 Flash' },
    { id: 'anthropic/claude-3.7-sonnet', label: 'Anthropic Claude 3.7 Sonnet' },
    { id: 'openai/gpt-4o-mini', label: 'OpenAI GPT-4o Mini' },
  ],
  gemini: [
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
    { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
  ],
  llama: [
    { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile (Groq)' },
  ],
};

const COPY: Record<
  Locale,
  {
    title: string;
    subtitle: string;
    adminOnlyBadge: string;
    reload: string;
    saveAll: string;
    saving: string;
    loading: string;
    savedNotice: string;
    keyRemovedNotice: string;
    loadError: string;
    saveError: string;
    routingTitle: string;
    primaryProvider: string;
    fallbackProvider: string;
    noneOption: string;
    allowOverride: string;
    allowOverrideDesc: string;
    testBtn: string;
    testingBtn: string;
    baseUrl: string;
    protocol: string;
    modelLabel: string;
    customModelHint: string;
    apiKeyLabel: string;
    apiKeySavedPlaceholder: string;
    apiKeyEmptyPlaceholder: string;
    removeKey: string;
    temperature: string;
    maxTokens: string;
    enabled: string;
    statusAdmin: string;
    statusEnv: string;
    statusNone: string;
    encryptionNote: string;
    hubagyTitle: string;
    hubagyDesc: string;
    openrouterTitle: string;
    openrouterDesc: string;
    siteTitleLabel: string;
    secondaryTitle: string;
    secondaryDesc: string;
    updatedAtLabel: string;
    modelsDetected: string;
  }
> = {
  'pt-BR': {
    title: 'Motor de IA do Sistema (HubAgy & OpenRouter)',
    subtitle:
      'Gerencie os provedores globais de Inteligência Artificial utilizados no Ask AI, onboarding, copiloto de agência e automações. Todas as chaves são criptografadas em repouso com AES-256-GCM e nunca são expostas ao navegador.',
    adminOnlyBadge: 'Apenas Admin do Sistema',
    reload: 'Recarregar',
    saveAll: 'Salvar Configurações de IA',
    saving: 'Salvando...',
    loading: 'Carregando configurações do Motor de IA...',
    savedNotice: 'Configurações do Motor de IA salvas e aplicadas imediatamente em todo o CRM!',
    keyRemovedNotice: 'Chave de API removida com sucesso.',
    loadError: 'Não foi possível carregar o Motor de IA do Sistema.',
    saveError: 'Não foi possível salvar as configurações do Motor de IA.',
    routingTitle: 'Roteamento Global do Ask AI',
    primaryProvider: 'Provedor Principal',
    fallbackProvider: 'Provedor de Contingência (Fallback)',
    noneOption: 'Nenhum (sem fallback)',
    allowOverride: 'Permitir seleção de provedor no Ask AI',
    allowOverrideDesc:
      'Quando ativo, usuários podem alternar entre HubAgy, OpenRouter e demais provedores habilitados diretamente no compositor do Ask AI.',
    testBtn: 'Testar Conexão',
    testingBtn: 'Testando...',
    baseUrl: 'URL Base da API',
    protocol: 'Protocolo',
    modelLabel: 'Modelo (editável)',
    customModelHint: 'Selecione um preset ou digite qualquer ID de modelo suportado.',
    apiKeyLabel: 'Chave de API (AES-256-GCM)',
    apiKeySavedPlaceholder: 'Chave salva (••••{last4}) — digite apenas para substituir',
    apiKeyEmptyPlaceholder: 'Cole a chave de API (ex.: agy_..., sk-or-v1-...)',
    removeKey: 'Remover chave',
    temperature: 'Temperatura',
    maxTokens: 'Máximo de Tokens',
    enabled: 'Habilitado',
    statusAdmin: 'Chave Admin ativa (••••{last4})',
    statusEnv: 'Usando variável de ambiente do servidor',
    statusNone: 'Sem chave configurada',
    encryptionNote: 'Armazenada com criptografia AES-256-GCM no banco de dados.',
    hubagyTitle: 'HubAgy (Painel AGY)',
    hubagyDesc:
      'Gateway próprio do Painel AGY. Modelo padrão configurado para gemini-helium-low, totalmente editável.',
    openrouterTitle: 'OpenRouter',
    openrouterDesc:
      'Roteador multi-modelo compatível com OpenAI (Llama, Gemini, Claude, GPT, DeepSeek).',
    siteTitleLabel: 'Título do App (header X-Title)',
    secondaryTitle: 'Provedores Secundários (Google Gemini Direto & Meta Llama)',
    secondaryDesc: 'Configuração opcional para uso direto via API oficial ou endpoints Groq/vLLM.',
    updatedAtLabel: 'Última atualização',
    modelsDetected: 'Modelos detectados',
  },
  es: {
    title: 'Motor de IA del Sistema (HubAgy y OpenRouter)',
    subtitle:
      'Administra los proveedores globales de Inteligencia Artificial usados en Ask AI, onboarding y copilotos. Todas las claves se cifran en reposo con AES-256-GCM y nunca se exponen al navegador.',
    adminOnlyBadge: 'Solo Admin del Sistema',
    reload: 'Recargar',
    saveAll: 'Guardar Configuración de IA',
    saving: 'Guardando...',
    loading: 'Cargando configuración del Motor de IA...',
    savedNotice: '¡Configuración del Motor de IA guardada y aplicada en todo el CRM!',
    keyRemovedNotice: 'Clave API eliminada correctamente.',
    loadError: 'No se pudo cargar el Motor de IA del Sistema.',
    saveError: 'No se pudo guardar la configuración del Motor de IA.',
    routingTitle: 'Enrutamiento Global de Ask AI',
    primaryProvider: 'Proveedor Principal',
    fallbackProvider: 'Proveedor de Respaldo (Fallback)',
    noneOption: 'Ninguno',
    allowOverride: 'Permitir elegir proveedor en Ask AI',
    allowOverrideDesc:
      'Si está activo, los usuarios pueden cambiar entre HubAgy, OpenRouter y otros proveedores habilitados desde Ask AI.',
    testBtn: 'Probar Conexión',
    testingBtn: 'Probando...',
    baseUrl: 'URL Base de la API',
    protocol: 'Protocolo',
    modelLabel: 'Modelo (editable)',
    customModelHint: 'Elige una opción sugerida o escribe cualquier ID de modelo compatible.',
    apiKeyLabel: 'Clave API (AES-256-GCM)',
    apiKeySavedPlaceholder: 'Clave guardada (••••{last4}) — escribe solo para reemplazar',
    apiKeyEmptyPlaceholder: 'Pega la clave API (ej.: agy_..., sk-or-v1-...)',
    removeKey: 'Eliminar clave',
    temperature: 'Temperatura',
    maxTokens: 'Máximo de Tokens',
    enabled: 'Habilitado',
    statusAdmin: 'Clave Admin activa (••••{last4})',
    statusEnv: 'Usando variable de entorno del servidor',
    statusNone: 'Sin clave configurada',
    encryptionNote: 'Guardada con cifrado AES-256-GCM en la base de datos.',
    hubagyTitle: 'HubAgy (Panel AGY)',
    hubagyDesc:
      'Gateway propio de Panel AGY. Modelo predeterminado gemini-helium-low, totalmente editable.',
    openrouterTitle: 'OpenRouter',
    openrouterDesc:
      'Enrutador multimodelo compatible con OpenAI (Llama, Gemini, Claude, GPT, DeepSeek).',
    siteTitleLabel: 'Título de la App (header X-Title)',
    secondaryTitle: 'Proveedores Secundarios (Google Gemini Directo y Meta Llama)',
    secondaryDesc: 'Configuración opcional para uso directo vía API oficial o Groq/vLLM.',
    updatedAtLabel: 'Última actualización',
    modelsDetected: 'Modelos detectados',
  },
  en: {
    title: 'System AI Engine (HubAgy & OpenRouter)',
    subtitle:
      'Manage global Artificial Intelligence providers powering Ask AI, onboarding, agency copilot and automations. All API keys are encrypted at rest with AES-256-GCM and never exposed to browsers.',
    adminOnlyBadge: 'System Admin Only',
    reload: 'Reload',
    saveAll: 'Save AI Settings',
    saving: 'Saving...',
    loading: 'Loading System AI Engine settings...',
    savedNotice: 'System AI Engine settings saved and applied immediately across the CRM!',
    keyRemovedNotice: 'API key removed successfully.',
    loadError: 'Could not load System AI Engine settings.',
    saveError: 'Could not save System AI Engine settings.',
    routingTitle: 'Global Ask AI Routing',
    primaryProvider: 'Primary Provider',
    fallbackProvider: 'Fallback Provider',
    noneOption: 'None (no fallback)',
    allowOverride: 'Allow provider selection inside Ask AI',
    allowOverrideDesc:
      'When enabled, users can switch between HubAgy, OpenRouter and other enabled providers directly in the Ask AI composer.',
    testBtn: 'Test Connection',
    testingBtn: 'Testing...',
    baseUrl: 'API Base URL',
    protocol: 'Protocol',
    modelLabel: 'Model (editable)',
    customModelHint: 'Pick a preset or type any supported model identifier.',
    apiKeyLabel: 'API Key (AES-256-GCM)',
    apiKeySavedPlaceholder: 'Key saved (••••{last4}) — type only to replace',
    apiKeyEmptyPlaceholder: 'Paste API key (e.g., agy_..., sk-or-v1-...)',
    removeKey: 'Remove key',
    temperature: 'Temperature',
    maxTokens: 'Max Tokens',
    enabled: 'Enabled',
    statusAdmin: 'Admin key active (••••{last4})',
    statusEnv: 'Using server environment variable',
    statusNone: 'No key configured',
    encryptionNote: 'Encrypted at rest with AES-256-GCM in the database.',
    hubagyTitle: 'HubAgy (AGY Panel)',
    hubagyDesc:
      'Native HubAgy AI proxy. Default model is set to gemini-helium-low and remains fully editable.',
    openrouterTitle: 'OpenRouter',
    openrouterDesc:
      'OpenAI-compatible multi-model router (Llama, Gemini, Claude, GPT, DeepSeek).',
    siteTitleLabel: 'App Title (X-Title header)',
    secondaryTitle: 'Secondary Providers (Direct Google Gemini & Meta Llama)',
    secondaryDesc: 'Optional direct configuration for official Gemini API or Groq/vLLM endpoints.',
    updatedAtLabel: 'Last updated',
    modelsDetected: 'Detected models',
  },
};

export const AiEngineSettingsView: React.FC<AiEngineSettingsViewProps> = ({ token, locale }) => {
  const c = COPY[locale];

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingProvider, setTestingProvider] = useState<LLMProviderId | null>(null);
  const [config, setConfig] = useState<SafePlatformAiSettings | null>(null);
  const [recommended, setRecommended] = useState<RecommendedCatalog>(DEFAULT_RECOMMENDED);

  const [hubagyKeyDraft, setHubagyKeyDraft] = useState('');
  const [openrouterKeyDraft, setOpenrouterKeyDraft] = useState('');
  const [geminiKeyDraft, setGeminiKeyDraft] = useState('');
  const [llamaKeyDraft, setLlamaKeyDraft] = useState('');

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<LLMProviderId, AiConnectionTestResult>>
  >({});

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/admin/ai-engine', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setNotice({ type: 'error', text: err.error || c.loadError });
        return;
      }
      const data = (await res.json()) as {
        config: SafePlatformAiSettings;
        recommendedModels?: RecommendedCatalog;
      };
      setConfig(data.config);
      if (data.recommendedModels) {
        setRecommended(data.recommendedModels);
      }
    } catch {
      setNotice({ type: 'error', text: c.loadError });
    } finally {
      setLoading(false);
    }
  }, [token, c.loadError]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async (clearProviderKey?: LLMProviderId) => {
    if (!config) return;
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        activeProvider: config.activeProvider,
        fallbackProvider: config.fallbackProvider,
        allowUserProviderOverride: config.allowUserProviderOverride,
        hubagy: {
          enabled: config.hubagy.enabled,
          baseUrl: config.hubagy.baseUrl,
          protocol: config.hubagy.protocol,
          model: config.hubagy.model,
          temperature: config.hubagy.temperature,
          maxTokens: config.hubagy.maxTokens,
          ...(clearProviderKey === 'hubagy'
            ? { apiKey: null }
            : hubagyKeyDraft.trim()
              ? { apiKey: hubagyKeyDraft.trim() }
              : {}),
        },
        openrouter: {
          enabled: config.openrouter.enabled,
          baseUrl: config.openrouter.baseUrl,
          model: config.openrouter.model,
          siteTitle: config.openrouter.siteTitle,
          temperature: config.openrouter.temperature,
          maxTokens: config.openrouter.maxTokens,
          ...(clearProviderKey === 'openrouter'
            ? { apiKey: null }
            : openrouterKeyDraft.trim()
              ? { apiKey: openrouterKeyDraft.trim() }
              : {}),
        },
        gemini: {
          enabled: config.gemini.enabled,
          model: config.gemini.model,
          ...(clearProviderKey === 'gemini'
            ? { apiKey: null }
            : geminiKeyDraft.trim()
              ? { apiKey: geminiKeyDraft.trim() }
              : {}),
        },
        llama: {
          enabled: config.llama.enabled,
          baseUrl: config.llama.baseUrl,
          model: config.llama.model,
          ...(clearProviderKey === 'llama'
            ? { apiKey: null }
            : llamaKeyDraft.trim()
              ? { apiKey: llamaKeyDraft.trim() }
              : {}),
        },
      };

      const res = await apiFetch('/api/admin/ai-engine', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'error', text: data.error || c.saveError });
        return;
      }
      setConfig(data.config);
      setHubagyKeyDraft('');
      setOpenrouterKeyDraft('');
      setGeminiKeyDraft('');
      setLlamaKeyDraft('');
      setNotice({
        type: 'success',
        text: clearProviderKey ? c.keyRemovedNotice : c.savedNotice,
      });
    } catch {
      setNotice({ type: 'error', text: c.saveError });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (provider: LLMProviderId) => {
    if (!config) return;
    setTestingProvider(provider);
    try {
      const body: Record<string, unknown> = { provider };
      if (provider === 'hubagy') {
        body.baseUrl = config.hubagy.baseUrl;
        body.protocol = config.hubagy.protocol;
        body.model = config.hubagy.model;
        if (hubagyKeyDraft.trim()) body.apiKey = hubagyKeyDraft.trim();
      } else if (provider === 'openrouter') {
        body.baseUrl = config.openrouter.baseUrl;
        body.model = config.openrouter.model;
        body.siteTitle = config.openrouter.siteTitle;
        if (openrouterKeyDraft.trim()) body.apiKey = openrouterKeyDraft.trim();
      } else if (provider === 'gemini') {
        body.model = config.gemini.model;
        if (geminiKeyDraft.trim()) body.apiKey = geminiKeyDraft.trim();
      } else {
        body.baseUrl = config.llama.baseUrl;
        body.model = config.llama.model;
        if (llamaKeyDraft.trim()) body.apiKey = llamaKeyDraft.trim();
      }

      const res = await apiFetch('/api/admin/ai-engine/test', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const result = (await res.json()) as AiConnectionTestResult;
      setTestResults((prev) => ({ ...prev, [provider]: result }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          provider,
          model: '',
          latencyMs: 0,
          models: [],
          message: err instanceof Error ? err.message : 'Network error',
        },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const renderStatusPill = (source: 'admin' | 'env' | 'none', last4: string | null) => {
    if (source === 'admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
          <KeyRound className="w-3 h-3" />
          {c.statusAdmin.replace('{last4}', last4 || '****')}
        </span>
      );
    }
    if (source === 'env') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-semibold">
          <KeyRound className="w-3 h-3" />
          {c.statusEnv}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-semibold">
        <KeyRound className="w-3 h-3" />
        {c.statusNone}
      </span>
    );
  };

  const renderTestBanner = (provider: LLMProviderId) => {
    const res = testResults[provider];
    if (!res) return null;
    return (
      <div
        role="status"
        className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
          res.ok
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-rose-200 bg-rose-50 text-rose-800'
        }`}
      >
        {res.ok ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
        ) : (
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          <div className="font-semibold">{res.message}</div>
          {res.models.length > 0 && (
            <div className="mt-1 font-mono text-[11px] opacity-85 truncate">
              {c.modelsDetected}: {res.models.slice(0, 8).join(', ')}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (loading || !config) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        {c.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Bot className="w-5 h-5 text-violet-600" />
            <h1 className="text-lg font-bold text-slate-900">{c.title}</h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-50 border border-violet-200 text-violet-700 text-[11px] font-semibold">
              <ShieldCheck className="w-3 h-3" />
              {c.adminOnlyBadge}
            </span>
          </div>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">{c.subtitle}</p>
          <p className="text-[11px] text-slate-400 font-mono">
            {c.updatedAtLabel}: {new Date(config.updatedAt).toLocaleString()} · {config.updatedBy}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadConfig()}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{c.reload}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-9 px-4 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? c.saving : c.saveAll}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 1. Global Routing */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
          <Sparkles className="w-4 h-4 text-violet-600" />
          <h2>{c.routingTitle}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="ai-active-provider"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {c.primaryProvider}
            </label>
            <select
              id="ai-active-provider"
              value={config.activeProvider}
              onChange={(e) =>
                setConfig({ ...config, activeProvider: e.target.value as LLMProviderId })
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-violet-600"
            >
              <option value="hubagy">HubAgy ({config.hubagy.model})</option>
              <option value="openrouter">OpenRouter ({config.openrouter.model})</option>
              <option value="gemini">Google Gemini ({config.gemini.model})</option>
              <option value="llama">Meta Llama ({config.llama.model})</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="ai-fallback-provider"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {c.fallbackProvider}
            </label>
            <select
              id="ai-fallback-provider"
              value={config.fallbackProvider}
              onChange={(e) =>
                setConfig({
                  ...config,
                  fallbackProvider: e.target.value as LLMProviderId | 'none',
                })
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-violet-600"
            >
              <option value="openrouter">OpenRouter ({config.openrouter.model})</option>
              <option value="hubagy">HubAgy ({config.hubagy.model})</option>
              <option value="gemini">Google Gemini ({config.gemini.model})</option>
              <option value="llama">Meta Llama ({config.llama.model})</option>
              <option value="none">{c.noneOption}</option>
            </select>
          </div>
        </div>

        <label className="flex items-start justify-between gap-4 pt-2 cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-slate-900">{c.allowOverride}</div>
            <div className="text-xs text-slate-500 mt-0.5">{c.allowOverrideDesc}</div>
          </div>
          <input
            type="checkbox"
            checked={config.allowUserProviderOverride}
            onChange={(e) =>
              setConfig({ ...config, allowUserProviderOverride: e.target.checked })
            }
            className="mt-1 h-4 w-4 accent-violet-600 cursor-pointer"
          />
        </label>
      </section>

      {/* 2. HubAgy (Painel AGY) Card */}
      <section className="bg-white border border-violet-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">{c.hubagyTitle}</h2>
              {renderStatusPill(config.hubagy.effectiveKeySource, config.hubagy.apiKeyLast4)}
            </div>
            <p className="text-xs text-slate-500 mt-1">{c.hubagyDesc}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.hubagy.enabled}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    hubagy: { ...config.hubagy, enabled: e.target.checked },
                  })
                }
                className="accent-violet-600"
              />
              <span>{c.enabled}</span>
            </label>
            <button
              type="button"
              disabled={testingProvider === 'hubagy'}
              onClick={() => void handleTest('hubagy')}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              <span>{testingProvider === 'hubagy' ? c.testingBtn : c.testBtn}</span>
            </button>
          </div>
        </div>

        {renderTestBanner('hubagy')}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="hubagy-base-url"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {c.baseUrl}
            </label>
            <input
              id="hubagy-base-url"
              type="url"
              value={config.hubagy.baseUrl}
              onChange={(e) =>
                setConfig({
                  ...config,
                  hubagy: { ...config.hubagy, baseUrl: e.target.value },
                })
              }
              placeholder="https://ctrl.hubagy.com/v1"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-violet-600"
            />
          </div>

          <div>
            <label
              htmlFor="hubagy-protocol"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {c.protocol}
            </label>
            <select
              id="hubagy-protocol"
              value={config.hubagy.protocol}
              onChange={(e) =>
                setConfig({
                  ...config,
                  hubagy: {
                    ...config.hubagy,
                    protocol: e.target.value as AiProviderProtocol,
                  },
                })
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-violet-600"
            >
              <option value="anthropic">Anthropic Messages (POST /v1/messages · x-api-key)</option>
              <option value="openai">OpenAI Compatível (POST /v1/chat/completions · Bearer)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="hubagy-model"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {c.modelLabel}
            </label>
            <input
              id="hubagy-model"
              list="hubagy-model-presets"
              type="text"
              value={config.hubagy.model}
              onChange={(e) =>
                setConfig({
                  ...config,
                  hubagy: { ...config.hubagy, model: e.target.value },
                })
              }
              placeholder="gemini-helium-low"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-violet-600"
            />
            <datalist id="hubagy-model-presets">
              {(recommended.hubagy || DEFAULT_RECOMMENDED.hubagy).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </datalist>
            <p className="text-[11px] text-slate-400 mt-1">{c.customModelHint}</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="hubagy-api-key"
                className="text-xs font-semibold text-slate-700"
              >
                {c.apiKeyLabel}
              </label>
              {config.hubagy.hasApiKey && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('hubagy')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{c.removeKey}</span>
                </button>
              )}
            </div>
            <input
              id="hubagy-api-key"
              type="password"
              autoComplete="new-password"
              value={hubagyKeyDraft}
              onChange={(e) => setHubagyKeyDraft(e.target.value)}
              placeholder={
                config.hubagy.hasApiKey
                  ? c.apiKeySavedPlaceholder.replace('{last4}', config.hubagy.apiKeyLast4 || '****')
                  : c.apiKeyEmptyPlaceholder
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-violet-600"
            />
            <p className="text-[11px] text-slate-400 mt-1">{c.encryptionNote}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="hubagy-temp"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              {c.temperature}: {config.hubagy.temperature.toFixed(1)}
            </label>
            <input
              id="hubagy-temp"
              type="range"
              min={0}
              max={1.2}
              step={0.1}
              value={config.hubagy.temperature}
              onChange={(e) =>
                setConfig({
                  ...config,
                  hubagy: { ...config.hubagy, temperature: Number(e.target.value) },
                })
              }
              className="w-full accent-violet-600"
            />
          </div>
          <div>
            <label
              htmlFor="hubagy-max-tokens"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              {c.maxTokens}
            </label>
            <input
              id="hubagy-max-tokens"
              type="number"
              min={128}
              max={8192}
              step={64}
              value={config.hubagy.maxTokens}
              onChange={(e) =>
                setConfig({
                  ...config,
                  hubagy: { ...config.hubagy, maxTokens: Number(e.target.value) || 1024 },
                })
              }
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono text-slate-900"
            />
          </div>
        </div>
      </section>

      {/* 3. OpenRouter Card */}
      <section className="bg-white border border-blue-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">{c.openrouterTitle}</h2>
              {renderStatusPill(
                config.openrouter.effectiveKeySource,
                config.openrouter.apiKeyLast4
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">{c.openrouterDesc}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.openrouter.enabled}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    openrouter: { ...config.openrouter, enabled: e.target.checked },
                  })
                }
                className="accent-blue-600"
              />
              <span>{c.enabled}</span>
            </label>
            <button
              type="button"
              disabled={testingProvider === 'openrouter'}
              onClick={() => void handleTest('openrouter')}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              <span>{testingProvider === 'openrouter' ? c.testingBtn : c.testBtn}</span>
            </button>
          </div>
        </div>

        {renderTestBanner('openrouter')}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="openrouter-base-url"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {c.baseUrl}
            </label>
            <input
              id="openrouter-base-url"
              type="url"
              value={config.openrouter.baseUrl}
              onChange={(e) =>
                setConfig({
                  ...config,
                  openrouter: { ...config.openrouter, baseUrl: e.target.value },
                })
              }
              placeholder="https://openrouter.ai/api/v1"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="openrouter-site-title"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {c.siteTitleLabel}
            </label>
            <input
              id="openrouter-site-title"
              type="text"
              value={config.openrouter.siteTitle}
              onChange={(e) =>
                setConfig({
                  ...config,
                  openrouter: { ...config.openrouter, siteTitle: e.target.value },
                })
              }
              placeholder="CRM Alto Nível"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="openrouter-model"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {c.modelLabel}
            </label>
            <input
              id="openrouter-model"
              list="openrouter-model-presets"
              type="text"
              value={config.openrouter.model}
              onChange={(e) =>
                setConfig({
                  ...config,
                  openrouter: { ...config.openrouter, model: e.target.value },
                })
              }
              placeholder="meta-llama/llama-3.3-70b-instruct"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
            />
            <datalist id="openrouter-model-presets">
              {(recommended.openrouter || DEFAULT_RECOMMENDED.openrouter).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </datalist>
            <p className="text-[11px] text-slate-400 mt-1">{c.customModelHint}</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="openrouter-api-key"
                className="text-xs font-semibold text-slate-700"
              >
                {c.apiKeyLabel}
              </label>
              {config.openrouter.hasApiKey && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('openrouter')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{c.removeKey}</span>
                </button>
              )}
            </div>
            <input
              id="openrouter-api-key"
              type="password"
              autoComplete="new-password"
              value={openrouterKeyDraft}
              onChange={(e) => setOpenrouterKeyDraft(e.target.value)}
              placeholder={
                config.openrouter.hasApiKey
                  ? c.apiKeySavedPlaceholder.replace(
                      '{last4}',
                      config.openrouter.apiKeyLast4 || '****'
                    )
                  : c.apiKeyEmptyPlaceholder
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
            />
            <p className="text-[11px] text-slate-400 mt-1">{c.encryptionNote}</p>
          </div>
        </div>
      </section>

      {/* 4. Secondary Providers (Direct Gemini & Llama) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="pb-3 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">{c.secondaryTitle}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{c.secondaryDesc}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Google Gemini Direct */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-900">Google Gemini (Direto)</span>
                {renderStatusPill(config.gemini.effectiveKeySource, config.gemini.apiKeyLast4)}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={
                    locale === 'pt-BR'
                      ? 'Ativar Gemini'
                      : locale === 'es'
                        ? 'Activar Gemini'
                        : 'Enable Gemini'
                  }
                  checked={config.gemini.enabled}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      gemini: { ...config.gemini, enabled: e.target.checked },
                    })
                  }
                  className="accent-slate-900"
                />
                <button
                  type="button"
                  disabled={testingProvider === 'gemini'}
                  onClick={() => void handleTest('gemini')}
                  className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                >
                  {testingProvider === 'gemini' ? c.testingBtn : c.testBtn}
                </button>
              </div>
            </div>
            {renderTestBanner('gemini')}
            <input
              type="text"
              value={config.gemini.model}
              onChange={(e) =>
                setConfig({
                  ...config,
                  gemini: { ...config.gemini, model: e.target.value },
                })
              }
              placeholder="gemini-3.8-flash"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
            />
            <div className="flex items-center gap-2">
              <input
                type="password"
                autoComplete="new-password"
                value={geminiKeyDraft}
                onChange={(e) => setGeminiKeyDraft(e.target.value)}
                placeholder={
                  config.gemini.hasApiKey
                    ? c.apiKeySavedPlaceholder.replace(
                        '{last4}',
                        config.gemini.apiKeyLast4 || '****'
                      )
                    : 'AIza...'
                }
                className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
              />
              {config.gemini.hasApiKey && (
                <button
                  type="button"
                  onClick={() => void handleSave('gemini')}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  title={c.removeKey}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Meta Llama / Groq */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-900">Meta Llama / Groq</span>
                {renderStatusPill(config.llama.effectiveKeySource, config.llama.apiKeyLast4)}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={
                    locale === 'pt-BR'
                      ? 'Ativar Llama'
                      : locale === 'es'
                        ? 'Activar Llama'
                        : 'Enable Llama'
                  }
                  checked={config.llama.enabled}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      llama: { ...config.llama, enabled: e.target.checked },
                    })
                  }
                  className="accent-slate-900"
                />
                <button
                  type="button"
                  disabled={testingProvider === 'llama'}
                  onClick={() => void handleTest('llama')}
                  className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                >
                  {testingProvider === 'llama' ? c.testingBtn : c.testBtn}
                </button>
              </div>
            </div>
            {renderTestBanner('llama')}
            <input
              type="url"
              value={config.llama.baseUrl}
              onChange={(e) =>
                setConfig({
                  ...config,
                  llama: { ...config.llama, baseUrl: e.target.value },
                })
              }
              placeholder="https://api.groq.com/openai/v1"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
            />
            <input
              type="text"
              value={config.llama.model}
              onChange={(e) =>
                setConfig({
                  ...config,
                  llama: { ...config.llama, model: e.target.value },
                })
              }
              placeholder="llama-3.3-70b-versatile"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
            />
            <div className="flex items-center gap-2">
              <input
                type="password"
                autoComplete="new-password"
                value={llamaKeyDraft}
                onChange={(e) => setLlamaKeyDraft(e.target.value)}
                placeholder={
                  config.llama.hasApiKey
                    ? c.apiKeySavedPlaceholder.replace(
                        '{last4}',
                        config.llama.apiKeyLast4 || '****'
                      )
                    : 'gsk_...'
                }
                className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
              />
              {config.llama.hasApiKey && (
                <button
                  type="button"
                  onClick={() => void handleSave('llama')}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  title={c.removeKey}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
