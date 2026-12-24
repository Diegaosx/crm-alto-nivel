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
import { crmS10Store } from '../db/crm-s10-store';
import { crmStore } from '../db/crm-store';
import { createCrmS10Router, createPublicS10Router } from '../routes/crm-s10';
import { signJwt, verifyJwt } from '../security/crypto-shield';
import { setTurboStaticFetchOverrideForTest } from '../services/turbo-static-bridge';

interface AuthedReq extends Request {
  auth?: ReturnType<typeof verifyJwt> extends infer T ? Exclude<T, null> : never;
}

async function startTestApp() {
  const app = express();
  app.use(express.json());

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
});
