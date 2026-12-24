import test from 'node:test';
import assert from 'node:assert/strict';
import express, { type NextFunction, type Request, type Response as ExpressResponse } from 'express';
import {
  CRM_TRANSLATIONS,
  UserRole,
  getCrmTranslations,
} from '@kore-base/shared';
import {
  ALL_SUB_ACCOUNT_MODULES,
  buildDefaultLocationPermissions,
  crmStore,
} from '../db/crm-store';
import {
  CrmAuthenticatedRequest,
  canAccessLocationModule,
} from '../security/crm-rbac';
import {
  TurboStaticBridgeClient,
  setTurboStaticFetchOverrideForTest,
  signTurboStaticWebhookPayload,
  verifyTurboStaticWebhookSignature,
} from '../services/turbo-static-bridge';
import {
  createCrmFoundationRouter,
  createTurboStaticWebhookRouter,
} from '../routes/crm-foundation';

async function withTestServer(
  app: express.Express,
  fn: (baseUrl: string) => Promise<void>
): Promise<void> {
  const server = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('S01 multi-tenant store: agencies, locations, welcome credit wallet, AI spending limit & snapshot checksum', () => {
  crmStore.resetForTest(false);

  const agencyA = crmStore.createAgency({
    name: 'Agency Alpha',
    ownerUserId: 'usr_alpha_owner',
    planTier: 'saas_pro_497',
  });
  const updatedAgency = crmStore.updateAgency(agencyA.id, {
    stripeConnectSecret: 'sk_test_super_secret_stripe_key',
  });
  assert.equal(updatedAgency?.hasStripeConnect, true);
  assert.equal(
    crmStore.getAgencyStripeConnectSecret(agencyA.id),
    'sk_test_super_secret_stripe_key'
  );

  const locA = crmStore.createLocation({
    agencyId: agencyA.id,
    ownerUserId: 'usr_alpha_owner',
    friendlyName: 'Alpha Clinic',
    platformLocale: 'pt-BR',
  });
  const walletA = crmStore.getOrCreateLocationWallet(locA.id);
  assert.equal(walletA?.balanceCents, 200); // $2.00 welcome credit

  // Top-up and test AI spending limit
  const topup = crmStore.recordWalletTransaction({
    locationId: locA.id,
    type: 'topup',
    amountCents: 2000,
    description: 'Test topup',
  });
  assert.equal(topup.ok, true);
  assert.equal(topup.ok && topup.wallet.balanceCents, 2200);

  crmStore.updateWalletSettings(locA.id, { aiSpendingLimitCents: 500, aiPlan: 'pay_per_use' });
  const aiBlocked = crmStore.recordWalletTransaction({
    locationId: locA.id,
    type: 'ai_usage',
    amountCents: -600,
    description: 'Over limit AI call',
  });
  assert.equal(aiBlocked.ok, false);
  assert.equal(!aiBlocked.ok && aiBlocked.code, 'AI_SPENDING_LIMIT_EXCEEDED');

  const aiAllowed = crmStore.recordWalletTransaction({
    locationId: locA.id,
    type: 'ai_usage',
    amountCents: -300,
    description: 'Within limit AI call',
  });
  assert.equal(aiAllowed.ok, true);
  assert.equal(aiAllowed.ok && aiAllowed.wallet.aiSpentMonthCents, 300);

  // Snapshot SHA-256 verification
  const { snapshot, rawShareToken } = crmStore.createSnapshot({
    agencyId: agencyA.id,
    name: 'Clinic Blueprint',
    assetsManifest: { pipelines: ['Sales'], calendars: ['Discovery Call'] },
    turboStaticManifest: { templates: ['clinic-funnel'] },
    createdByUserId: 'usr_alpha_owner',
    generateShareToken: true,
  });
  assert.equal(Boolean(rawShareToken?.startsWith('oi_')), true);
  assert.equal(crmStore.verifySnapshotChecksum(snapshot), true);

  // Soft-delete hides location from listLocationsByAgency
  assert.equal(crmStore.softDeleteLocation(locA.id), true);
  assert.equal(crmStore.listLocationsByAgency(agencyA.id).length, 0);
  assert.equal(crmStore.listLocationsByAgency(agencyA.id, true).length, 1);
});

test('S01 granular RBAC: 18 modules enforced for ACCOUNT_USER, ACCOUNT_ADMIN and agency roles', () => {
  crmStore.resetForTest(false);
  assert.equal(ALL_SUB_ACCOUNT_MODULES.length, 18);

  const userPerms = buildDefaultLocationPermissions('ACCOUNT_USER');
  assert.equal(userPerms.contacts.read, true);
  assert.equal(userPerms.settings.read, false);
  assert.equal(userPerms.payments.write, false);
  assert.equal(userPerms.contacts.delete, false);

  const agency = crmStore.createAgency({ name: 'RBAC Agency', ownerUserId: 'usr_owner' });
  const loc = crmStore.createLocation({
    agencyId: agency.id,
    ownerUserId: 'usr_owner',
    friendlyName: 'RBAC Location',
  });
  const member = crmStore.upsertLocationMember({
    locationId: loc.id,
    userId: 'usr_agent_1',
    role: 'ACCOUNT_USER',
    onlyAssignedData: true,
  });

  assert.equal(
    canAccessLocationModule({
      actorSystemRole: UserRole.CLIENT,
      agencyMember: null,
      locationMember: member,
      module: 'contacts',
      action: 'write',
    }),
    true
  );
  assert.equal(
    canAccessLocationModule({
      actorSystemRole: UserRole.CLIENT,
      agencyMember: null,
      locationMember: member,
      module: 'settings',
      action: 'read',
    }),
    false
  );
  // Cross-tenant user with no membership denied
  assert.equal(
    canAccessLocationModule({
      actorSystemRole: UserRole.CLIENT,
      agencyMember: null,
      locationMember: null,
      module: 'dashboard',
      action: 'read',
    }),
    false
  );
  // Agency owner inherits full access across sub-accounts
  const ownerMember = crmStore.getAgencyMember(agency.id, 'usr_owner');
  assert.equal(
    canAccessLocationModule({
      actorSystemRole: UserRole.CLIENT,
      agencyMember: ownerMember,
      locationMember: null,
      module: 'settings',
      action: 'delete',
    }),
    true
  );
});

test('S01 turbo-static-bridge: HMAC-SHA256 sha256= contract & control plane HTTP calls', async () => {
  const secret = 'ts_webhook_secret_32chars_minimum_test';
  const rawBody = JSON.stringify({
    event_id: 'evt_test_1',
    event_type: 'form.submitted',
    site_id: 'site_1',
    location_id: 'loc_1',
    timestamp: '1700000000',
    data: { email: 'lead@example.com' },
  });
  const nowSec = 1700000000;
  const sig = signTurboStaticWebhookPayload(secret, String(nowSec), rawBody);
  assert.equal(sig.startsWith('sha256='), true);

  const valid = verifyTurboStaticWebhookSignature({
    secret,
    timestamp: String(nowSec),
    rawBody,
    signature: sig,
    nowMs: nowSec * 1000,
  });
  assert.equal(valid.ok, true);

  const tampered = verifyTurboStaticWebhookSignature({
    secret,
    timestamp: String(nowSec),
    rawBody: rawBody.replace('lead@', 'evil@'),
    signature: sig,
    nowMs: nowSec * 1000,
  });
  assert.equal(tampered.ok, false);
  assert.equal(tampered.reason, 'signature_mismatch');

  const expired = verifyTurboStaticWebhookSignature({
    secret,
    timestamp: String(nowSec - 600),
    rawBody,
    signature: sig,
    nowMs: nowSec * 1000,
  });
  assert.equal(expired.ok, false);
  assert.equal(expired.reason, 'timestamp_expired');

  // Verify client HTTP contracts with mock fetch
  const recorded: { url: string; method: string; headers: Record<string, string>; body: unknown }[] = [];
  setTurboStaticFetchOverrideForTest(async (url, init) => {
    recorded.push({
      url: String(url),
      method: String(init?.method || 'GET'),
      headers: (init?.headers as Record<string, string>) || {},
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return new Response(
      JSON.stringify({ token: 'sso_mock_1', redirect_url: 'https://turbo.test/?sso_token=sso_mock_1&embed=crm' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });

  try {
    const client = new TurboStaticBridgeClient({
      baseUrl: 'https://turbo.test',
      controlKey: 'ctrl_key_test',
    });
    await client.provisionOnboardingSites({
      locationId: 'loc_99',
      industry: 'Dental',
      locale: 'pt-BR',
    });
    await client.createEmbedSsoSession('site_99', {
      locationId: 'loc_99',
      userEmail: 'owner@test.com',
      locale: 'es',
      targetView: 'funnels',
      parentOrigin: 'https://crm.test',
    });
    await client.syncBrandBoard('loc_99', { brand_name: 'Clinic', primary_color: '#1e2430' });
    await client.syncCustomValues('loc_99', { clinic_phone: '+5511999990000' });
    await client.syncCommerceCatalog('loc_99', { products: [{ sku: 'p1' }] });
    await client.exportLocationSnapshot('loc_99');

    assert.equal(recorded.length, 6);
    assert.equal(recorded[0].headers['X-Control-Key'], 'ctrl_key_test');
    assert.equal(recorded[0].url, 'https://turbo.test/api/control/onboarding/provision-sites');
    assert.equal(recorded[1].url, 'https://turbo.test/api/control/sites/site_99/sso');
    assert.equal((recorded[1].body as { embed: string; ttl_seconds: number }).embed, 'crm');
    assert.equal((recorded[1].body as { embed: string; ttl_seconds: number }).ttl_seconds, 60);
    assert.equal(recorded[2].url, 'https://turbo.test/api/control/locations/loc_99/brand-board');
    assert.equal(recorded[3].url, 'https://turbo.test/api/control/locations/loc_99/custom-values');
    assert.equal(recorded[4].url, 'https://turbo.test/api/control/locations/loc_99/catalog-sync');
    assert.equal(recorded[5].url, 'https://turbo.test/api/control/locations/loc_99/snapshot-export');
  } finally {
    setTurboStaticFetchOverrideForTest(null);
  }
});

test('S01 HTTP routes: webhook HMAC/replay/idempotency & cross-tenant location isolation', async () => {
  crmStore.resetForTest(false);
  const webhookSecret = 'wh_route_test_secret_with_enough_entropy';

  const agencyA = crmStore.createAgency({ name: 'Agency A', ownerUserId: 'usr_a' });
  const locA = crmStore.createLocation({
    agencyId: agencyA.id,
    ownerUserId: 'usr_a',
    friendlyName: 'Location A',
  });
  const agencyB = crmStore.createAgency({ name: 'Agency B', ownerUserId: 'usr_b' });
  const locB = crmStore.createLocation({
    agencyId: agencyB.id,
    ownerUserId: 'usr_b',
    friendlyName: 'Location B',
  });

  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as CrmAuthenticatedRequest).rawBody = Buffer.from(buf);
      },
    })
  );

  // Inject user identity from x-test-user header for isolated route testing
  const fakeAuth = (req: Request, res: ExpressResponse, next: NextFunction) => {
    const uid = String(req.headers['x-test-user'] || '');
    if (!uid) {
      res.status(401).json({ error: 'auth required' });
      return;
    }
    (req as CrmAuthenticatedRequest).auth = {
      sub: uid,
      email: `${uid}@test.local`,
      role: uid === 'usr_sysadmin' ? UserRole.ADMIN : UserRole.CLIENT,
      tv: 0,
      iat: 0,
      exp: 9999999999,
      iss: 'test',
    };
    next();
  };

  app.use('/api/v1/webhooks', createTurboStaticWebhookRouter({ secret: webhookSecret }));
  app.use('/api/v1', createCrmFoundationRouter(fakeAuth));

  await withTestServer(app, async (baseUrl) => {
    // 1. Cross-tenant access blocked (usr_a cannot read Location B)
    const crossResp = await fetch(`${baseUrl}/api/v1/locations/${locB.id}`, {
      headers: { 'x-test-user': 'usr_a' },
    });
    assert.equal(crossResp.status, 403);

    // 2. Owner can read own location & wallet
    const ownResp = await fetch(`${baseUrl}/api/v1/locations/${locA.id}`, {
      headers: { 'x-test-user': 'usr_a' },
    });
    assert.equal(ownResp.status, 200);
    const ownJson = (await ownResp.json()) as { wallet: { balanceCents: number } };
    assert.equal(ownJson.wallet.balanceCents, 200);

    // 3. Invalid webhook signature rejected with 401
    const nowTs = String(Math.floor(Date.now() / 1000));
    const eventBody = JSON.stringify({
      event_id: 'evt_http_001',
      event_type: 'form.submitted',
      site_id: 'site_a',
      location_id: locA.id,
      timestamp: nowTs,
      data: { name: 'Lead A' },
    });
    const badWh = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Turbo-Event-Id': 'evt_http_001',
        'X-Turbo-Event-Type': 'form.submitted',
        'X-Turbo-Timestamp': nowTs,
        'X-Turbo-Location-Id': locA.id,
        'X-Turbo-Signature': 'sha256=deadbeef',
      },
      body: eventBody,
    });
    assert.equal(badWh.status, 401);

    // 4. Valid HMAC webhook accepted
    const goodSig = signTurboStaticWebhookPayload(webhookSecret, nowTs, eventBody);
    const goodWh = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Turbo-Event-Id': 'evt_http_001',
        'X-Turbo-Event-Type': 'form.submitted',
        'X-Turbo-Timestamp': nowTs,
        'X-Turbo-Location-Id': locA.id,
        'X-Turbo-Signature': goodSig,
      },
      body: eventBody,
    });
    assert.equal(goodWh.status, 200);
    const goodJson = (await goodWh.json()) as { received: boolean; duplicate: boolean };
    assert.equal(goodJson.received, true);
    assert.equal(goodJson.duplicate, false);

    // 5. Same event_id retry returns idempotent duplicate: true
    const dupWh = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Turbo-Event-Id': 'evt_http_001',
        'X-Turbo-Event-Type': 'form.submitted',
        'X-Turbo-Timestamp': nowTs,
        'X-Turbo-Location-Id': locA.id,
        'X-Turbo-Signature': goodSig,
      },
      body: eventBody,
    });
    assert.equal(dupWh.status, 200);
    const dupJson = (await dupWh.json()) as { duplicate: boolean };
    assert.equal(dupJson.duplicate, true);

    // 6. Reused timestamp:signature with a different event_id rejected with 409
    const replayWh = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Turbo-Event-Id': 'evt_http_002_spoof',
        'X-Turbo-Event-Type': 'form.submitted',
        'X-Turbo-Timestamp': nowTs,
        'X-Turbo-Location-Id': locA.id,
        'X-Turbo-Signature': goodSig,
      },
      body: eventBody,
    });
    assert.equal(replayWh.status, 409);

    // 7. Webhook event visible only to Location A owner
    const eventsA = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/turbo-static/events`, {
      headers: { 'x-test-user': 'usr_a' },
    });
    assert.equal(eventsA.status, 200);
    const eventsAJson = (await eventsA.json()) as { events: unknown[] };
    assert.equal(eventsAJson.events.length, 1);

    const eventsCross = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/turbo-static/events`, {
      headers: { 'x-test-user': 'usr_b' },
    });
    assert.equal(eventsCross.status, 403);
  });
});

test('S01 i18n parity across pt-BR, es and en (18 sub-account + 20 agency modules)', () => {
  const locales = ['pt-BR', 'es', 'en'] as const;
  const subKeysPt = Object.keys(CRM_TRANSLATIONS['pt-BR'].modules.subAccount).sort();
  const agKeysPt = Object.keys(CRM_TRANSLATIONS['pt-BR'].modules.agency).sort();
  assert.equal(subKeysPt.length, 18);
  assert.equal(agKeysPt.length, 20);

  for (const loc of locales) {
    const t = getCrmTranslations(loc);
    assert.equal(t.locale, loc);
    assert.deepEqual(Object.keys(t.modules.subAccount).sort(), subKeysPt);
    assert.deepEqual(Object.keys(t.modules.agency).sort(), agKeysPt);
    assert.deepEqual(
      Object.keys(t.wallet.transactions).sort(),
      Object.keys(CRM_TRANSLATIONS['pt-BR'].wallet.transactions).sort()
    );
    assert.deepEqual(
      Object.keys(t.errors).sort(),
      Object.keys(CRM_TRANSLATIONS['pt-BR'].errors).sort()
    );
  }
});
