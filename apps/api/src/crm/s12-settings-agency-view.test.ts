import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { type NextFunction, type Request, type Response as ExpressResponse } from 'express';
import {
  AFFILIATE_PORTAL_TABS,
  AGENCY_AI_SUITE_TABS,
  AGENCY_NAV_MODULES,
  AGENCY_SETTINGS_NAV,
  CRM_S12_TRANSLATIONS,
  CUSTOM_FIELD_SCOPES,
  DESKTOP_APP_PRESETS,
  EXTERNAL_TRACKING_TABS,
  PHONE_SYSTEM_SUB_TABS,
  RESELLING_TABS,
  SNAPSHOT_ASSET_GROUPS,
  SNAPSHOT_TABS,
  SUB_ACCOUNT_SETTINGS_NAV,
  TEMPLATE_LIBRARY_CATEGORIES,
  TEMPLATE_LIBRARY_TABS,
  UserRole,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS12Store, isSafeHttpUrl, sanitizeCsvCell } from '../db/crm-s12-store';
import { crmStore } from '../db/crm-store';
import { createCrmS12Router } from '../routes/crm-s12';
import { signJwt, verifyJwt } from '../security/crypto-shield';

interface AuthedReq extends Request {
  auth?: ReturnType<typeof verifyJwt> extends infer T ? Exclude<T, null> : never;
}

async function startTestApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const requireAuth = (req: AuthedReq, res: ExpressResponse, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const claims = verifyJwt(authHeader.slice(7).trim(), env.JWT_SECRET);
    if (!claims) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    req.auth = claims;
    next();
  };

  app.use('/api/v1', createCrmS12Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S12-SETTINGS-AGENCY-VIEW — Sub-Account Settings (22), Agency View (20) & Agency Settings (21)', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS12Store.resetForTest(true);
  });

  it('enforces exact S12 contract counts and 100% i18n parity across pt-BR, es and en', () => {
    assert.equal(SUB_ACCOUNT_SETTINGS_NAV.length, 23);
    assert.equal(AGENCY_NAV_MODULES.length, 20);
    assert.equal(AGENCY_SETTINGS_NAV.length, 22);

    assert.equal(PHONE_SYSTEM_SUB_TABS.length, 6);
    assert.equal(CUSTOM_FIELD_SCOPES.length, 4);
    assert.equal(EXTERNAL_TRACKING_TABS.length, 3);
    assert.equal(AGENCY_AI_SUITE_TABS.length, 3);
    assert.equal(SNAPSHOT_TABS.length, 4);
    assert.equal(SNAPSHOT_ASSET_GROUPS.length, 17);
    assert.equal(RESELLING_TABS.length, 3);
    assert.equal(AFFILIATE_PORTAL_TABS.length, 5);
    assert.equal(TEMPLATE_LIBRARY_TABS.length, 4);
    assert.equal(TEMPLATE_LIBRARY_CATEGORIES.length, 12);
    assert.equal(DESKTOP_APP_PRESETS.length, 9);

    const ptSections = Object.keys(CRM_S12_TRANSLATIONS['pt-BR']).sort();
    assert.deepEqual(Object.keys(CRM_S12_TRANSLATIONS.es).sort(), ptSections);
    assert.deepEqual(Object.keys(CRM_S12_TRANSLATIONS.en).sort(), ptSections);

    for (const section of ptSections as Array<keyof (typeof CRM_S12_TRANSLATIONS)['pt-BR']>) {
      const ptKeys = Object.keys(CRM_S12_TRANSLATIONS['pt-BR'][section]).sort();
      assert.deepEqual(Object.keys(CRM_S12_TRANSLATIONS.es[section]).sort(), ptKeys);
      assert.deepEqual(Object.keys(CRM_S12_TRANSLATIONS.en[section]).sort(), ptKeys);
    }
  });

  it('sanitizes CSV formula cells and blocks unsafe menu link URLs', () => {
    assert.equal(sanitizeCsvCell('=CMD|"/c calc"!A0'), '"\'=CMD|""/c calc""!A0"');
    assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');
    assert.equal(sanitizeCsvCell('-100'), '"\'-100"');
    assert.equal(sanitizeCsvCell('@evil'), '"\'@evil"');
    assert.equal(sanitizeCsvCell('normal'), '"normal"');

    assert.equal(isSafeHttpUrl('https://example.com/docs'), true);
    assert.equal(isSafeHttpUrl('http://localhost:3000'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpUrl('ftp://example.com'), false);
  });

  it('handles Sub-Account Settings (38 custom fields, custom values sync, one-time tokens) and cross-tenant isolation', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({
        name: 'S12 Agency A',
        slug: 's12-agency-a',
        ownerUserId: 'usr-s12-a',
      });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr-s12-a',
        friendlyName: 'S12 Location A',
        timezone: 'UTC',
      });
      const agencyB = crmStore.createAgency({
        name: 'S12 Agency B',
        slug: 's12-agency-b',
        ownerUserId: 'usr-s12-b',
      });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr-s12-b',
        friendlyName: 'S12 Location B',
        timezone: 'UTC',
      });

      const tokenA = makeToken('usr-s12-a', 'a@s12.test', UserRole.CLIENT);
      const headers = {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': 'application/json',
      };

      // Cross-tenant isolation (location & agency)
      const crossLocRes = await fetch(
        `${baseUrl}/api/v1/locations/${locB.id}/settings-v2/business-profile`,
        { headers }
      );
      assert.equal(crossLocRes.status, 403);

      const crossAgRes = await fetch(`${baseUrl}/api/v1/agencies/${agencyB.id}/settings`, {
        headers,
      });
      assert.equal(crossAgRes.status, 403);

      // Business Profile
      const bpRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/business-profile`,
        {
          method: 'PUT',
          headers,
          body: JSON.stringify({ legalName: 'Acme Corp LLC', friendlyName: 'Acme HQ' }),
        }
      );
      assert.equal(bpRes.status, 200);
      const bpJson = (await bpRes.json()) as { profile: { legalName: string } };
      assert.equal(bpJson.profile.legalName, 'Acme Corp LLC');

      // Services & WhatsApp
      const svcRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/settings-v2/services`, {
        headers,
      });
      assert.equal(svcRes.status, 200);
      const waRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/settings-v2/whatsapp`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ subscribed: true, phoneNumber: '+15551234567' }),
      });
      assert.equal(waRes.status, 200);

      // Custom Objects
      const objRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/settings-v2/objects`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ singularLabel: 'Property', pluralLabel: 'Properties' }),
      });
      assert.equal(objRes.status, 201);

      // 38 Seeded Custom Fields (16 Contact + 10 Opportunity + 12 Company)
      const fieldsRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/custom-fields`,
        { headers }
      );
      assert.equal(fieldsRes.status, 200);
      const fieldsJson = (await fieldsRes.json()) as {
        counts: { all: number; contact: number; opportunity: number; company: number };
      };
      assert.equal(fieldsJson.counts.all, 38);
      assert.equal(fieldsJson.counts.contact, 16);
      assert.equal(fieldsJson.counts.opportunity, 10);
      assert.equal(fieldsJson.counts.company, 12);

      // Create Custom Field
      const newFieldRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/custom-fields`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ scope: 'contact', name: 'Tax ID', fieldType: 'text' }),
        }
      );
      assert.equal(newFieldRes.status, 201);

      // Custom Values + Turbo-Static sync
      const valRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/custom-values`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'Support Email', value: 'help@acme.test' }),
        }
      );
      assert.equal(valRes.status, 201);

      const syncRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/custom-values/sync-turbo-static`,
        { method: 'POST', headers }
      );
      assert.equal(syncRes.status, 200);
      const syncJson = (await syncRes.json()) as { synced: boolean };
      assert.equal(syncJson.synced, true);

      // Scoring, Tags, External Tracking, Labs
      const scRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/scoring/rules`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ action: 'Replied to SMS', calculation: 'add', points: 10 }),
        }
      );
      assert.equal(scRes.status, 201);

      const tagRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/settings-v2/tags`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'vip-lead' }),
      });
      assert.equal(tagRes.status, 201);

      const trRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/external-tracking`,
        {
          method: 'PUT',
          headers,
          body: JSON.stringify({ mode: 'iframe', enabled: true }),
        }
      );
      assert.equal(trRes.status, 200);

      const labsRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/labs/new_workflow_builder/toggle`,
        { method: 'POST', headers }
      );
      assert.equal(labsRes.status, 200);

      // Private Integration Token: secret returned ONCE only, masked on GET
      const tokRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/private-tokens`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'ERP Sync', scopes: ['contacts.readonly'] }),
        }
      );
      assert.equal(tokRes.status, 201);
      const tokCreated = (await tokRes.json()) as {
        token: { id: string; tokenHash?: string };
        rawSecret: string;
      };
      assert.ok(tokCreated.rawSecret.startsWith('kb_live_') && tokCreated.rawSecret.length >= 20);
      assert.equal(tokCreated.token.tokenHash, undefined);

      const listTokRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/private-tokens`,
        { headers }
      );
      assert.equal(listTokRes.status, 200);
      const listTokJson = (await listTokRes.json()) as {
        tokens: Array<Record<string, unknown>>;
      };
      assert.equal(listTokJson.tokens.length, 1);
      assert.equal(listTokJson.tokens[0].rawSecret, undefined);
      assert.equal(listTokJson.tokens[0].tokenHash, undefined);

      const revRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/settings-v2/private-tokens/${tokCreated.token.id}`,
        { method: 'DELETE', headers }
      );
      assert.equal(revRes.status, 200);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('handles Agency View (20 modules) and Agency Settings (21 screens) including encrypted Stripe, safe menu links, CSV export, snapshots and templates', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({
        name: 'S12 Global Agency',
        slug: 's12-global-agency',
        ownerUserId: 'usr-s12-owner',
      });
      const token = makeToken('usr-s12-owner', 'owner@s12.test', UserRole.CLIENT);
      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      // Overview
      const ovRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/overview`, { headers });
      assert.equal(ovRes.status, 200);

      // Stripe secret encryption at rest (never leaked back in GET)
      const stripeRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/settings/stripe/connect`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ apiKey: 'sk_test_super_secret_1234567890' }),
        }
      );
      assert.equal(stripeRes.status, 200);
      const stripeJson = (await stripeRes.json()) as {
        settings: Record<string, unknown>;
      };
      assert.equal(stripeJson.settings.stripeConnected, true);
      assert.equal(JSON.stringify(stripeJson).includes('sk_test_super_secret'), false);

      // Safe URL validation on Custom Menu Links
      const badLinkRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/settings/custom-menu-links`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: 'XSS Link', url: 'javascript:alert(1)' }),
        }
      );
      assert.equal(badLinkRes.status, 400);

      const goodLinkRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/settings/custom-menu-links`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: 'Help Center', url: 'https://help.example.com' }),
        }
      );
      assert.equal(goodLinkRes.status, 201);

      // Announcements & Agency Private Token
      const annRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/settings/announcements`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: 'v2 Launch', body: 'All modules live', placement: 'banner' }),
        }
      );
      assert.equal(annRes.status, 201);

      const agTokRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/settings/private-tokens`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'Agency Automation', scopes: ['locations.readonly'] }),
        }
      );
      assert.equal(agTokRes.status, 201);
      const agTokJson = (await agTokRes.json()) as { rawSecret: string; token: Record<string, unknown> };
      assert.ok(agTokJson.rawSecret.startsWith('kb_agency_live_') && agTokJson.rawSecret.length >= 20);
      assert.equal(agTokJson.token.tokenHash, undefined);

      // Audit logs CSV export
      const csvRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/settings/audit-logs/export.csv`,
        { headers }
      );
      assert.equal(csvRes.status, 200);
      const csvText = await csvRes.text();
      assert.ok(csvText.includes('"Action"'));

      // Sub-account creation
      const subRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/sub-accounts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ friendlyName: 'New Client Location', niche: 'Dental' }),
      });
      assert.equal(subRes.status, 201);

      // Snapshots (17 asset groups) + share
      const snapRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/snapshots`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Dental Snapshot', kind: 'own' }),
      });
      assert.equal(snapRes.status, 201);
      const snapJson = (await snapRes.json()) as {
        snapshot: { id: string; assetGroups: string[] };
      };
      assert.equal(snapJson.snapshot.assetGroups.length, 17);

      const shareRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/snapshots/${snapJson.snapshot.id}/share`,
        { method: 'POST', headers }
      );
      assert.equal(shareRes.status, 200);

      // Reselling (9 products)
      const resellingRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/reselling`, {
        headers,
      });
      assert.equal(resellingRes.status, 200);
      const resellingJson = (await resellingRes.json()) as { products: Array<{ key: string }> };
      assert.equal(resellingJson.products.length, 9);

      // Template Library + Turbo-Static create
      const tplRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/templates`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Dental Lead Funnel', category: 'Health & Wellness', type: 'Funnel' }),
      });
      assert.equal(tplRes.status, 201);

      // Ideas vote
      const ideasRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/ideas`, { headers });
      assert.equal(ideasRes.status, 200);
      const ideasJson = (await ideasRes.json()) as { ideas: Array<{ id: string; votes: number }> };
      assert.ok(ideasJson.ideas.length >= 1);
      const voteRes = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/ideas/${ideasJson.ideas[0].id}/vote`,
        { method: 'POST', headers }
      );
      assert.equal(voteRes.status, 200);

      // Desktop & Mobile App white-label
      const deskRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/desktop-app`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ appName: 'Acme Studio', accentColor: '#2563eb' }),
      });
      assert.equal(deskRes.status, 200);

      const mobRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/mobile-app`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ appName: 'Acme Mobile' }),
      });
      assert.equal(mobRes.status, 200);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
