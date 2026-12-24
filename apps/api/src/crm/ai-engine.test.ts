import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { dbRepo } from '../db/repository';
import {
  RECOMMENDED_AI_MODELS,
  assertSafeAiProviderBaseUrl,
  executeLlmPrompt,
  testAiProviderConnection,
} from '../services/llm-gateway';

const originalFetch = globalThis.fetch;

describe('System AI Engine — HubAgy (default gemini-helium-low, editable) & OpenRouter', () => {
  beforeEach(() => {
    dbRepo.updatePlatformAiSettings(
      {
        activeProvider: 'hubagy',
        fallbackProvider: 'openrouter',
        allowUserProviderOverride: true,
        hubagy: {
          enabled: true,
          baseUrl: 'https://ctrl.hubagy.com/v1',
          protocol: 'anthropic',
          model: 'gemini-helium-low',
          temperature: 0.4,
          maxTokens: 1200,
          apiKey: '',
        },
        openrouter: {
          enabled: true,
          baseUrl: 'https://openrouter.ai/api/v1',
          model: 'meta-llama/llama-3.3-70b-instruct',
          siteTitle: 'CRM Alto Nivel',
          temperature: 0.4,
          maxTokens: 1200,
          apiKey: '',
        },
        gemini: {
          enabled: false,
          model: 'gemini-3.8-flash',
          apiKey: '',
        },
        llama: {
          enabled: false,
          model: 'llama-3.3-70b-versatile',
          apiKey: '',
        },
      },
      'test-suite@local'
    );
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('defaults HubAgy to gemini-helium-low, keeps it editable, and encrypts API keys at rest', () => {
    const initial = dbRepo.getSafePlatformAiSettings();
    assert.equal(initial.activeProvider, 'hubagy');
    assert.equal(initial.fallbackProvider, 'openrouter');
    assert.equal(initial.hubagy.model, 'gemini-helium-low');
    assert.equal(RECOMMENDED_AI_MODELS.hubagy[0].id, 'gemini-helium-low');

    const rawSecret = 'sk-hubagy-super-secret-token-987654';
    const orSecret = 'sk-or-v1-openrouter-secret-123456';

    const updated = dbRepo.updatePlatformAiSettings(
      {
        hubagy: {
          model: 'gemini-helium-high',
          apiKey: rawSecret,
        },
        openrouter: {
          model: 'google/gemini-2.5-flash',
          apiKey: orSecret,
        },
      },
      'admin@test.local'
    );

    assert.equal(updated.hubagy.model, 'gemini-helium-high');
    assert.equal(updated.hubagy.hasApiKey, true);
    assert.equal(updated.hubagy.effectiveKeySource, 'admin');
    assert.ok(!JSON.stringify(updated).includes(rawSecret), 'Raw HubAgy key must never leak');
    assert.ok(!JSON.stringify(updated).includes(orSecret), 'Raw OpenRouter key must never leak');

    const stored = dbRepo.getStoredPlatformAiSettings();
    assert.ok(stored.hubagy.apiKeyEnc, 'HubAgy key must be encrypted at rest');
    assert.notEqual(stored.hubagy.apiKeyEnc, rawSecret);
    assert.equal(dbRepo.decryptPlatformAiKey('hubagy'), rawSecret);
    assert.equal(dbRepo.decryptPlatformAiKey('openrouter'), orSecret);

    const publicSummary = dbRepo.getPublicAiEngineSummary();
    assert.equal(publicSummary.activeProvider, 'hubagy');
    const hubagySummary = publicSummary.providers.find((p) => p.id === 'hubagy');
    assert.equal(hubagySummary?.model, 'gemini-helium-high');
    assert.equal(hubagySummary?.configured, true);
    assert.ok(!JSON.stringify(publicSummary).includes(rawSecret));
  });

  it('blocks private/internal SSRF base URLs and non-HTTPS remote URLs', () => {
    assert.equal(
      assertSafeAiProviderBaseUrl('https://ctrl.hubagy.com/v1/'),
      'https://ctrl.hubagy.com/v1'
    );
    assert.throws(() => assertSafeAiProviderBaseUrl('http://169.254.169.254/latest/meta-data'));
    assert.throws(() => assertSafeAiProviderBaseUrl('https://10.0.0.5/v1'));
    assert.throws(() => assertSafeAiProviderBaseUrl('https://192.168.1.10/v1'));
    assert.throws(() => assertSafeAiProviderBaseUrl('http://ctrl.hubagy.com/v1'));
  });

  it('calls HubAgy via Anthropic protocol with gemini-helium-low by default', async () => {
    dbRepo.updatePlatformAiSettings(
      {
        hubagy: {
          apiKey: 'sk-hubagy-live-key',
          protocol: 'anthropic',
          model: 'gemini-helium-low',
        },
      },
      'admin@test.local'
    );

    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      capturedHeaders = (init?.headers as Record<string, string>) || {};
      capturedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'Resposta ao vivo via HubAgy gemini-helium-low!' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const result = await executeLlmPrompt({
      prompt: 'Como criar um funil de vendas?',
      systemInstruction: 'Responda em pt-BR.',
    });

    assert.equal(result.liveApiUsed, true);
    assert.equal(result.provider, 'hubagy');
    assert.equal(result.model, 'gemini-helium-low');
    assert.equal(result.output, 'Resposta ao vivo via HubAgy gemini-helium-low!');
    assert.equal(capturedUrl, 'https://ctrl.hubagy.com/v1/messages');
    assert.equal(capturedHeaders['x-api-key'], 'sk-hubagy-live-key');
    assert.equal(capturedHeaders['anthropic-version'], '2023-06-01');
    assert.equal(capturedBody.model, 'gemini-helium-low');
  });

  it('falls back automatically from HubAgy to OpenRouter when HubAgy returns HTTP error', async () => {
    dbRepo.updatePlatformAiSettings(
      {
        activeProvider: 'hubagy',
        fallbackProvider: 'openrouter',
        hubagy: {
          apiKey: 'sk-hubagy-failing',
          model: 'gemini-helium-low',
        },
        openrouter: {
          apiKey: 'sk-or-v1-fallback-key',
          model: 'google/gemini-2.5-flash',
          siteTitle: 'CRM Alto Nivel Test',
        },
      },
      'admin@test.local'
    );

    const calledUrls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calledUrls.push(url);
      if (url.includes('ctrl.hubagy.com')) {
        return new Response('Rate limited', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Fallback OpenRouter funcionou!' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const result = await executeLlmPrompt({
      prompt: 'Teste de fallback automático',
    });

    assert.equal(calledUrls.length, 2);
    assert.ok(calledUrls[0].includes('ctrl.hubagy.com'));
    assert.ok(calledUrls[1].includes('openrouter.ai/api/v1/chat/completions'));
    assert.equal(result.liveApiUsed, true);
    assert.equal(result.provider, 'openrouter');
    assert.equal(result.model, 'google/gemini-2.5-flash');
    assert.equal(result.output, 'Fallback OpenRouter funcionou!');
  });

  it('tests HubAgy OpenAI-compatible protocol and custom model override via testAiProviderConnection', async () => {
    const calledUrls: string[] = [];
    let capturedBody: Record<string, unknown> = {};
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calledUrls.push(url);
      if (url.endsWith('/models')) {
        return new Response('Not supported', { status: 404 });
      }
      capturedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'OK' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const testResult = await testAiProviderConnection({
      provider: 'hubagy',
      protocol: 'openai',
      baseUrl: 'https://ctrl.hubagy.com/v1',
      model: 'claude-sonnet-4-5',
      apiKey: 'sk-hubagy-openai-test',
    });

    assert.equal(testResult.ok, true);
    assert.equal(testResult.provider, 'hubagy');
    assert.equal(testResult.model, 'claude-sonnet-4-5');
    assert.ok(calledUrls.some((u) => u.endsWith('/chat/completions')));
    assert.equal(capturedBody.model, 'claude-sonnet-4-5');
  });
});
