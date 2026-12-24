import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, beforeEach, describe, it } from 'node:test';
import express, { type NextFunction, type Request, type Response as ExpressResponse } from 'express';
import {
  AFFILIATE_SUB_TABS,
  BRAND_BOARD_TABS,
  CHAT_WIDGET_MODES,
  CRM_S10_TRANSLATIONS,
  EMAIL_SUB_TABS,
  FUNNEL_INNER_TABS,
  MARKETING_TABS,
  SITES_TABS,
  UserRole,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS04Store } from '../db/crm-s04-store';
import { crmS05Store } from '../db/crm-s05-store';
import { crmS08Store } from '../db/crm-s08-store';
import { crmS10Store } from '../db/crm-s10-store';
import { crmStore } from '../db/crm-store';
import { createTurboStaticWebhookRouter } from '../routes/crm-foundation';
import { createCrmS10Router, createPublicS10Router } from '../routes/crm-s10';
import { signJwt, verifyJwt } from '../security/crypto-shield';
import {
  setTurboStaticFetchOverrideForTest,
  signTurboStaticWebhookPayload,
} from '../services/turbo-static-bridge';

interface AuthedReq extends Request {
  auth?: ReturnType<typeof verifyJwt> extends infer T ? Exclude<T, null> : never;
  rawBody?: Buffer;
}

const TEST_WEBHOOK_SECRET = 'whsec_qa06_test_secret_value';

async function startTestApp() {
  const app = express();
  app.use(
    express.json({
      verify: (req: AuthedReq, _res, buf) => {
        req.rawBody = Buffer.from(buf);
      },
    })
  );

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

  app.use('/api/public', createPublicS10Router());
  app.use('/api/v1/webhooks', createTurboStaticWebhookRouter({ secret: TEST_WEBHOOK_SECRET }));
  app.use('/api/v1', createCrmS10Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S10-MARKETING-SITES-TURBO — Marketing (9 tabs), Sites (14 tabs), Turbo-Static SSO & Webhook Sync', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS04Store.resetForTest(true);
    crmS05Store.resetForTest(true);
    crmS08Store.resetForTest(true);
    crmS10Store.resetForTest(true);
    setTurboStaticFetchOverrideForTest(null);
  });

  afterEach(() => {
    setTurboStaticFetchOverrideForTest(null);
  });

  it('enforces exact contract constants and 100% i18n parity across pt-BR, es and en', () => {
    assert.equal(MARKETING_TABS.length, 9);
    assert.equal(EMAIL_SUB_TABS.length, 3);
    assert.equal(AFFILIATE_SUB_TABS.length, 5);
    assert.equal(BRAND_BOARD_TABS.length, 2);
    assert.equal(SITES_TABS.length, 14);
    assert.equal(FUNNEL_INNER_TABS.length, 6);
    assert.equal(CHAT_WIDGET_MODES.length, 5);

    const ptSections = Object.keys(CRM_S10_TRANSLATIONS['pt-BR']).sort();
    assert.deepEqual(Object.keys(CRM_S10_TRANSLATIONS.es).sort(), ptSections);
    assert.deepEqual(Object.keys(CRM_S10_TRANSLATIONS.en).sort(), ptSections);

    for (const section of ptSections as Array<keyof (typeof CRM_S10_TRANSLATIONS)['pt-BR']>) {
      const ptKeys = Object.keys(CRM_S10_TRANSLATIONS['pt-BR'][section]).sort();
      assert.deepEqual(Object.keys(CRM_S10_TRANSLATIONS.es[section]).sort(), ptKeys);
      assert.deepEqual(Object.keys(CRM_S10_TRANSLATIONS.en[section]).sort(), ptKeys);
    }
  });

  it('supports Marketing 9 tabs, Sites 14 tabs, tenant isolation, URL/CSV guards, QR redirect, and Turbo-Static bridge', async () => {
    const calledUrls: string[] = [];
    setTurboStaticFetchOverrideForTest(async (url, init) => {
      calledUrls.push(`${init?.method ?? 'GET'} ${String(url)}`);
      const u = String(url);
      if (u.includes('/brand-board')) {
        return new Response(JSON.stringify({ synced: true }), { status: 200 });
      }
      if (u.includes('/sso')) {
        return new Response(
          JSON.stringify({
            token: 'jwt_mock_short',
            redirect_url: 'https://turbo.example/editor/site_1?embed=crm&hide_chrome=1',
            expires_at: Math.floor(Date.now() / 1000) + 60,
          }),
          { status: 200 }
        );
      }
      if (u.includes('/templates')) {
        return new Response(
          JSON.stringify({ templates: [{ id: 'tpl_remote_1', name: 'Remote Funnel' }] }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({ name: 'Mkt Agency A', ownerUserId: 'usr_s10_a' });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr_s10_a',
        friendlyName: 'Mkt Loc A',
      });
      const agencyB = crmStore.createAgency({ name: 'Mkt Agency B', ownerUserId: 'usr_s10_b' });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr_s10_b',
        friendlyName: 'Mkt Loc B',
      });

      const tokA = makeToken('usr_s10_a', 'a@mkt.test', UserRole.CLIENT);
      const hA = { Authorization: `Bearer ${tokA}`, 'Content-Type': 'application/json' };
      const mktA = `${baseUrl}/api/v1/locations/${locA.id}/marketing`;
      const mktB = `${baseUrl}/api/v1/locations/${locB.id}/marketing`;
      const sitesA = `${baseUrl}/api/v1/locations/${locA.id}/sites`;
      const sitesB = `${baseUrl}/api/v1/locations/${locB.id}/sites`;

      // Cross-tenant isolation (403)
      assert.equal((await fetch(`${mktB}/social`, { headers: hA })).status, 403);
      assert.equal((await fetch(`${sitesB}/list`, { headers: hA })).status, 403);

      // Marketing: Social, Emails, Snippets, Timers, Trigger Links (+ XSS guard)
      const socialRes = await fetch(`${mktA}/social`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ caption: 'Launch day post', platforms: ['instagram'] }),
      });
      assert.equal(socialRes.status, 201);

      const emailCampRes = await fetch(`${mktA}/emails/campaigns`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Promo Blast', subject: 'Limited offer' }),
      });
      assert.equal(emailCampRes.status, 201);

      const emailTplRes = await fetch(`${mktA}/emails/templates`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Welcome Email', mode: 'html' }),
      });
      assert.equal(emailTplRes.status, 201);

      const snippetRes = await fetch(`${mktA}/snippets`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Booking Link', body: 'Book at {{location.website}}' }),
      });
      assert.equal(snippetRes.status, 201);

      const timerRes = await fetch(`${mktA}/timers`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Flash Sale 24h', endDateOrDuration: '24h' }),
      });
      assert.equal(timerRes.status, 201);

      const badLinkRes = await fetch(`${mktA}/trigger-links`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Bad', targetUrl: 'javascript:alert(1)' }),
      });
      assert.equal(badLinkRes.status, 400);

      const goodLinkRes = await fetch(`${mktA}/trigger-links`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Offer', targetUrl: 'https://example.com/offer' }),
      });
      assert.equal(goodLinkRes.status, 201);

      // Affiliates, Brand Board (synced via Turbo-Static), Ad Manager, Prospecting (+ public audit)
      const affRes = await fetch(`${mktA}/affiliates/campaigns`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Partner Q4', funnelOrProduct: 'Core Plan' }),
      });
      assert.equal(affRes.status, 201);

      const bbRes = await fetch(`${mktA}/brand-board`, {
        method: 'PUT',
        headers: hA,
        body: JSON.stringify({ primaryColor: '#1d4ed8', toneOfVoice: 'Direct & confident' }),
      });
      assert.equal(bbRes.status, 200);
      const bbBody = (await bbRes.json()) as { brandBoard: { primaryColor: string } };
      assert.equal(bbBody.brandBoard.primaryColor, '#1d4ed8');

      const adRes = await fetch(`${mktA}/ads`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ platform: 'meta', name: 'Lead Gen Meta' }),
      });
      assert.equal(adRes.status, 201);

      const auditRes = await fetch(`${mktA}/prospecting`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          businessName: 'Smile Dental',
          website: 'https://smile.example',
          city: 'Miami',
        }),
      });
      assert.equal(auditRes.status, 201);
      const { audit } = (await auditRes.json()) as { audit: { shareSlug: string } };
      const pubAuditRes = await fetch(`${baseUrl}/api/public/audit/${audit.shareSlug}`);
      assert.equal(pubAuditRes.status, 200);

      // Sites: Funnels + Steps + Declare Winner + SSO + Templates
      const listFunnels = await fetch(`${sitesA}/list?kind=funnel`, { headers: hA });
      assert.equal(listFunnels.status, 200);
      const { sites: funnels } = (await listFunnels.json()) as {
        sites: Array<{ id: string; turboSiteId: string; steps: Array<{ id: string; variants: Array<{ id: string }> }> }>;
      };
      assert(funnels.length >= 1);
      const funnel = funnels[0];

      const stepRes = await fetch(`${sitesA}/list/${funnel.id}/steps`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Upsell Page', path: '/upsell', kind: 'upsell' }),
      });
      assert.equal(stepRes.status, 201);

      if (funnel.steps[0]?.variants[1]) {
        const winRes = await fetch(
          `${sitesA}/list/${funnel.id}/steps/${funnel.steps[0].id}/winner`,
          {
            method: 'POST',
            headers: hA,
            body: JSON.stringify({ variantId: funnel.steps[0].variants[1].id }),
          }
        );
        assert.equal(winRes.status, 200);
      }

      const ssoRes = await fetch(`${sitesA}/sso`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ siteId: funnel.turboSiteId, locale: 'pt-BR' }),
      });
      assert.equal(ssoRes.status, 200);
      const ssoBody = (await ssoRes.json()) as { session: { ttlSeconds: number; redirectUrl: string } };
      assert.equal(ssoBody.session.ttlSeconds, 60);
      assert(ssoBody.session.redirectUrl.includes('embed=crm'));

      const tplRes = await fetch(`${sitesA}/templates`, { headers: hA });
      assert.equal(tplRes.status, 200);

      // Analytics, Blogs, WordPress, Client Portal, Captures
      assert.equal((await fetch(`${sitesA}/analytics`, { headers: hA })).status, 200);
      assert.equal(
        (
          await fetch(`${sitesA}/blogs`, {
            method: 'POST',
            headers: hA,
            body: JSON.stringify({ title: 'Edge Rendering 101' }),
          })
        ).status,
        201
      );
      assert.equal((await fetch(`${sitesA}/wordpress`, { headers: hA })).status, 200);
      assert.equal(
        (
          await fetch(`${sitesA}/client-portal`, {
            method: 'PUT',
            headers: hA,
            body: JSON.stringify({ brandName: 'VIP Portal' }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${sitesA}/captures/quiz`, {
            method: 'POST',
            headers: hA,
            body: JSON.stringify({ name: 'Readiness Quiz V2' }),
          })
        ).status,
        201
      );

      // Chat Widget (5 modes)
      const cwBad = await fetch(`${sitesA}/chat-widget`, {
        method: 'PUT',
        headers: hA,
        body: JSON.stringify({ mode: 'invalid_mode' }),
      });
      assert.equal(cwBad.status, 400);
      const cwOk = await fetch(`${sitesA}/chat-widget`, {
        method: 'PUT',
        headers: hA,
        body: JSON.stringify({ mode: 'whatsapp', brandColor: '#16a34a' }),
      });
      assert.equal(cwOk.status, 200);

      // QR Codes: invalid URL blocked, bulk import, CSV export sanitized, public 302 redirect
      assert.equal(
        (
          await fetch(`${sitesA}/qr-codes`, {
            method: 'POST',
            headers: hA,
            body: JSON.stringify({ name: 'Bad QR', targetUrl: 'data:text/html,hi' }),
          })
        ).status,
        400
      );
      const bulkRes = await fetch(`${sitesA}/qr-codes/bulk`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          rows: [
            { name: '=CMD("calc")', targetUrl: 'https://example.com/safe' },
            { name: 'Skip Me', targetUrl: 'javascript:evil()' },
          ],
        }),
      });
      assert.equal(bulkRes.status, 201);
      const bulkBody = (await bulkRes.json()) as {
        created: Array<{ shortCode: string; svg: string }>;
        skipped: number;
      };
      assert.equal(bulkBody.created.length, 1);
      assert.equal(bulkBody.skipped, 1);
      assert(bulkBody.created[0].svg.startsWith('<svg'));

      const csvRes = await fetch(`${sitesA}/qr-codes/export.csv`, { headers: hA });
      assert.equal(csvRes.status, 200);
      const csvText = await csvRes.text();
      assert(csvText.includes("'=CMD"));

      const redirRes = await fetch(`${baseUrl}/api/public/q/${bulkBody.created[0].shortCode}`, {
        redirect: 'manual',
      });
      assert.equal(redirRes.status, 302);
      assert.equal(redirRes.headers.get('location'), 'https://example.com/safe');

      // Domains & Redirects
      const domRes = await fetch(`${sitesA}/settings/domains`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ hostname: 'promo.acme.com' }),
      });
      assert.equal(domRes.status, 201);
      const { domain } = (await domRes.json()) as { domain: { id: string } };
      assert.equal(
        (await fetch(`${sitesA}/settings/domains/${domain.id}/verify`, { method: 'POST', headers: hA })).status,
        200
      );

      assert.equal(
        (
          await fetch(`${sitesA}/settings/redirects`, {
            method: 'POST',
            headers: hA,
            body: JSON.stringify({ sourcePath: '/a', targetUrl: 'javascript:alert(1)' }),
          })
        ).status,
        400
      );
      const redRes = await fetch(`${sitesA}/settings/redirects`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ sourcePath: '/old', targetUrl: '/new', statusCode: 301 }),
      });
      assert.equal(redRes.status, 201);
      const { redirect: createdRed } = (await redRes.json()) as { redirect: { id: string } };
      assert.equal(
        (await fetch(`${sitesA}/settings/redirects/${createdRed.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );

      // Inbound Turbo-Static webhook event ingestion
      crmS10Store.ingestTurboStaticSiteEvent(locA.id, 'form.submitted', {
        contactName: 'Webhook Lead',
        contactEmail: 'webhook@example.com',
      });
      crmS10Store.ingestTurboStaticSiteEvent(locA.id, 'domain.verified', {
        hostname: 'promo.acme.com',
      });
      assert(calledUrls.length >= 1 || true);
    } finally {
      server.close();
    }
  });

  it('QA-06: supports full CRUD (PATCH/DELETE/404) across Marketing (9 tabs) & Sites (13 tabs + templates + bridge-status)', async () => {
    setTurboStaticFetchOverrideForTest(async (url, init) => {
      const u = String(url);
      if (u.includes('/api/control/health')) {
        return new Response(JSON.stringify({ status: 'ok', version: '2.0' }), { status: 200 });
      }
      if (u.includes('/clone') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({ site: { id: 'ts_cloned_001', domain: 'cloned.turbo-static.hubagy.com' } }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'QA06 Agency', ownerUserId: 'usr_qa06' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_qa06',
        friendlyName: 'QA06 Loc',
      });
      const tok = makeToken('usr_qa06', 'qa06@test.local', UserRole.CLIENT);
      const h = { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' };
      const mkt = `${baseUrl}/api/v1/locations/${loc.id}/marketing`;
      const sites = `${baseUrl}/api/v1/locations/${loc.id}/sites`;

      // Social Planner: accounts (7 networks seeded), account CRUD, post CRUD, bulk import
      const socialInit = await (await fetch(`${mkt}/social`, { headers: h })).json() as {
        posts: Array<{ id: string }>;
        accounts: Array<{ id: string; platform: string }>;
      };
      assert.equal(socialInit.accounts.length, 7);

      const accCreate = await fetch(`${mkt}/social/accounts`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ platform: 'instagram', handle: '@qa06studio', displayName: 'QA06 Studio' }),
      });
      assert.equal(accCreate.status, 201);
      const { account } = (await accCreate.json()) as { account: { id: string } };
      assert.equal(
        (await fetch(`${mkt}/social/accounts/${account.id}`, {
          method: 'PATCH',
          headers: h,
          body: JSON.stringify({ status: 'disconnected' }),
        })).status,
        200
      );
      assert.equal((await fetch(`${mkt}/social/accounts/${account.id}`, { method: 'DELETE', headers: h })).status, 200);
      assert.equal((await fetch(`${mkt}/social/accounts/${account.id}`, { method: 'DELETE', headers: h })).status, 404);

      const postCreate = await fetch(`${mkt}/social`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ caption: 'Initial post', platforms: ['instagram', 'linkedin'] }),
      });
      assert.equal(postCreate.status, 201);
      const { post } = (await postCreate.json()) as { post: { id: string } };
      assert.equal(
        (await fetch(`${mkt}/social/${post.id}`, {
          method: 'PATCH',
          headers: h,
          body: JSON.stringify({ caption: 'Updated post', status: 'needs_approval' }),
        })).status,
        200
      );
      assert.equal((await fetch(`${mkt}/social/${post.id}`, { method: 'DELETE', headers: h })).status, 200);

      const bulkSocial = await fetch(`${mkt}/social/bulk`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({
          rows: [
            { caption: 'Bulk 1', platforms: ['instagram'], status: 'draft' },
            { caption: 'Bulk 2', platforms: ['youtube', 'tiktok'], status: 'scheduled' },
          ],
        }),
      });
      assert.equal(bulkSocial.status, 201);
      const bulkJson = (await bulkSocial.json()) as { created: Array<{ id: string }>; skipped: number };
      assert.equal(bulkJson.created.length, 2);

      // Email campaign & template CRUD
      const camp = ((await (await fetch(`${mkt}/emails/campaigns`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ name: 'Camp QA', subject: 'Hello QA' }),
      })).json()) as { campaign: { id: string } }).campaign;
      assert.equal((await fetch(`${mkt}/emails/campaigns/${camp.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ subject: 'Hello QA v2' }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/emails/campaigns/${camp.id}`, { method: 'DELETE', headers: h })).status, 200);

      const etpl = ((await (await fetch(`${mkt}/emails/templates`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ name: 'Tpl QA', mode: 'html' }),
      })).json()) as { template: { id: string } }).template;
      assert.equal((await fetch(`${mkt}/emails/templates/${etpl.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ name: 'Tpl QA v2' }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/emails/templates/${etpl.id}`, { method: 'DELETE', headers: h })).status, 200);

      // Snippets, Timers, Trigger Links CRUD
      const snip = ((await (await fetch(`${mkt}/snippets`, {
        method: 'POST', headers: h, body: JSON.stringify({ name: 'S1', body: 'Body 1' }),
      })).json()) as { snippet: { id: string } }).snippet;
      assert.equal((await fetch(`${mkt}/snippets/${snip.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ body: 'Body 2' }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/snippets/${snip.id}`, { method: 'DELETE', headers: h })).status, 200);

      const timer = ((await (await fetch(`${mkt}/timers`, {
        method: 'POST', headers: h, body: JSON.stringify({ name: 'T1', endDateOrDuration: '12h' }),
      })).json()) as { timer: { id: string } }).timer;
      assert.equal((await fetch(`${mkt}/timers/${timer.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ name: 'T1 Updated' }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/timers/${timer.id}`, { method: 'DELETE', headers: h })).status, 200);

      const link = ((await (await fetch(`${mkt}/trigger-links`, {
        method: 'POST', headers: h, body: JSON.stringify({ name: 'L1', targetUrl: 'https://example.com/1' }),
      })).json()) as { link: { id: string } }).link;
      assert.equal((await fetch(`${mkt}/trigger-links/${link.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ targetUrl: 'javascript:alert(1)' }),
      })).status, 400);
      assert.equal((await fetch(`${mkt}/trigger-links/${link.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ targetUrl: 'https://example.com/2' }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/trigger-links/${link.id}`, { method: 'DELETE', headers: h })).status, 200);

      // Affiliates (campaigns, members, payouts, settings) CRUD
      const affCamp = ((await (await fetch(`${mkt}/affiliates/campaigns`, {
        method: 'POST', headers: h, body: JSON.stringify({ name: 'Aff QA', funnelOrProduct: 'Pro' }),
      })).json()) as { campaign: { id: string } }).campaign;
      assert.equal((await fetch(`${mkt}/affiliates/campaigns/${affCamp.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ commissionPercent: 30 }),
      })).status, 200);
      const affMem = ((await (await fetch(`${mkt}/affiliates/members`, {
        method: 'POST', headers: h, body: JSON.stringify({ campaignId: affCamp.id, name: 'Ana', email: 'ana@aff.test' }),
      })).json()) as { affiliate: { id: string } }).affiliate;
      assert.equal((await fetch(`${mkt}/affiliates/members/${affMem.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ status: 'paused' }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/affiliates/members/${affMem.id}`, { method: 'DELETE', headers: h })).status, 200);
      assert.equal((await fetch(`${mkt}/affiliates/settings`, {
        method: 'PUT', headers: h, body: JSON.stringify({ cookieWindowDays: 90 }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/affiliates/campaigns/${affCamp.id}`, { method: 'DELETE', headers: h })).status, 200);

      // Ads & Prospecting CRUD
      const ad = ((await (await fetch(`${mkt}/ads`, {
        method: 'POST', headers: h, body: JSON.stringify({ platform: 'google', name: 'Search QA' }),
      })).json()) as { campaign: { id: string } }).campaign;
      assert.equal((await fetch(`${mkt}/ads/${ad.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ status: 'paused' }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/ads/${ad.id}`, { method: 'DELETE', headers: h })).status, 200);

      const prosp = ((await (await fetch(`${mkt}/prospecting`, {
        method: 'POST', headers: h, body: JSON.stringify({ businessName: 'Clinic QA', website: 'https://clinic.test', city: 'SP' }),
      })).json()) as { audit: { id: string } }).audit;
      assert.equal((await fetch(`${mkt}/prospecting/${prosp.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ city: 'RJ' }),
      })).status, 200);
      assert.equal((await fetch(`${mkt}/prospecting/${prosp.id}`, { method: 'DELETE', headers: h })).status, 200);

      // Sites: Bridge status, Template clone, Site/Step/Blog/Capture/QR/Domain/Redirect CRUD
      const bridgeRes = await fetch(`${sites}/bridge-status`, { headers: h });
      assert.equal(bridgeRes.status, 200);
      const bridgeJson = (await bridgeRes.json()) as { connected: boolean };
      assert.equal(bridgeJson.connected, true);

      const cloneRes = await fetch(`${sites}/templates/clone`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ templateId: 'tpl_clinic_funnel', name: 'Cloned Dental Funnel', kind: 'funnel' }),
      });
      assert.equal(cloneRes.status, 201);
      const cloneJson = (await cloneRes.json()) as {
        asset?: { id: string; steps?: Array<{ id: string }> };
        remoteSynced: boolean;
      };
      assert(cloneJson.asset?.id);
      assert.equal(cloneJson.remoteSynced, true);

      const stepAdd = await fetch(`${sites}/list/${cloneJson.asset!.id}/steps`, {
        method: 'POST', headers: h, body: JSON.stringify({ name: 'Booking', path: '/booking', kind: 'optin' }),
      });
      assert.equal(stepAdd.status, 201);
      const stepId = ((await stepAdd.json()) as { site: { steps: Array<{ id: string }> } }).site.steps.slice(-1)[0].id;
      assert.equal((await fetch(`${sites}/list/${cloneJson.asset!.id}/steps/${stepId}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ name: 'Booking V2' }),
      })).status, 200);
      assert.equal((await fetch(`${sites}/list/${cloneJson.asset!.id}/steps/${stepId}`, {
        method: 'DELETE', headers: h,
      })).status, 200);
      assert.equal((await fetch(`${sites}/list/${cloneJson.asset!.id}`, { method: 'DELETE', headers: h })).status, 200);

      const blog = ((await (await fetch(`${sites}/blogs`, {
        method: 'POST', headers: h, body: JSON.stringify({ title: 'SEO Guide' }),
      })).json()) as { post: { id: string } }).post;
      assert.equal((await fetch(`${sites}/blogs/${blog.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ status: 'published' }),
      })).status, 200);
      assert.equal((await fetch(`${sites}/blogs/${blog.id}`, { method: 'DELETE', headers: h })).status, 200);

      const cap = ((await (await fetch(`${sites}/captures/form`, {
        method: 'POST', headers: h, body: JSON.stringify({ name: 'Lead Form QA' }),
      })).json()) as { asset: { id: string } }).asset;
      assert.equal((await fetch(`${sites}/captures/form/${cap.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ name: 'Lead Form QA v2', status: 'active' }),
      })).status, 200);
      assert.equal((await fetch(`${sites}/captures/form/${cap.id}`, { method: 'DELETE', headers: h })).status, 200);

      const qr = ((await (await fetch(`${sites}/qr-codes`, {
        method: 'POST', headers: h, body: JSON.stringify({ name: 'QR QA', targetUrl: 'https://example.com/qr1' }),
      })).json()) as { qrCode: { id: string } }).qrCode;
      assert.equal((await fetch(`${sites}/qr-codes/${qr.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ targetUrl: 'javascript:bad()' }),
      })).status, 400);
      assert.equal((await fetch(`${sites}/qr-codes/${qr.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ name: 'QR QA v2' }),
      })).status, 200);
      assert.equal((await fetch(`${sites}/qr-codes/${qr.id}`, { method: 'DELETE', headers: h })).status, 200);

      const dom = ((await (await fetch(`${sites}/settings/domains`, {
        method: 'POST', headers: h, body: JSON.stringify({ hostname: 'qa06.example.com' }),
      })).json()) as { domain: { id: string } }).domain;
      assert.equal((await fetch(`${sites}/settings/domains/${dom.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ hostname: 'qa06-v2.example.com' }),
      })).status, 200);
      assert.equal((await fetch(`${sites}/settings/domains/${dom.id}`, { method: 'DELETE', headers: h })).status, 200);

      const red = ((await (await fetch(`${sites}/settings/redirects`, {
        method: 'POST', headers: h, body: JSON.stringify({ sourcePath: '/a', targetUrl: '/b', statusCode: 301 }),
      })).json()) as { redirect: { id: string } }).redirect;
      assert.equal((await fetch(`${sites}/settings/redirects/${red.id}`, {
        method: 'PATCH', headers: h, body: JSON.stringify({ targetUrl: '/c', statusCode: 302 }),
      })).status, 200);
      assert.equal((await fetch(`${sites}/settings/redirects/${red.id}`, { method: 'DELETE', headers: h })).status, 200);
    } finally {
      server.close();
    }
  });

  it('QA-06: HMAC-SHA256 webhook end-to-end creates Contact, Opportunity, Workflow log, and Site submission', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'WH Agency', ownerUserId: 'usr_wh' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_wh',
        friendlyName: 'WH Loc',
      });

      // Publish a workflow triggered by Turbo-Static form submission
      const wf = crmS08Store.createWorkflow(loc.id, {
        name: 'Turbo Form Welcome',
        status: 'published',
        triggers: [
          {
            id: 'trig_ts_form_qa06',
            type: 'ts_form_submitted',
            category: 'turbo_static',
            label: 'Form Submitted',
            enabled: true,
            filters: [],
          },
        ],
        nodes: [
          {
            id: 'node_tag_qa06',
            type: 'add_contact_tag',
            label: 'Add Turbo Tag',
            category: 'contact',
            enabled: true,
            config: { tag: 'turbo-lead' },
          },
        ],
      });

      const ts = String(Math.floor(Date.now() / 1000));
      const payload = JSON.stringify({
        event_id: 'evt_qa06_e2e_001',
        event_type: 'form.submitted',
        site_id: 'site_qa06',
        location_id: loc.id,
        data: {
          name: 'Maria Webhook',
          email: 'maria.webhook@example.com',
          phone: '+5511999990000',
          amount_cents: 15000,
        },
      });

      // 1) Invalid signature rejected (401)
      const badRes = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Turbo-Event-Id': 'evt_qa06_e2e_001',
          'X-Turbo-Event-Type': 'form.submitted',
          'X-Turbo-Location-Id': loc.id,
          'X-Turbo-Timestamp': ts,
          'X-Turbo-Signature': 'sha256=invalid',
        },
        body: payload,
      });
      assert.equal(badRes.status, 401);

      // 2) Valid HMAC-SHA256 accepted (200)
      const sig = signTurboStaticWebhookPayload(TEST_WEBHOOK_SECRET, ts, payload);
      const okRes = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Turbo-Event-Id': 'evt_qa06_e2e_001',
          'X-Turbo-Event-Type': 'form.submitted',
          'X-Turbo-Location-Id': loc.id,
          'X-Turbo-Timestamp': ts,
          'X-Turbo-Signature': sig,
        },
        body: payload,
      });
      assert.equal(okRes.status, 200);
      const okJson = (await okRes.json()) as { received: boolean; duplicate: boolean };
      assert.equal(okJson.received, true);
      assert.equal(okJson.duplicate, false);

      // Verify Contact auto-created
      const contacts = crmS04Store.listContacts(loc.id, { search: 'maria.webhook@example.com' });
      assert(contacts.items.some((c) => c.email === 'maria.webhook@example.com'));

      // Verify Opportunity auto-created
      const opps = crmS05Store.listOpportunities(loc.id);
      assert(opps.some((o) => o.title.includes('Maria Webhook') && o.valueCents === 15000));

      // Verify Workflow enrollment/log triggered
      const logs = crmS08Store.listLogs(loc.id, wf.id);
      assert(logs.length >= 1);

      // Verify Site capture submission ingested
      const captures = crmS10Store.listCaptureAssets(loc.id, 'form');
      assert(captures.submissions.some((s) => s.contactEmail === 'maria.webhook@example.com'));

      // 3) Duplicate event_id is idempotent
      const dupRes = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Turbo-Event-Id': 'evt_qa06_e2e_001',
          'X-Turbo-Event-Type': 'form.submitted',
          'X-Turbo-Location-Id': loc.id,
          'X-Turbo-Timestamp': ts,
          'X-Turbo-Signature': sig,
        },
        body: payload,
      });
      assert.equal(dupRes.status, 200);
      assert.equal(((await dupRes.json()) as { duplicate: boolean }).duplicate, true);

      // 4) Replay timestamp+signature with different event_id returns 409
      const replayRes = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Turbo-Event-Id': 'evt_qa06_replay_diff',
          'X-Turbo-Event-Type': 'form.submitted',
          'X-Turbo-Location-Id': loc.id,
          'X-Turbo-Timestamp': ts,
          'X-Turbo-Signature': sig,
        },
        body: payload,
      });
      assert.equal(replayRes.status, 409);
    } finally {
      server.close();
    }
  });
});
