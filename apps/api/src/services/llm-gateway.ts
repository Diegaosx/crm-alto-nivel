import { GoogleGenAI } from '@google/genai';
import {
  AiConnectionTestResult,
  AiProviderProtocol,
  LLMProviderId,
} from '@kore-base/shared';
import { env } from '../config/env';
import { dbRepo } from '../db/repository';
import { assertSafeOutboundUrl, assertSafeOutboundUrlSync } from '../security/ssrf-guard';

export interface LLMChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LLMExecutionResult {
  provider: LLMProviderId;
  model: string;
  output: string;
  latencyMs: number;
  liveApiUsed: boolean;
  errorReason?: string;
  conversationId?: string;
  mode?: 'chat' | 'agent';
}

export const RECOMMENDED_AI_MODELS: Record<
  LLMProviderId,
  Array<{ id: string; label: string }>
> = {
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
    { id: 'deepseek/deepseek-chat-v3-0324', label: 'DeepSeek V3' },
  ],
  gemini: [
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
    { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
  ],
  llama: [
    { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile (Groq)' },
    { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant (Groq)' },
  ],
};

/**
 * SSRF Guard for admin-editable LLM base URLs.
 * Allows only public HTTPS endpoints (or http://localhost in non-production dev/tests).
 */
export function assertSafeAiProviderBaseUrl(rawUrl: string): string {
  const cleaned = String(rawUrl || '').trim().replace(/\/+$/, '');
  return assertSafeOutboundUrlSync(cleaned, {
    allowHttp: false,
    allowLocalhostInDev: true,
    errorMessage: 'URL base do provedor de IA inválida ou apontando para endereço interno/privado.',
  }).replace(/\/+$/, '');
}

async function assertSafeAiProviderBaseUrlLive(rawUrl: string): Promise<string> {
  const cleaned = String(rawUrl || '').trim().replace(/\/+$/, '');
  return (
    await assertSafeOutboundUrl(cleaned, {
      allowHttp: false,
      allowLocalhostInDev: true,
      resolveDns: true,
      errorMessage: 'URL base do provedor de IA inválida ou resolve para endereço interno/privado.',
    })
  ).replace(/\/+$/, '');
}

function buildConversationMessages(
  prompt: string,
  messages?: LLMChatMessage[]
): LLMChatMessage[] {
  const cleanHistory = Array.isArray(messages)
    ? messages
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string' &&
            m.content.trim().length > 0
        )
        .slice(-16)
        .map((m) => ({ role: m.role, content: m.content.trim() }))
    : [];

  if (cleanHistory.length === 0) {
    return [{ role: 'user', content: prompt }];
  }

  const last = cleanHistory[cleanHistory.length - 1];
  if (last.role === 'user' && last.content === prompt) {
    return cleanHistory;
  }
  return [...cleanHistory, { role: 'user', content: prompt }];
}

async function callHubagyApi(params: {
  baseUrl: string;
  protocol: AiProviderProtocol;
  apiKey: string;
  model: string;
  systemInstruction?: string;
  messages: LLMChatMessage[];
  temperature: number;
  maxTokens: number;
  conversationId?: string;
  mode?: 'chat' | 'agent';
}): Promise<{ text: string; modelUsed: string; conversationId?: string }> {
  const safeBase = await assertSafeAiProviderBaseUrlLive(params.baseUrl);
  const systemText = params.systemInstruction?.trim() || 'You are a helpful CRM AI assistant.';
  const isAgentMode = params.mode === 'agent';
  const cleanConvId = params.conversationId?.trim() || undefined;
  const timeoutMs = Math.max(env.LLM_TIMEOUT_MS, 120000);

  if (params.protocol === 'openai') {
    const endpoint = isAgentMode
      ? `${safeBase}/agent/chat/completions`
      : `${safeBase}/chat/completions`;
    const res = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
        'User-Agent': 'CRM-Alto-Nivel-AI/1.0',
        ...(cleanConvId ? { 'X-Conversation-Id': cleanConvId } : {}),
        ...(isAgentMode ? { 'x-mode': 'agent' } : {}),
      },
      body: JSON.stringify({
        model: params.model,
        temperature: params.temperature,
        max_tokens: params.maxTokens,
        ...(cleanConvId ? { conversation_id: cleanConvId } : {}),
        ...(isAgentMode ? { mode: 'agent' } : {}),
        messages: [
          { role: 'system', content: systemText },
          ...params.messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const bodyText = await res.text();
    if (!res.ok) {
      throw new Error(`HubAgy (OpenAI) HTTP ${res.status}: ${bodyText.slice(0, 220)}`);
    }
    const data = JSON.parse(bodyText) as {
      model?: string;
      agy_conversation_id?: string;
      conversation_id?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) {
      throw new Error('HubAgy retornou resposta vazia.');
    }
    const returnedConvId =
      data.agy_conversation_id ||
      data.conversation_id ||
      res.headers.get('x-conversation-id') ||
      cleanConvId;
    return {
      text,
      modelUsed: data.model || params.model,
      conversationId: returnedConvId || undefined,
    };
  }

  // Anthropic Messages API (POST /v1/messages + x-api-key)
  const endpoint = isAgentMode ? `${safeBase}/agent/messages` : `${safeBase}/messages`;
  const res = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
      'User-Agent': 'CRM-Alto-Nivel-AI/1.0',
      ...(cleanConvId ? { 'X-Conversation-Id': cleanConvId } : {}),
      ...(isAgentMode ? { 'x-mode': 'agent' } : {}),
    },
    body: JSON.stringify({
      model: params.model,
      system: systemText,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
      ...(cleanConvId ? { conversation_id: cleanConvId } : {}),
      ...(isAgentMode ? { mode: 'agent' } : {}),
      messages: params.messages.map((m) => ({ role: m.role, content: m.content })),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const bodyText = await res.text();
  if (!res.ok) {
    throw new Error(`HubAgy (Anthropic) HTTP ${res.status}: ${bodyText.slice(0, 220)}`);
  }
  const data = JSON.parse(bodyText) as {
    model?: string;
    agy_conversation_id?: string;
    conversation_id?: string;
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = Array.isArray(data.content)
    ? data.content
        .filter((b) => b && typeof b.text === 'string')
        .map((b) => b.text)
        .join('\n')
        .trim()
    : '';
  if (!text) {
    throw new Error('HubAgy retornou resposta vazia.');
  }
  const returnedConvId =
    data.agy_conversation_id ||
    data.conversation_id ||
    res.headers.get('x-conversation-id') ||
    cleanConvId;
  return {
    text,
    modelUsed: data.model || params.model,
    conversationId: returnedConvId || undefined,
  };
}

async function callOpenRouterApi(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  siteTitle: string;
  systemInstruction?: string;
  messages: LLMChatMessage[];
  temperature: number;
  maxTokens: number;
}): Promise<{ text: string; modelUsed: string }> {
  const safeBase = await assertSafeAiProviderBaseUrlLive(params.baseUrl);
  const res = await fetch(`${safeBase}/chat/completions`, {
    method: 'POST',
    redirect: 'error',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': env.APP_URL,
      'X-Title': params.siteTitle || 'CRM Alto Nível',
    },
    body: JSON.stringify({
      model: params.model,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
      messages: [
        ...(params.systemInstruction
          ? [{ role: 'system', content: params.systemInstruction }]
          : []),
        ...params.messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
    signal: AbortSignal.timeout(env.LLM_TIMEOUT_MS),
  });

  const bodyText = await res.text();
  if (!res.ok) {
    throw new Error(`OpenRouter HTTP ${res.status}: ${bodyText.slice(0, 220)}`);
  }
  const data = JSON.parse(bodyText) as {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim() || '';
  if (!text) {
    throw new Error('OpenRouter retornou resposta vazia.');
  }
  return { text, modelUsed: data.model || params.model };
}

async function callSingleProvider(params: {
  provider: LLMProviderId;
  prompt: string;
  systemInstruction?: string;
  messages?: LLMChatMessage[];
  modelOverride?: string;
  conversationId?: string;
  mode?: 'chat' | 'agent';
}): Promise<LLMExecutionResult> {
  const start = Date.now();
  const cleanPrompt = params.prompt.trim();
  const cfg = dbRepo.getStoredPlatformAiSettings();
  const conversation = buildConversationMessages(cleanPrompt, params.messages);
  const requestedModel = params.modelOverride?.trim() || undefined;
  const effectiveMode: 'chat' | 'agent' = params.mode === 'agent' ? 'agent' : 'chat';

  // 1. HUBAGY (Painel AGY Gateway — default model: gemini-helium-low, editable)
  if (params.provider === 'hubagy') {
    const modelName =
      requestedModel || cfg.hubagy.model || env.HUBAGY_DEFAULT_MODEL || 'gemini-helium-low';
    const apiKey = dbRepo.decryptPlatformAiKey('hubagy');
    if (apiKey) {
      try {
        const res = await callHubagyApi({
          baseUrl: cfg.hubagy.baseUrl || env.HUBAGY_BASE_URL,
          protocol: cfg.hubagy.protocol,
          apiKey,
          model: modelName,
          systemInstruction: params.systemInstruction,
          messages: conversation,
          temperature: cfg.hubagy.temperature,
          maxTokens: cfg.hubagy.maxTokens,
          conversationId: params.conversationId,
          mode: effectiveMode,
        });
        return {
          provider: 'hubagy',
          model: res.modelUsed,
          output: res.text,
          latencyMs: Date.now() - start,
          liveApiUsed: true,
          conversationId: res.conversationId,
          mode: effectiveMode,
        };
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : String(err);
        console.error('[llm] HubAgy request failed:', reason);
        return {
          provider: 'hubagy',
          model: modelName,
          output: `[HubAgy Gateway (${modelName}) — Fallback]: ${reason}`,
          latencyMs: Date.now() - start,
          liveApiUsed: false,
          errorReason: reason,
          mode: effectiveMode,
        };
      }
    }
    return {
      provider: 'hubagy',
      model: modelName,
      output: `[HubAgy Adapter (${modelName})]: Configure a chave de API do HubAgy em Configurações → Motor de IA (Sistema) ou via HUBAGY_API_KEY para inferência ao vivo.`,
      latencyMs: Math.max(8, Date.now() - start),
      liveApiUsed: false,
      errorReason: 'missing_api_key',
    };
  }

  // 2. OPENROUTER
  if (params.provider === 'openrouter') {
    const modelName =
      cfg.openrouter.model || env.OPENROUTER_DEFAULT_MODEL || 'meta-llama/llama-3.3-70b-instruct';
    const apiKey = dbRepo.decryptPlatformAiKey('openrouter');
    if (apiKey) {
      try {
        const res = await callOpenRouterApi({
          baseUrl: cfg.openrouter.baseUrl || env.OPENROUTER_BASE_URL,
          apiKey,
          model: modelName,
          siteTitle: cfg.openrouter.siteTitle,
          systemInstruction: params.systemInstruction,
          messages: conversation,
          temperature: cfg.openrouter.temperature,
          maxTokens: cfg.openrouter.maxTokens,
        });
        return {
          provider: 'openrouter',
          model: res.modelUsed,
          output: res.text,
          latencyMs: Date.now() - start,
          liveApiUsed: true,
        };
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : String(err);
        console.error('[llm] OpenRouter request failed:', reason);
        return {
          provider: 'openrouter',
          model: modelName,
          output: `[OpenRouter Gateway (${modelName}) — Fallback]: ${reason}`,
          latencyMs: Date.now() - start,
          liveApiUsed: false,
          errorReason: reason,
        };
      }
    }
    return {
      provider: 'openrouter',
      model: modelName,
      output: `[OpenRouter Adapter (${modelName})]: Configure a chave de API do OpenRouter em Configurações → Motor de IA (Sistema) ou via OPENROUTER_API_KEY para inferência ao vivo.`,
      latencyMs: Math.max(8, Date.now() - start),
      liveApiUsed: false,
      errorReason: 'missing_api_key',
    };
  }

  // 3. GOOGLE GEMINI (@google/genai)
  if (params.provider === 'gemini') {
    const modelName = cfg.gemini.model || env.GEMINI_DEFAULT_MODEL || 'gemini-3.8-flash';
    const apiKey = dbRepo.decryptPlatformAiKey('gemini');
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            timeout: env.LLM_TIMEOUT_MS,
            headers: { 'User-Agent': 'crm-alto-nivel' },
          },
        });
        const formattedPrompt =
          conversation.length > 1
            ? conversation
                .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
                .join('\n')
            : cleanPrompt;
        const response = await ai.models.generateContent({
          model: modelName,
          contents: formattedPrompt,
          config: params.systemInstruction
            ? { systemInstruction: params.systemInstruction }
            : undefined,
        });
        return {
          provider: 'gemini',
          model: modelName,
          output: response.text || 'No text returned from Gemini model.',
          latencyMs: Date.now() - start,
          liveApiUsed: true,
        };
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : String(err);
        console.error('[llm] Gemini request failed:', reason);
        return {
          provider: 'gemini',
          model: modelName,
          output: `[Gemini Gateway (${modelName}) — Fallback]: ${reason}`,
          latencyMs: Date.now() - start,
          liveApiUsed: false,
          errorReason: reason,
        };
      }
    }
    return {
      provider: 'gemini',
      model: modelName,
      output: `[Gemini Server Adapter (${modelName})]: Configure GEMINI_API_KEY em Configurações → Motor de IA (Sistema) para inferência ao vivo.`,
      latencyMs: Math.max(8, Date.now() - start),
      liveApiUsed: false,
      errorReason: 'missing_api_key',
    };
  }

  // 4. META LLAMA (OpenAI-compatible / Groq / vLLM / Ollama)
  const llamaModel = cfg.llama.model || env.LLAMA_DEFAULT_MODEL || 'llama-3.3-70b-versatile';
  const llamaKey = dbRepo.decryptPlatformAiKey('llama');
  if (llamaKey) {
    try {
      const safeBase = await assertSafeAiProviderBaseUrlLive(cfg.llama.baseUrl || env.LLAMA_API_BASE_URL);
      const res = await fetch(`${safeBase}/chat/completions`, {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${llamaKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: llamaModel,
          messages: [
            ...(params.systemInstruction
              ? [{ role: 'system', content: params.systemInstruction }]
              : []),
            ...conversation.map((m) => ({ role: m.role, content: m.content })),
          ],
        }),
        signal: AbortSignal.timeout(env.LLM_TIMEOUT_MS),
      });
      const bodyText = await res.text();
      if (!res.ok) {
        throw new Error(`Llama HTTP ${res.status}: ${bodyText.slice(0, 220)}`);
      }
      const data = JSON.parse(bodyText) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = data.choices?.[0]?.message?.content?.trim() || 'Empty Llama response.';
      return {
        provider: 'llama',
        model: llamaModel,
        output: text,
        latencyMs: Date.now() - start,
        liveApiUsed: true,
      };
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : String(err);
      return {
        provider: 'llama',
        model: llamaModel,
        output: `[Llama Adapter (${llamaModel}) — Fallback]: ${reason}`,
        latencyMs: Date.now() - start,
        liveApiUsed: false,
        errorReason: reason,
      };
    }
  }

  return {
    provider: 'llama',
    model: llamaModel,
    output: `[Llama Native Adapter (${llamaModel})]: Configure LLAMA_API_KEY em Configurações → Motor de IA (Sistema) para inferência ao vivo.`,
    latencyMs: Math.max(8, Date.now() - start),
    liveApiUsed: false,
    errorReason: 'missing_api_key',
  };
}

/**
 * Server-Side Multi-LLM Gateway
 * Supports HubAgy (Anthropic / OpenAI, default model `gemini-helium-low`), OpenRouter,
 * Google Gemini (@google/genai), and Meta Llama endpoints.
 * Strictly executed on the server; API keys are AES-256-GCM encrypted at rest and never exposed to browsers.
 */
export async function executeLlmPrompt(params: {
  provider?: LLMProviderId | 'auto';
  prompt: string;
  systemInstruction?: string;
  messages?: LLMChatMessage[];
  allowFallback?: boolean;
  modelOverride?: string;
  conversationId?: string;
  mode?: 'chat' | 'agent';
}): Promise<LLMExecutionResult> {
  const cfg = dbRepo.getStoredPlatformAiSettings();
  const primaryProvider: LLMProviderId =
    !params.provider || params.provider === 'auto' ? cfg.activeProvider : params.provider;

  const primaryResult = await callSingleProvider({
    provider: primaryProvider,
    prompt: params.prompt,
    systemInstruction: params.systemInstruction,
    messages: params.messages,
    modelOverride: params.modelOverride,
    conversationId: params.conversationId,
    mode: params.mode,
  });

  if (
    !primaryResult.liveApiUsed &&
    params.allowFallback !== false &&
    cfg.fallbackProvider !== 'none' &&
    cfg.fallbackProvider !== primaryProvider
  ) {
    const fbKey = dbRepo.decryptPlatformAiKey(cfg.fallbackProvider);
    if (fbKey) {
      const fbResult = await callSingleProvider({
        provider: cfg.fallbackProvider,
        prompt: params.prompt,
        systemInstruction: params.systemInstruction,
        messages: params.messages,
      });
      if (fbResult.liveApiUsed) {
        return fbResult;
      }
    }
  }

  return primaryResult;
}

/**
 * Fetches live model catalog directly from the configured HubAgy gateway (`GET /v1/models`).
 * Falls back cleanly to RECOMMENDED_AI_MODELS.hubagy if unreachable.
 */
export async function fetchHubagyLiveModels(): Promise<{
  ok: boolean;
  source: 'live' | 'fallback';
  defaultModel: string;
  models: Array<{ id: string; label: string; description?: string; contextWindow?: number; isDefault?: boolean }>;
}> {
  const cfg = dbRepo.getStoredPlatformAiSettings();
  const defaultModel = cfg.hubagy.model || env.HUBAGY_DEFAULT_MODEL || 'gemini-helium-low';
  const apiKey = dbRepo.decryptPlatformAiKey('hubagy') || '';
  try {
    const safeBase = await assertSafeAiProviderBaseUrlLive(
      cfg.hubagy.baseUrl || env.HUBAGY_BASE_URL || 'https://ctrl.hubagy.com/v1'
    );
    const res = await fetch(`${safeBase}/models`, {
      method: 'GET',
      redirect: 'error',
      headers: {
        ...(apiKey ? { 'x-api-key': apiKey, Authorization: `Bearer ${apiKey}` } : {}),
        'User-Agent': 'CRM-Alto-Nivel-AI/1.0',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        data?: Array<{
          id?: string;
          description?: string;
          context_window?: number;
          is_default?: boolean;
        }>;
      };
      if (Array.isArray(data.data) && data.data.length > 0) {
        return {
          ok: true,
          source: 'live',
          defaultModel,
          models: data.data
            .filter((m) => typeof m.id === 'string' && m.id.trim().length > 0)
            .map((m) => ({
              id: m.id!.trim(),
              label: m.is_default ? `${m.id!.trim()} (Padrão HubAgy)` : m.id!.trim(),
              description: m.description,
              contextWindow: m.context_window,
              isDefault: Boolean(m.is_default),
            })),
        };
      }
    }
  } catch {
    // Fallback below
  }
  return {
    ok: true,
    source: 'fallback',
    defaultModel,
    models: RECOMMENDED_AI_MODELS.hubagy.map((m) => ({
      id: m.id,
      label: m.label,
      isDefault: m.id === defaultModel,
    })),
  };
}

/**
 * Tests live connectivity for a specific AI provider using either a draft API key
 * or the saved AES-256-GCM encrypted key / env fallback.
 */
export async function testAiProviderConnection(params: {
  provider: LLMProviderId;
  baseUrl?: string;
  protocol?: AiProviderProtocol;
  model?: string;
  apiKey?: string;
  siteTitle?: string;
}): Promise<AiConnectionTestResult> {
  const start = Date.now();
  const cfg = dbRepo.getStoredPlatformAiSettings();
  const effectiveKey = params.apiKey?.trim() || dbRepo.decryptPlatformAiKey(params.provider) || '';

  if (params.provider === 'hubagy') {
    const model = (params.model || cfg.hubagy.model || 'gemini-helium-low').trim();
    const protocol: AiProviderProtocol = params.protocol || cfg.hubagy.protocol || 'anthropic';
    const baseUrl = (params.baseUrl || cfg.hubagy.baseUrl || 'https://ctrl.hubagy.com/v1').trim();
    if (!effectiveKey) {
      return {
        ok: false,
        provider: 'hubagy',
        model,
        latencyMs: 0,
        models: [],
        message: 'Informe uma chave de API do HubAgy para testar a conexão.',
      };
    }

    try {
      const safeBase = await assertSafeAiProviderBaseUrlLive(baseUrl);
      // 1. Try GET /models first
      try {
        const modelsRes = await fetch(`${safeBase}/models`, {
          method: 'GET',
          redirect: 'error',
          headers: {
            'x-api-key': effectiveKey,
            Authorization: `Bearer ${effectiveKey}`,
            'anthropic-version': '2023-06-01',
            'User-Agent': 'CRM-Alto-Nivel-AI/1.0',
          },
          signal: AbortSignal.timeout(12000),
        });
        if (modelsRes.ok) {
          const data = (await modelsRes.json()) as { data?: Array<{ id?: string }> };
          const models = Array.isArray(data.data)
            ? data.data.map((m) => String(m.id || '')).filter(Boolean).slice(0, 30)
            : [];
          return {
            ok: true,
            provider: 'hubagy',
            model,
            latencyMs: Date.now() - start,
            models,
            message:
              models.length > 0
                ? `Conexão confirmada com HubAgy (${models.length} modelo(s) disponível(is)).`
                : 'Conexão confirmada com HubAgy.',
          };
        }
      } catch {
        // Fallback to lightweight completion ping
      }

      const ping = await callHubagyApi({
        baseUrl: safeBase,
        protocol,
        apiKey: effectiveKey,
        model,
        systemInstruction: 'Responda apenas OK',
        messages: [{ role: 'user', content: 'ping' }],
        temperature: 0,
        maxTokens: 16,
      });
      return {
        ok: true,
        provider: 'hubagy',
        model: ping.modelUsed,
        latencyMs: Date.now() - start,
        models: [ping.modelUsed],
        message: `Conexão HubAgy validada no modelo ${ping.modelUsed} (${Date.now() - start} ms).`,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: 'hubagy',
        model,
        latencyMs: Date.now() - start,
        models: [],
        message: err instanceof Error ? err.message : 'Falha ao conectar no HubAgy.',
      };
    }
  }

  if (params.provider === 'openrouter') {
    const model = (params.model || cfg.openrouter.model || 'meta-llama/llama-3.3-70b-instruct').trim();
    const baseUrl = (params.baseUrl || cfg.openrouter.baseUrl || 'https://openrouter.ai/api/v1').trim();
    if (!effectiveKey) {
      return {
        ok: false,
        provider: 'openrouter',
        model,
        latencyMs: 0,
        models: [],
        message: 'Informe uma chave de API do OpenRouter para testar a conexão.',
      };
    }
    try {
      const safeBase = await assertSafeAiProviderBaseUrlLive(baseUrl);
      const ping = await callOpenRouterApi({
        baseUrl: safeBase,
        apiKey: effectiveKey,
        model,
        siteTitle: params.siteTitle || cfg.openrouter.siteTitle,
        systemInstruction: 'Reply with OK only.',
        messages: [{ role: 'user', content: 'ping' }],
        temperature: 0,
        maxTokens: 16,
      });
      return {
        ok: true,
        provider: 'openrouter',
        model: ping.modelUsed,
        latencyMs: Date.now() - start,
        models: [ping.modelUsed],
        message: `Conexão OpenRouter validada no modelo ${ping.modelUsed} (${Date.now() - start} ms).`,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: 'openrouter',
        model,
        latencyMs: Date.now() - start,
        models: [],
        message: err instanceof Error ? err.message : 'Falha ao conectar no OpenRouter.',
      };
    }
  }

  if (params.provider === 'gemini') {
    const model = (params.model || cfg.gemini.model || 'gemini-3.8-flash').trim();
    if (!effectiveKey) {
      return {
        ok: false,
        provider: 'gemini',
        model,
        latencyMs: 0,
        models: [],
        message: 'Informe uma chave de API do Google Gemini para testar.',
      };
    }
    try {
      const ai = new GoogleGenAI({ apiKey: effectiveKey });
      await ai.models.generateContent({ model, contents: 'Reply with OK' });
      return {
        ok: true,
        provider: 'gemini',
        model,
        latencyMs: Date.now() - start,
        models: [model],
        message: `Conexão Google Gemini validada no modelo ${model} (${Date.now() - start} ms).`,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: 'gemini',
        model,
        latencyMs: Date.now() - start,
        models: [],
        message: err instanceof Error ? err.message : 'Falha ao conectar no Google Gemini.',
      };
    }
  }

  // Llama
  const model = (params.model || cfg.llama.model || 'llama-3.3-70b-versatile').trim();
  const baseUrl = (params.baseUrl || cfg.llama.baseUrl || 'https://api.groq.com/openai/v1').trim();
  if (!effectiveKey) {
    return {
      ok: false,
      provider: 'llama',
      model,
      latencyMs: 0,
      models: [],
      message: 'Informe uma chave de API Llama/Groq para testar.',
    };
  }
  try {
    const safeBase = await assertSafeAiProviderBaseUrlLive(baseUrl);
    const res = await fetch(`${safeBase}/chat/completions`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${effectiveKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 16,
        messages: [{ role: 'user', content: 'Reply OK' }],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 180)}`);
    }
    return {
      ok: true,
      provider: 'llama',
      model,
      latencyMs: Date.now() - start,
      models: [model],
      message: `Conexão Llama validada no modelo ${model} (${Date.now() - start} ms).`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      provider: 'llama',
      model,
      latencyMs: Date.now() - start,
      models: [],
      message: err instanceof Error ? err.message : 'Falha ao conectar no endpoint Llama.',
    };
  }
}
