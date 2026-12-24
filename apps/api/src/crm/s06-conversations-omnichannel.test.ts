import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { NextFunction, Request, Response } from 'express';
import {
  COMPOSER_CHANNELS,
  CONVERSATION_BULK_OPERATIONS,
  CONVERSATION_CHANNELS,
  CRM_S06_TRANSLATIONS,
  INBOX_QUICK_TABS,
  INBOX_SCOPES,
  UserRole,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS06Store } from '../db/crm-s06-store';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { createTurboStaticWebhookRouter } from '../routes/crm-foundation';
import { createCrmS06Router, createPublicTriggerLinkRouter } from '../routes/crm-s06';
import { signJwt, verifyJwt } from '../security/crypto-shield';
import { signTurboStaticWebhookPayload } from '../services/turbo-static-bridge';

interface AuthedReq extends Request {
  auth?: ReturnType<typeof verifyJwt> extends infer T ? Exclude<T, null> : never;
}

async function startTestApp() {
  const app = express();
  app.use(
    express.json({
      verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  const requireAuth = (req: AuthedReq, res: Response, next: NextFunction) => {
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

  app.use('/api/public/t', createPublicTriggerLinkRouter());
  app.use('/api/v1/webhooks', createTurboStaticWebhookRouter({ secret: 'test-webhook-secret' }));
  app.use('/api/v1', createCrmS06Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S06-CONVERSATIONS-OMNICHANNEL — Inbox, Multi-Channel Composer, Manual Actions, Snippets, Trigger Links, Analytics, Settings & Webhook', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS06Store.resetForTest(true);
  });

  it('enforces exact contract constants and i18n parity across pt-BR, es and en', () => {
    assert.equal(CONVERSATION_CHANNELS.length, 11);
    assert.equal(COMPOSER_CHANNELS.length, 7);
    assert.deepEqual(INBOX_SCOPES, ['team_inbox', 'my_inbox', 'unassigned', 'all']);
    assert.deepEqual(INBOX_QUICK_TABS, ['unread', 'all', 'recent', 'starred']);
    assert.equal(CONVERSATION_BULK_OPERATIONS.length, 6);

    const sections = Object.keys(CRM_S06_TRANSLATIONS['pt-BR']).sort();
    assert.deepEqual(Object.keys(CRM_S06_TRANSLATIONS.es).sort(), sections);
    assert.deepEqual(Object.keys(CRM_S06_TRANSLATIONS.en).sort(), sections);

    const ptInbox = Object.keys(CRM_S06_TRANSLATIONS['pt-BR'].inbox).sort();
    assert.deepEqual(Object.keys(CRM_S06_TRANSLATIONS.es.inbox).sort(), ptInbox);
    assert.deepEqual(Object.keys(CRM_S06_TRANSLATIONS.en.inbox).sort(), ptInbox);
  });

  it('supports Threads/Messages/Bulk/AI Suggest, Manual Actions, Snippets, Trigger Links tracking, Analytics, Settings and cross-tenant isolation', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({ name: 'Conv Agency A', ownerUserId: 'usr_s06_a' });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr_s06_a',
        friendlyName: 'Loc A',
      });
      const agencyB = crmStore.createAgency({ name: 'Conv Agency B', ownerUserId: 'usr_s06_b' });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr_s06_b',
        friendlyName: 'Loc B',
      });

      const tokA = makeToken('usr_s06_a', 'a@example.com', UserRole.CLIENT);
      const tokB = makeToken('usr_s06_b', 'b@example.com', UserRole.CLIENT);
      const hA = { Authorization: `Bearer ${tokA}`, 'Content-Type': 'application/json' };
      const hB = { Authorization: `Bearer ${tokB}`, 'Content-Type': 'application/json' };

      // 1. Seeded threads & counts
      const listRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/conversations`, {
        headers: hA,
      });
      assert.equal(listRes.status, 200);
      const listData = (await listRes.json()) as {
        threads: Array<{ id: string; unreadCount: number }>;
        counts: { all: number; unread: number; starred: number };
      };
      assert.equal(listData.threads.length, 4);
      assert.equal(listData.counts.unread, 2);
      assert.equal(listData.counts.starred, 2);

      // 2. Cross-tenant isolation (User B blocked from Loc A)
      const forbiddenRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/conversations`, {
        headers: hB,
      });
      assert.equal(forbiddenRes.status, 403);

      // 3. Compose new thread + send internal comment + Content AI suggest
      const compRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/conversations/compose`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          contactName: 'Marina Costa',
          contactEmail: 'marina@example.com',
          contactPhone: '+5511977770001',
          channel: 'whatsapp',
          body: 'Hello Marina!',
        }),
      });
      assert.equal(compRes.status, 201);
      const compData = (await compRes.json()) as { thread: { id: string } };

      const icRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/conversations/${compData.thread.id}/messages`,
        {
          method: 'POST',
          headers: hA,
          body: JSON.stringify({
            channel: 'internal_comment',
            body: '@manager follow up tomorrow',
          }),
        }
      );
      assert.equal(icRes.status, 201);
      const icData = (await icRes.json()) as { message: { direction: string } };
      assert.equal(icData.message.direction, 'internal');

      const aiRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/conversations/${compData.thread.id}/ai-suggest`,
        {
          method: 'POST',
          headers: hA,
          body: JSON.stringify({ locale: 'en' }),
        }
      );
      assert.equal(aiRes.status, 200);
      const aiData = (await aiRes.json()) as { suggestion: string };
      assert(aiData.suggestion.includes('Marina'));

      // 4. Bulk operations
      const bulkRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/conversations/bulk`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ operation: 'star', threadIds: [compData.thread.id] }),
      });
      assert.equal(bulkRes.status, 200);
      const bulkData = (await bulkRes.json()) as { affected: number };
      assert.equal(bulkData.affected, 1);

      // 5. Manual Actions Power Dialer queue update
      const maListRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/manual-actions`, {
        headers: hA,
      });
      assert.equal(maListRes.status, 200);
      const maData = (await maListRes.json()) as {
        manualActions: Array<{ id: string; status: string }>;
      };
      assert.equal(maData.manualActions.length, 3);
      const pendingMa = maData.manualActions.find((m) => m.status === 'pending')!;
      const maPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/manual-actions/${pendingMa.id}`,
        {
          method: 'PATCH',
          headers: hA,
          body: JSON.stringify({ status: 'answered' }),
        }
      );
      assert.equal(maPatch.status, 200);

      // 6. Snippets CRUD
      const snpRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/snippets`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          name: 'Welcome SMS',
          folder: 'Onboarding',
          type: 'text',
          body: 'Hi {{contact.first_name}}!',
        }),
      });
      assert.equal(snpRes.status, 201);
      const snpData = (await snpRes.json()) as { snippet: { id: string } };
      const snpDel = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/snippets/${snpData.snippet.id}`,
        { method: 'DELETE', headers: hA }
      );
      assert.equal(snpDel.status, 200);

      // 7. Trigger Link creation + public redirect click tracker + reject non-http URL on patch
      const tlRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/trigger-links`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Promo', targetUrl: 'https://example.com/promo' }),
      });
      assert.equal(tlRes.status, 201);
      const tlData = (await tlRes.json()) as {
        triggerLink: { id: string; shortCode: string; clickCount: number };
      };

      const badPatch = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/trigger-links/${tlData.triggerLink.id}`,
        {
          method: 'PATCH',
          headers: hA,
          body: JSON.stringify({ targetUrl: 'javascript:alert(1)' }),
        }
      );
      assert.equal(badPatch.status, 400);

      const clickRes = await fetch(
        `${baseUrl}/api/public/t/${tlData.triggerLink.shortCode}?format=json`
      );
      assert.equal(clickRes.status, 200);
      const clickData = (await clickRes.json()) as { link: { clickCount: number } };
      assert.equal(clickData.link.clickCount, 1);

      // 8. Analytics & Settings
      const anRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/conversations/analytics`, {
        headers: hA,
      });
      assert.equal(anRes.status, 200);
      const anData = (await anRes.json()) as { analytics: { totalMessages: number } };
      assert(anData.analytics.totalMessages >= 10);

      const setRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/conversations/settings`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ slaTargetMinutes: 10, turboStaticChatEnabled: true }),
      });
      assert.equal(setRes.status, 200);

      // 9. Turbo-Static HMAC webhook chat.thread_message ingestion
      const payload = JSON.stringify({
        event_id: 'evt_s06_chat_001',
        event_type: 'chat.thread_message',
        site_id: 'site_s06_01',
        location_id: locA.id,
        data: {
          visitor_name: 'Ana LiveChat',
          visitor_email: 'ana.chat@example.com',
          message: 'Can I book a demo today?',
        },
      });
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = signTurboStaticWebhookPayload('test-webhook-secret', ts, payload);
      const whRes = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-turbo-timestamp': ts,
          'x-turbo-signature': sig,
          'x-turbo-event-id': 'evt_s06_chat_001',
          'x-turbo-event-type': 'chat.thread_message',
          'x-turbo-location-id': locA.id,
        },
        body: payload,
      });
      assert.equal(whRes.status, 200);

      const afterWh = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/conversations?search=Ana%20LiveChat`,
        { headers: hA }
      );
      const afterWhData = (await afterWh.json()) as {
        threads: Array<{ contactName: string; lastChannel: string }>;
      };
      assert.equal(afterWhData.threads.length, 1);
      assert.equal(afterWhData.threads[0].lastChannel, 'live_chat');

      // Confirm Loc B does not see Loc A's threads
      const listB = await fetch(`${baseUrl}/api/v1/locations/${locB.id}/conversations`, {
        headers: hB,
      });
      const dataB = (await listB.json()) as { threads: Array<{ contactName: string }> };
      assert(!dataB.threads.some((t) => t.contactName === 'Ana LiveChat'));
    } finally {
      server.close();
    }
  });

  it('QA-04: supports Manual Action DELETE with 404 guard/audit log and accented pt-BR AI suggest', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'QA04 Conv Agency', ownerUserId: 'usr_qa04_conv' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_qa04_conv',
        friendlyName: 'QA04 Conv Loc',
      });
      const tok = makeToken('usr_qa04_conv', 'qa04conv@example.com', UserRole.CLIENT);
      const h = { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' };

      const convRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/conversations`, { headers: h });
      const convData = (await convRes.json()) as { threads: Array<{ id: string }> };
      const threadId = convData.threads[0].id;

      const aiPt = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/conversations/${threadId}/ai-suggest`,
        { method: 'POST', headers: h, body: JSON.stringify({ locale: 'pt-BR' }) }
      );
      assert.equal(aiPt.status, 200);
      const aiPtData = (await aiPt.json()) as { suggestion: string };
      assert.match(aiPtData.suggestion, /Olá/);
      assert.match(aiPtData.suggestion, /informação/);
      assert.match(aiPtData.suggestion, /você/);

      const maList = (
        (await (await fetch(`${baseUrl}/api/v1/locations/${loc.id}/manual-actions`, { headers: h })).json()) as {
          manualActions: Array<{ id: string }>;
        }
      ).manualActions;
      const maId = maList[0].id;

      const delOk = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/manual-actions/${maId}`, {
        method: 'DELETE',
        headers: h,
      });
      assert.equal(delOk.status, 200);

      const del404 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/manual-actions/${maId}`, {
        method: 'DELETE',
        headers: h,
      });
      assert.equal(del404.status, 404);

      const logs = dbRepo.listAuditLogs({ limit: 50 });
      assert.ok(logs.some((l) => l.action === 'MANUAL_ACTION_DELETED'));
    } finally {
      server.close();
    }
  });
});
