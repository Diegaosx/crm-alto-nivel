import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express, { NextFunction, Response } from 'express';
import { AddressInfo } from 'node:net';
import { UserRole } from '@kore-base/shared';
import { env, parseTrustProxy } from '../config/env';
import { crmStore } from '../db/crm-store';
import { crmS05Store } from '../db/crm-s05-store';
import { crmS09Store } from '../db/crm-s09-store';
import { crmS12Store } from '../db/crm-s12-store';
import {
  RateLimiter,
  RedisBackingClient,
  ReplayGuard,
  signJwt,
  verifyJwt,
} from '../security/crypto-shield';
import { CrmAuthenticatedRequest } from '../security/crm-rbac';
import {
  authIdentityLimiter,
  buildAuthIdentityKey,
  classifyApiRouteLayer,
  clearAllRateLimitLayers,
  createAiGuardMiddleware,
  createCredentialRateLimitMiddleware,
  createResourceRateLimitMiddleware,
} from '../security/rate-limit-layers';
import { createPublicBookingRouter, createCrmS05Router } from '../routes/crm-s05';
import { createCrmS09Router } from '../routes/crm-s09';
import { createCrmS12Router } from '../routes/crm-s12';
import { createCrmOnboardingRouter } from '../routes/crm-onboarding';
import {
  clearReadNotificationsForTest,
  getReadNotificationUsersCount,
  setReadNotificationsForUser,
} from '../routes/crm-shell';

function makeAuthMiddleware() {
  return (req: CrmAuthenticatedRequest, res: Response, next: NextFunction) => {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const claims = verifyJwt(token, env.JWT_SECRET);
    if (!claims) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    req.auth = claims;
    next();
  };
}

function makeToken(sub: string, email: string, role: UserRole) {
  return signJwt({ sub, email, role }, env.JWT_SECRET, 3600);
}

/** In-memory fake Redis implementing the subset used by RateLimiter & ReplayGuard. */
class MockRedisClient implements RedisBackingClient {
  private store = new Map<string, { value: string; expiresAt: number | null }>();
  public failNext = false;

  private getEntry(key: string) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async incr(key: string): Promise<number> {
    if (this.failNext) throw new Error('Simulated Redis outage');
    const existing = this.getEntry(key);
    const next = existing ? Number(existing.value) + 1 : 1;
    this.store.set(key, { value: String(next), expiresAt: existing?.expiresAt ?? null });
    return next;
  }

  async pexpire(key: string, milliseconds: number): Promise<number> {
    if (this.failNext) throw new Error('Simulated Redis outage');
    const existing = this.getEntry(key);
    if (!existing) return 0;
    existing.expiresAt = Date.now() + milliseconds;
    return 1;
  }

  async pttl(key: string): Promise<number> {
    if (this.failNext) throw new Error('Simulated Redis outage');
    const existing = this.getEntry(key);
    if (!existing) return -2;
    if (existing.expiresAt === null) return -1;
    return Math.max(1, existing.expiresAt - Date.now());
  }

  async del(...keys: string[]): Promise<number> {
    if (this.failNext) throw new Error('Simulated Redis outage');
    let count = 0;
    for (const k of keys) {
      if (this.store.delete(k)) count += 1;
    }
    return count;
  }

  async set(
    key: string,
    value: string,
    pxToken: 'PX',
    milliseconds: number,
    nxToken: 'NX'
  ): Promise<'OK' | null> {
    if (this.failNext) throw new Error('Simulated Redis outage');
    assert.equal(pxToken, 'PX');
    assert.equal(nxToken, 'NX');
    if (this.getEntry(key)) return null;
    this.store.set(key, { value, expiresAt: Date.now() + milliseconds });
    return 'OK';
  }
}

describe('SEC-05: Layered Rate Limiting, Redis Support, Anti-Lockout DoS & Public/AI Abuse Hardening', () => {
  beforeEach(() => {
    clearAllRateLimitLayers();
    clearReadNotificationsForTest();
  });

  it('M-01: parseTrustProxy rejects TRUST_PROXY=true in production and accepts numeric hops / CIDR', () => {
    assert.throws(
      () => parseTrustProxy('true', true),
      /TRUST_PROXY="true" is rejected in production/
    );
    assert.equal(parseTrustProxy('true', false), 1);
    assert.equal(parseTrustProxy('1', true), 1);
    assert.equal(parseTrustProxy('2', true), 2);
    assert.equal(parseTrustProxy('loopback', true), 'loopback');
    assert.equal(parseTrustProxy('10.0.0.0/8', true), '10.0.0.0/8');
    assert.equal(parseTrustProxy('false', true), false);
    assert.equal(parseTrustProxy(undefined, true), false);
  });

  it('M-01: RateLimiter resists FIFO key-flood eviction and fails closed when 100% saturated', () => {
    const limiter = new RateLimiter(60_000, 2, 3);
    const now = 1_700_000_000_000;

    // Attacker hits rate limit (2 allowed, 3rd blocked)
    assert.equal(limiter.consume('attacker', now).allowed, true);
    assert.equal(limiter.consume('attacker', now + 10).allowed, true);
    assert.equal(limiter.consume('attacker', now + 20).allowed, false);

    // Flood with brand-new single-hit keys beyond maxKeys=3
    assert.equal(limiter.consume('flood-1', now + 30).allowed, true);
    assert.equal(limiter.consume('flood-2', now + 40).allowed, true);
    assert.equal(limiter.consume('flood-3', now + 50).allowed, true);
    assert.equal(limiter.consume('flood-4', now + 60).allowed, true);

    // Attacker MUST STILL be throttled (never evicted by FIFO flood!)
    assert.equal(limiter.consume('attacker', now + 70).allowed, false);

    // Now saturate ALL 3 slots in the limiter
    assert.equal(limiter.consume('flood-3', now + 80).allowed, true);
    assert.equal(limiter.consume('flood-4', now + 90).allowed, true);
    assert.equal(limiter.consume('flood-3', now + 100).allowed, false);
    assert.equal(limiter.consume('flood-4', now + 110).allowed, false);

    // When 100% of tracked keys are actively throttled, new key fails closed rather than clearing attackers
    assert.equal(limiter.consume('new-key-when-saturated', now + 120).allowed, false);
    assert.equal(limiter.consume('attacker', now + 130).allowed, false);
  });

  it('M-01: RateLimiter and ReplayGuard support shared Redis backend with transparent in-memory fallback', async () => {
    const mockRedis = new MockRedisClient();
    const rlNodeA = new RateLimiter(60_000, 2, 100, {
      getClient: () => mockRedis,
      prefix: 'test:rl',
    });
    const rlNodeB = new RateLimiter(60_000, 2, 100, {
      getClient: () => mockRedis,
      prefix: 'test:rl',
    });

    // Distributed counter across two separate API instances
    const r1 = await rlNodeA.consumeAsync('ip:1.2.3.4');
    const r2 = await rlNodeB.consumeAsync('ip:1.2.3.4');
    const r3 = await rlNodeA.consumeAsync('ip:1.2.3.4');
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);
    assert.equal(r3.allowed, false);
    assert.ok(r3.retryAfterSeconds >= 1);

    await rlNodeA.resetAsync('ip:1.2.3.4');
    const afterReset = await rlNodeB.consumeAsync('ip:1.2.3.4');
    assert.equal(afterReset.allowed, true);

    // Simulate Redis failure -> transparent in-memory fallback without throwing
    mockRedis.failNext = true;
    const fallback1 = await rlNodeA.consumeAsync('ip:fallback');
    assert.equal(fallback1.allowed, true);
    mockRedis.failNext = false;

    // ReplayGuard across two nodes sharing Redis
    const rgNodeA = new ReplayGuard(60_000, 100, {
      getClient: () => mockRedis,
      prefix: 'test:replay',
    });
    const rgNodeB = new ReplayGuard(60_000, 100, {
      getClient: () => mockRedis,
      prefix: 'test:replay',
    });
    assert.equal(await rgNodeA.checkAndRememberAsync('wh:evt_123'), true);
    assert.equal(await rgNodeB.checkAndRememberAsync('wh:evt_123'), false);

    // Fallback on Redis error
    mockRedis.failNext = true;
    assert.equal(await rgNodeA.checkAndRememberAsync('wh:evt_fallback'), true);
    assert.equal(await rgNodeA.checkAndRememberAsync('wh:evt_fallback'), false);
  });

  it('M-01: authIdentityLimiter combines (ip + email) to prevent targeted account lockout DoS', async () => {
    const attackerIp = '198.51.100.44';
    const victimIp = '203.0.113.99';
    const victimEmail = 'ceo@acme.com';

    const attackerKey = buildAuthIdentityKey('login', attackerIp, victimEmail);
    const victimKey = buildAuthIdentityKey('login', victimIp, victimEmail);
    assert.notEqual(attackerKey, victimKey);

    for (let i = 0; i < env.AUTH_IDENTITY_MAX_ATTEMPTS; i++) {
      assert.equal((await authIdentityLimiter.consumeAsync(attackerKey)).allowed, true);
    }
    // Attacker IP is now blocked for that email
    assert.equal((await authIdentityLimiter.consumeAsync(attackerKey)).allowed, false);

    // Legitimate user from another IP MUST NOT be locked out
    const legitCheck = await authIdentityLimiter.consumeAsync(victimKey);
    assert.equal(legitCheck.allowed, true);
  });

  it('H-09: classifyApiRouteLayer isolates webhooks, strict public routes, auth, uploads, and exports', () => {
    assert.equal(classifyApiRouteLayer('/webhooks/ingest').layer, 'webhook');
    assert.equal(classifyApiRouteLayer('/v1/webhooks/turbo-static').layer, 'webhook');
    assert.equal(classifyApiRouteLayer('/public/pay/webhook/confirm').layer, 'webhook');

    for (const pubPath of [
      '/public/booking/sales-call',
      '/public/pay/invoice/tok_1',
      '/public/verify/certificate/cert_1',
      '/public/wf/tok_wf_1',
      '/public/t/short1',
      '/public/q/qr1',
      '/public/audit/slug1',
      '/public/video-testimonial/vid1',
    ]) {
      const classified = classifyApiRouteLayer(pubPath);
      assert.equal(classified.layer, 'public_strict', `Expected public_strict for ${pubPath}`);
    }

    assert.equal(classifyApiRouteLayer('/auth/login').layer, 'auth');
    assert.equal(classifyApiRouteLayer('/v1/auth/impersonate').layer, 'auth');
    assert.equal(classifyApiRouteLayer('/storage/upload').layer, 'upload');
    assert.equal(classifyApiRouteLayer('/v1/locations/loc_1/media-storage/upload').layer, 'upload');
    assert.equal(classifyApiRouteLayer('/v1/locations/loc_1/contacts-export').layer, 'export');
    assert.equal(classifyApiRouteLayer('/v1/locations/loc_1/opportunities-export').layer, 'export');
    assert.equal(classifyApiRouteLayer('/v1/locations/loc_1/appointments-export').layer, 'export');
    assert.equal(classifyApiRouteLayer('/v1/locations/loc_1/payments/invoices/export').layer, 'export');
    assert.equal(classifyApiRouteLayer('/v1/locations/loc_1/sites/qr-codes/export.csv').layer, 'export');
    assert.equal(classifyApiRouteLayer('/v1/agencies/ag_1/settings/audit-logs/export.csv').layer, 'export');
    assert.equal(classifyApiRouteLayer('/v1/locations/loc_1/contacts').layer, 'global');
  });

  it('H-09: Public booking validates date/HH:mm/NaN, rejects unavailable/double-booked slots, and enforces rate limit', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/public/booking', createPublicBookingRouter());

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      const agency = crmStore.createAgency({ name: 'Sec05 Cal Agency', ownerUserId: 'usr_sec05_cal' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_sec05_cal',
        friendlyName: 'Sec05 Cal Loc',
      });
      const cal = crmS05Store.listCalendars(loc.id)[0];
      assert.ok(cal);

      // 1. Invalid date on GET
      const badDateGet = await fetch(`${baseUrl}/api/public/booking/${cal.slug}?date=2027-02-31`);
      assert.equal(badDateGet.status, 400);

      // 2. Invalid HH:mm (25:99 -> would cause NaN Date.parse) on POST
      const badSlotPost = await fetch(`${baseUrl}/api/public/booking/${cal.slug}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: '2027-03-10',
          slot: '25:99',
          name: 'Bad Time Lead',
          email: 'lead@example.com',
        }),
      });
      assert.equal(badSlotPost.status, 400);

      // 3. Invalid calendar date (2027-02-30) on POST
      const badCalDatePost = await fetch(`${baseUrl}/api/public/booking/${cal.slug}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: '2027-02-30',
          slot: '10:00',
          name: 'Bad Date Lead',
          email: 'lead@example.com',
        }),
      });
      assert.equal(badCalDatePost.status, 400);

      // 4. Slot outside calendar availability (e.g. 03:00) -> 409 SLOT_UNAVAILABLE
      const outOfHoursPost = await fetch(`${baseUrl}/api/public/booking/${cal.slug}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: '2027-03-10',
          slot: '03:00',
          name: 'Night Owl',
          email: 'night@example.com',
        }),
      });
      assert.equal(outOfHoursPost.status, 409);

      // 5. Fetch real available slots, book first slot (201), then attempt double-booking (409)
      const slotsRes = await fetch(`${baseUrl}/api/public/booking/${cal.slug}?date=2027-03-10`);
      assert.equal(slotsRes.status, 200);
      const { slots } = (await slotsRes.json()) as { slots: string[] };
      assert.ok(slots.length > 0);

      const firstBook = await fetch(`${baseUrl}/api/public/booking/${cal.slug}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: '2027-03-10',
          slot: slots[0],
          name: 'Valid Lead',
          email: 'valid@example.com',
        }),
      });
      assert.equal(firstBook.status, 201);

      const doubleBook = await fetch(`${baseUrl}/api/public/booking/${cal.slug}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: '2027-03-10',
          slot: slots[0],
          name: 'Second Lead',
          email: 'second@example.com',
        }),
      });
      assert.equal(doubleBook.status, 409);
      const doubleBookBody = (await doubleBook.json()) as { code?: string };
      assert.equal(doubleBookBody.code, 'SLOT_UNAVAILABLE');
    } finally {
      server.close();
    }
  });

  it('H-09: AI endpoints enforce aiSpendingLimitCents (402) and per-user/location AI rate limits (429)', async () => {
    const app = express();
    app.use(express.json());
    const authMw = makeAuthMiddleware();
    app.use('/api/v1', createCrmOnboardingRouter(authMw));
    app.use('/api/v1', createCrmS09Router(authMw));
    app.use('/api/v1', createCrmS12Router(authMw));
    app.use('/api/v1', createCrmS05Router(authMw));
    // Mount an isolated custom-limit AI route to test 429 deterministically
    const tightAiLimiter = new RateLimiter(60_000, 2);
    app.post(
      '/api/test/ai-tight',
      authMw,
      createAiGuardMiddleware({ endpointTag: 'test_ai', estimatedCostCents: 1, limiter: tightAiLimiter }),
      (_req, res) => {
        res.json({ ok: true });
      }
    );

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      const agency = crmStore.createAgency({ name: 'Sec05 AI Agency', ownerUserId: 'usr_sec05_ai' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_sec05_ai',
        friendlyName: 'Sec05 AI Loc',
      });
      crmS09Store.listContentAi(loc.id, {});
      // Set a strict 2-cent monthly AI spending limit
      crmStore.updateWalletSettings(loc.id, { aiSpendingLimitCents: 2, aiPlan: 'pay_per_use' });

      const token = makeToken('usr_sec05_ai', 'sec05ai@example.com', UserRole.CLIENT);
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      // 1. Content AI (1 cent each): first 2 succeed, 3rd hits 402 AI_SPENDING_LIMIT_EXCEEDED
      const c1 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/ai-agents/content/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: 'Write welcome headline', kind: 'text', source: 'email' }),
      });
      assert.equal(c1.status, 201);

      const c2 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/ai-agents/content/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: 'Write followup headline', kind: 'text', source: 'email' }),
      });
      assert.equal(c2.status, 201);

      const c3 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/ai-agents/content/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: 'Should exceed cap', kind: 'text', source: 'email' }),
      });
      assert.equal(c3.status, 402);
      assert.equal(((await c3.json()) as { code?: string }).code, 'AI_SPENDING_LIMIT_EXCEEDED');

      // 2. AI Studio generate also blocked with 402
      const studioRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/ai-studio/projects/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: 'Build funnel', assetType: 'funnel' }),
      });
      assert.equal(studioRes.status, 402);

      // 3. Onboarding chat also blocked with 402
      const onboardRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message: 'Help me set up my pipeline' }),
      });
      assert.equal(onboardRes.status, 402);

      // 4. Agency Ask AI also blocked with 402 when agency primary location cap is exhausted
      const thread = crmS12Store.createAgencyAskAiThread(agency.id, 'Sec05 Test Thread');
      const agencyAiRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/ask-ai/threads/${thread.id}/messages`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ message: 'Summarize agency KPIs' }),
        }
      );
      assert.equal(agencyAiRes.status, 402);

      // 5. Tight AI rate limit enforces 429 + Retry-After
      crmStore.updateWalletSettings(loc.id, { aiPlan: 'unlimited' });
      const rl1 = await fetch(`${baseUrl}/api/test/ai-tight`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ locationId: loc.id }),
      });
      const rl2 = await fetch(`${baseUrl}/api/test/ai-tight`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ locationId: loc.id }),
      });
      const rl3 = await fetch(`${baseUrl}/api/test/ai-tight`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ locationId: loc.id }),
      });
      assert.equal(rl1.status, 200);
      assert.equal(rl2.status, 200);
      assert.equal(rl3.status, 429);
      assert.ok(Number(rl3.headers.get('retry-after')) >= 1);
    } finally {
      server.close();
    }
  });

  it('H-09: Credential and Upload/Export rate limit middlewares enforce 429 + Retry-After', async () => {
    const app = express();
    app.use(express.json());
    const authMw = makeAuthMiddleware();
    const tightCredLimiter = new RateLimiter(60_000, 2);
    const tightExportLimiter = new RateLimiter(60_000, 2);

    app.post(
      '/api/test/credential',
      authMw,
      createCredentialRateLimitMiddleware('test_cred', tightCredLimiter),
      (_req, res) => {
        res.json({ ok: true });
      }
    );
    app.get(
      '/api/test/export',
      authMw,
      createResourceRateLimitMiddleware('export', tightExportLimiter),
      (_req, res) => {
        res.send('col1\nval1');
      }
    );

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      const token = makeToken('usr_sec05_cred', 'cred@example.com', UserRole.ADMIN);
      const headers = { Authorization: `Bearer ${token}` };

      assert.equal((await fetch(`${baseUrl}/api/test/credential`, { method: 'POST', headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/api/test/credential`, { method: 'POST', headers })).status, 200);
      const credBlocked = await fetch(`${baseUrl}/api/test/credential`, { method: 'POST', headers });
      assert.equal(credBlocked.status, 429);
      assert.ok(Number(credBlocked.headers.get('retry-after')) >= 1);

      assert.equal((await fetch(`${baseUrl}/api/test/export`, { headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/api/test/export`, { headers })).status, 200);
      const expBlocked = await fetch(`${baseUrl}/api/test/export`, { headers });
      assert.equal(expBlocked.status, 429);
    } finally {
      server.close();
    }
  });

  it('L-02-MAPS: Bounded memory caps in crm-shell notifications map, apps/web server, and server.ts wiring', () => {
    for (let i = 0; i < 25; i++) {
      setReadNotificationsForUser(`usr_cap_${i}`, ['notif_1'], 10);
    }
    assert.equal(getReadNotificationUsersCount(), 10);

    const webServerPath = path.join(env.MONOREPO_ROOT, 'apps', 'web', 'src', 'server.ts');
    const webServerSrc = fs.readFileSync(webServerPath, 'utf8');
    assert.ok(webServerSrc.includes('MAX_SEEN_REVALIDATION_SIGNATURES'));
    assert.ok(webServerSrc.includes('MAX_ISR_CACHE_PAGES'));

    const apiServerPath = path.join(env.MONOREPO_ROOT, 'apps', 'api', 'src', 'server.ts');
    const apiServerSrc = fs.readFileSync(apiServerPath, 'utf8');
    assert.ok(apiServerSrc.includes('attachRedisToSecurityLayers'));
    assert.ok(apiServerSrc.includes('classifyApiRouteLayer'));
    assert.ok(apiServerSrc.includes('buildAuthIdentityKey'));
    assert.ok(apiServerSrc.includes("createCredentialRateLimitMiddleware('profile_password')"));
    assert.ok(apiServerSrc.includes("createCredentialRateLimitMiddleware('profile_2fa_setup')"));
    assert.ok(apiServerSrc.includes("createCredentialRateLimitMiddleware('profile_2fa_enable')"));
    assert.ok(apiServerSrc.includes("createCredentialRateLimitMiddleware('profile_2fa_disable')"));
    assert.ok(apiServerSrc.includes("createCredentialRateLimitMiddleware('send_verification')"));
    assert.ok(apiServerSrc.includes("createCredentialRateLimitMiddleware('verify_email')"));
    assert.ok(apiServerSrc.includes("createCredentialRateLimitMiddleware('reset_password')"));
    assert.ok(apiServerSrc.includes("createCredentialRateLimitMiddleware('magic_link_verify')"));
    assert.ok(apiServerSrc.includes("endpointTag: 'infra_llm_execute'"));
    assert.ok(apiServerSrc.includes("endpointTag: 'ask_ai_chat'"));
  });
});
