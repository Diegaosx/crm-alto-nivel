import crypto from 'node:crypto';
import {
  Locale,
  TurboStaticEventType,
} from '@kore-base/shared';
import { env } from '../config/env';

export const ALL_TURBO_STATIC_EVENTS: TurboStaticEventType[] = [
  'form.submitted',
  'survey.submitted',
  'quiz.submitted',
  'webinar.registered',
  'chat.thread_message',
  'page.analytics_event',
  'qr.scanned',
  'checkout.step1_captured',
  'checkout.order_requested',
  'upsell.accepted',
  'site.published',
  'domain.verified',
];

const VALID_TURBO_EVENT_SET = new Set<string>(ALL_TURBO_STATIC_EVENTS);

type FetchLike = typeof fetch;
let fetchOverrideForTest: FetchLike | null = null;

export function setTurboStaticFetchOverrideForTest(fn: FetchLike | null): void {
  fetchOverrideForTest = fn;
}

function getFetchImpl(): FetchLike {
  return fetchOverrideForTest ?? fetch;
}

export class TurboStaticBridgeError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 502,
    public readonly code: string = 'TURBO_STATIC_ERROR'
  ) {
    super(message);
    this.name = 'TurboStaticBridgeError';
  }
}

// ============================================================================
// HMAC-SHA256 CONTRACT (MATCHES Diegaosx/Turbo-Static crmBridgeService.ts)
// Header format: X-Turbo-Signature: sha256=<hex> over `${timestamp}.${rawBody}`
// ============================================================================

export function signTurboStaticWebhookPayload(
  secret: string,
  timestamp: string,
  rawBody: string | Buffer
): string {
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const mac = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${bodyStr}`, 'utf8')
    .digest('hex');
  return `sha256=${mac}`;
}

export function verifyTurboStaticWebhookSignature(params: {
  secret: string;
  timestamp: string;
  rawBody: string | Buffer;
  signature: string;
  maxSkewSeconds?: number;
  nowMs?: number;
}): { ok: boolean; reason?: string } {
  const {
    secret,
    timestamp,
    rawBody,
    signature,
    maxSkewSeconds = 300,
    nowMs = Date.now(),
  } = params;

  if (!secret || !timestamp || !signature) {
    return { ok: false, reason: 'missing_signature_parameters' };
  }

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) {
    return { ok: false, reason: 'invalid_timestamp' };
  }

  const tsMs = tsNum < 1e12 ? tsNum * 1000 : tsNum;
  if (Math.abs(nowMs - tsMs) > maxSkewSeconds * 1000) {
    return { ok: false, reason: 'timestamp_expired' };
  }

  const expected = signTurboStaticWebhookPayload(secret, timestamp, rawBody);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signature.trim(), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { ok: false, reason: 'signature_mismatch' };
  }

  return { ok: true };
}

export function isKnownTurboStaticEvent(value: unknown): value is TurboStaticEventType {
  return typeof value === 'string' && VALID_TURBO_EVENT_SET.has(value);
}

// ============================================================================
// CONTROL PLANE HTTP CLIENT
// ============================================================================

export interface TurboStaticBridgeConfig {
  baseUrl?: string;
  controlKey?: string;
  timeoutMs?: number;
}

export interface EmbedSsoSessionInput {
  locationId: string;
  userEmail?: string;
  locale?: Locale;
  targetView?: string;
  parentOrigin?: string;
  ttlSeconds?: number;
  hideChrome?: boolean;
}

export interface ProvisionOnboardingSitesInput {
  locationId: string;
  industry: string;
  locale?: Locale;
  ownerEmail?: string;
  ownerName?: string;
  agencyId?: string | null;
}

export interface BrandBoardSyncInput {
  brand_name?: string;
  primary_color?: string;
  secondary_color?: string;
  accent_color?: string;
  font_heading?: string;
  font_body?: string;
  logo_url?: string | null;
  favicon_url?: string | null;
}

export interface CatalogSyncInput {
  products?: Record<string, unknown>[];
  coupons?: Record<string, unknown>[];
  shipping_profiles?: Record<string, unknown>[];
}

export class TurboStaticBridgeClient {
  private readonly baseUrl: string;
  private readonly controlKey: string;
  private readonly timeoutMs: number;

  constructor(cfg: TurboStaticBridgeConfig = {}) {
    this.baseUrl = (cfg.baseUrl ?? env.TURBO_STATIC_BASE_URL).replace(/\/+$/, '');
    this.controlKey = cfg.controlKey ?? env.TURBO_STATIC_CONTROL_KEY;
    this.timeoutMs = cfg.timeoutMs ?? env.TURBO_STATIC_TIMEOUT_MS;
  }

  public isConfigured(): boolean {
    return Boolean(this.baseUrl && this.controlKey);
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    apiPath: string,
    body?: unknown
  ): Promise<T> {
    if (!this.controlKey && !fetchOverrideForTest) {
      throw new TurboStaticBridgeError(
        'TURBO_STATIC_CONTROL_KEY is not configured',
        503,
        'BRIDGE_NOT_CONFIGURED'
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const url = `${this.baseUrl}${apiPath}`;

    try {
      const resp = await getFetchImpl()(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Control-Key': this.controlKey || 'test-control-key',
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });

      const text = await resp.text();
      let json: unknown = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = { raw: text };
      }

      if (!resp.ok) {
        const message =
          json && typeof json === 'object' && 'error' in json && typeof (json as { error?: unknown }).error === 'string'
            ? (json as { error: string }).error
            : `Turbo-Static HTTP ${resp.status}`;
        throw new TurboStaticBridgeError(message, resp.status, 'BRIDGE_HTTP_ERROR');
      }

      return json as T;
    } catch (err) {
      if (err instanceof TurboStaticBridgeError) throw err;
      throw new TurboStaticBridgeError(
        err instanceof Error ? err.message : 'Turbo-Static request failed',
        502,
        'BRIDGE_NETWORK_ERROR'
      );
    } finally {
      clearTimeout(timer);
    }
  }

  public async healthCheck(): Promise<{ status: string; [key: string]: unknown }> {
    return this.request('GET', '/api/control/health');
  }

  public async provisionOnboardingSites(
    input: ProvisionOnboardingSitesInput
  ): Promise<Record<string, unknown>> {
    return this.request('POST', '/api/control/onboarding/provision-sites', {
      location_id: input.locationId,
      industry: input.industry,
      locale: input.locale ?? 'pt-BR',
      owner_email: input.ownerEmail,
      owner_name: input.ownerName,
      agency_id: input.agencyId ?? null,
    });
  }

  public async listTemplates(params: {
    type?: string;
    category?: string;
    locale?: Locale;
    search?: string;
  } = {}): Promise<Record<string, unknown>> {
    const qs = new URLSearchParams();
    if (params.type) qs.set('type', params.type);
    if (params.category) qs.set('category', params.category);
    if (params.locale) qs.set('locale', params.locale);
    if (params.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request('GET', `/api/control/templates${suffix}`);
  }

  public async getTemplate(templateId: string): Promise<Record<string, unknown>> {
    return this.request('GET', `/api/control/templates/${encodeURIComponent(templateId)}`);
  }

  public async createTemplate(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request('POST', '/api/control/templates', payload);
  }

  public async cloneTemplateToLocation(
    templateId: string,
    locationId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<Record<string, unknown>> {
    return this.request('POST', `/api/control/templates/${encodeURIComponent(templateId)}/clone`, {
      ...overrides,
      location_id: locationId,
    });
  }

  public async listFunnels(locationId: string): Promise<Record<string, unknown>> {
    return this.request(
      'GET',
      `/api/control/locations/${encodeURIComponent(locationId)}/funnels`
    );
  }

  public async createFunnel(
    locationId: string,
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/control/locations/${encodeURIComponent(locationId)}/funnels`,
      payload
    );
  }

  public async listSurveys(locationId: string): Promise<Record<string, unknown>> {
    return this.request(
      'GET',
      `/api/control/locations/${encodeURIComponent(locationId)}/surveys`
    );
  }

  public async listQrCodes(locationId: string): Promise<Record<string, unknown>> {
    return this.request(
      'GET',
      `/api/control/locations/${encodeURIComponent(locationId)}/qrcodes`
    );
  }

  public async listWebinars(locationId: string): Promise<Record<string, unknown>> {
    return this.request(
      'GET',
      `/api/control/locations/${encodeURIComponent(locationId)}/webinars`
    );
  }

  public async listOrders(locationId: string): Promise<Record<string, unknown>> {
    return this.request(
      'GET',
      `/api/control/locations/${encodeURIComponent(locationId)}/orders`
    );
  }

  public async createEmbedSsoSession(
    siteId: string,
    input: EmbedSsoSessionInput
  ): Promise<{ token: string; redirect_url: string; expires_at?: number }> {
    const ttl = Math.min(Math.max(input.ttlSeconds ?? 60, 30), 300);
    return this.request('POST', `/api/control/sites/${encodeURIComponent(siteId)}/sso`, {
      embed: 'crm',
      hide_chrome: input.hideChrome ?? true,
      ttl_seconds: ttl,
      location_id: input.locationId,
      ...(input.userEmail ? { user_email: input.userEmail } : {}),
      ...(input.locale ? { locale: input.locale } : {}),
      ...(input.targetView ? { target_view: input.targetView } : {}),
      ...(input.parentOrigin ? { parent_origin: input.parentOrigin } : {}),
    });
  }

  public async syncBrandBoard(
    locationId: string,
    brandBoard: BrandBoardSyncInput
  ): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/control/locations/${encodeURIComponent(locationId)}/brand-board`,
      brandBoard
    );
  }

  public async syncCustomValues(
    locationId: string,
    customValues: Record<string, string>
  ): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/control/locations/${encodeURIComponent(locationId)}/custom-values`,
      { values: customValues }
    );
  }

  public async syncReviewsFeed(
    locationId: string,
    reviews: Record<string, unknown>[]
  ): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/control/locations/${encodeURIComponent(locationId)}/reviews-feed`,
      { reviews }
    );
  }

  public async syncCommerceCatalog(
    locationId: string,
    payload: CatalogSyncInput
  ): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/control/locations/${encodeURIComponent(locationId)}/catalog-sync`,
      payload
    );
  }

  public async configureCrmBridge(
    locationId: string,
    config: {
      webhookUrl: string;
      secret: string;
      enabled?: boolean;
      events?: TurboStaticEventType[];
    }
  ): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/control/locations/${encodeURIComponent(locationId)}/crm-bridge`,
      {
        webhook_url: config.webhookUrl,
        secret: config.secret,
        enabled: config.enabled ?? true,
        events: config.events ?? ALL_TURBO_STATIC_EVENTS,
      }
    );
  }

  public async exportLocationSnapshot(locationId: string): Promise<Record<string, unknown>> {
    return this.request(
      'GET',
      `/api/control/locations/${encodeURIComponent(locationId)}/snapshot-export`
    );
  }

  public async importLocationSnapshot(
    locationId: string,
    snapshot: Record<string, unknown>,
    options: { ownerEmail?: string; ownerName?: string; verifyChecksum?: boolean } = {}
  ): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/control/locations/${encodeURIComponent(locationId)}/snapshot-import`,
      {
        snapshot,
        owner_email: options.ownerEmail,
        owner_name: options.ownerName,
        verify_checksum: options.verifyChecksum ?? true,
      }
    );
  }
}

export const turboStaticBridge = new TurboStaticBridgeClient();
