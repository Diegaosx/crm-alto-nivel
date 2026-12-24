import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { NextFunction, Request, Response } from 'express';
import {
  ACTION_CATALOG,
  AUTOMATION_TABS,
  CRM_S08_TRANSLATIONS,
  TRIGGER_CATALOG,
  UserRole,
  WORKFLOW_BUILDER_TABS,
  WORKFLOW_LIST_TABS,
  WORKFLOW_RECIPES,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS08Store, detectGoToLoop, isSafeHttpUrl } from '../db/crm-s08-store';
import { crmStore } from '../db/crm-store';
import { createTurboStaticWebhookRouter } from '../routes/crm-foundation';
import { createCrmS08Router, createPublicWorkflowWebhookRouter } from '../routes/crm-s08';
import { signJwt, signWebhookPayload, verifyJwt } from '../security/crypto-shield';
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

  app.use('/api/public/wf', createPublicWorkflowWebhookRouter());
  app.use('/api/v1/webhooks', createTurboStaticWebhookRouter({ secret: 'test-s08-secret' }));
  app.use('/api/v1', createCrmS08Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S08-AUTOMATION-WORKFLOWS — 3 Top Tabs, 4 Builder Tabs, 40+ Triggers, 50+ Actions, 18 Recipes, SSRF Guard, Loop Detection, HMAC Inbound & Turbo-Static Triggers', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS08Store.resetForTest(true);
  });

  it('enforces exact contract constants and 100% i18n parity across pt-BR, es and en', () => {
    assert.equal(AUTOMATION_TABS.length, 3);
    assert.equal(WORKFLOW_LIST_TABS.length, 4);
    assert.equal(WORKFLOW_BUILDER_TABS.length, 4);
    assert(TRIGGER_CATALOG.length >= 40, `Expected >=40 triggers, got ${TRIGGER_CATALOG.length}`);
    assert(ACTION_CATALOG.length >= 50, `Expected >=50 actions, got ${ACTION_CATALOG.length}`);
    assert(WORKFLOW_RECIPES.length >= 18, `Expected >=18 recipes, got ${WORKFLOW_RECIPES.length}`);

    const ptSections = Object.keys(CRM_S08_TRANSLATIONS['pt-BR']).sort();
    assert.deepEqual(Object.keys(CRM_S08_TRANSLATIONS.es).sort(), ptSections);
    assert.deepEqual(Object.keys(CRM_S08_TRANSLATIONS.en).sort(), ptSections);

    for (const section of ptSections as Array<keyof (typeof CRM_S08_TRANSLATIONS)['pt-BR']>) {
      const ptKeys = Object.keys(CRM_S08_TRANSLATIONS['pt-BR'][section]).sort();
      assert.deepEqual(Object.keys(CRM_S08_TRANSLATIONS.es[section]).sort(), ptKeys);
      assert.deepEqual(Object.keys(CRM_S08_TRANSLATIONS.en[section]).sort(), ptKeys);
    }
  });

  it('validates SSRF guard and Go To loop detector unit invariants', () => {
    assert.equal(isSafeHttpUrl('https://example.com/hook'), true);
    assert.equal(isSafeHttpUrl('http://169.254.169.254/latest/meta-data'), false);
    assert.equal(isSafeHttpUrl('http://localhost:3000/internal'), false);
    assert.equal(isSafeHttpUrl('http://127.0.0.1/admin'), false);
    assert.equal(isSafeHttpUrl('http://10.0.0.5/hook'), false);
    assert.equal(isSafeHttpUrl('http://192.168.1.10/hook'), false);
    assert.equal(isSafeHttpUrl('http://172.16.0.2/hook'), false);
    assert.equal(isSafeHttpUrl('file:///etc/passwd'), false);

    assert.equal(
      detectGoToLoop([
        { id: 'n1', type: 'add_tag', label: 'Tag', category: 'crm', enabled: true, config: {} },
        {
          id: 'n2',
          type: 'go_to',
          label: 'Back',
          category: 'flow_control',
          enabled: true,
          config: {},
          goToNodeId: 'n1',
        },
      ]),
      true
    );
    assert.equal(
      detectGoToLoop([
        {
          id: 'n1',
          type: 'go_to',
          label: 'Skip',
          category: 'flow_control',
          enabled: true,
          config: {},
          goToNodeId: 'n3',
        },
        { id: 'n2', type: 'add_tag', label: 'Tag', category: 'crm', enabled: true, config: {} },
        { id: 'n3', type: 'send_email', label: 'Email', category: 'communications', enabled: true, config: {} },
      ]),
      false
    );
  });

  it('supports full Automation lifecycle with tenant isolation, recipes, Build with AI, loop/SSRF blocking, encrypted HMAC inbound webhook, Turbo-Static triggers, overview and global settings', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({ name: 'Auto Agency A', ownerUserId: 'usr_s08_a' });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr_s08_a',
        friendlyName: 'Auto Loc A',
      });
      const agencyB = crmStore.createAgency({ name: 'Auto Agency B', ownerUserId: 'usr_s08_b' });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr_s08_b',
        friendlyName: 'Auto Loc B',
      });

      const tokA = makeToken('usr_s08_a', 'a@auto.test', UserRole.CLIENT);
      const hA = { Authorization: `Bearer ${tokA}`, 'Content-Type': 'application/json' };
      const baseA = `${baseUrl}/api/v1/locations/${locA.id}/automation`;
      const baseB = `${baseUrl}/api/v1/locations/${locB.id}/automation`;

      // Cross-tenant isolation check
      const crossRes = await fetch(`${baseB}/workflows`, { headers: hA });
      assert.equal(crossRes.status, 403);

      // 1. Seeded 7 default onboarding workflows + 3 folders
      const listRes = await fetch(`${baseA}/workflows`, { headers: hA });
      assert.equal(listRes.status, 200);
      const listData = (await listRes.json()) as {
        workflows: Array<{ id: string; isDefaultSeed: boolean; hasErrors: boolean }>;
        folders: Array<{ id: string; name: string }>;
      };
      assert(listData.folders.length >= 3);
      assert.equal(listData.workflows.filter((w) => w.isDefaultSeed).length, 7);

      // 2. Folder creation & workflow from recipe
      const folderRes = await fetch(`${baseA}/folders`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Launch Q1' }),
      });
      assert.equal(folderRes.status, 201);
      const { folder } = (await folderRes.json()) as { folder: { id: string } };

      const rcpId = WORKFLOW_RECIPES[0].id;
      const createRes = await fetch(`${baseA}/workflows`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Recipe Test WF', folderId: folder.id, recipeId: rcpId }),
      });
      assert.equal(createRes.status, 201);
      const { workflow: wf } = (await createRes.json()) as {
        workflow: { id: string; inboundWebhookToken: string; nodes: Array<{ id: string }> };
      };
      assert(wf.nodes.length > 0);

      // 3. Reject Go To loop on POST (JSON Import) and PATCH
      const loopPost = await fetch(`${baseA}/workflows`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          name: 'Loop WF',
          nodes: [
            { id: 'a', type: 'add_tag', label: 'A', category: 'crm', enabled: true, config: {} },
            {
              id: 'b',
              type: 'go_to',
              label: 'B',
              category: 'flow_control',
              enabled: true,
              config: {},
              goToNodeId: 'a',
            },
          ],
        }),
      });
      assert.equal(loopPost.status, 400);

      // 4. Reject SSRF custom_webhook URL on PATCH
      const ssrfPatch = await fetch(`${baseA}/workflows/${wf.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({
          nodes: [
            {
              id: 'wh1',
              type: 'custom_webhook',
              label: 'Evil',
              category: 'integrations',
              enabled: true,
              config: { url: 'http://169.254.169.254/latest/meta-data' },
            },
          ],
        }),
      });
      assert.equal(ssrfPatch.status, 400);

      // 5. Build with AI
      const aiRes = await fetch(`${baseA}/workflows/${wf.id}/build-with-ai`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ prompt: 'Reply by SMS when form is submitted and create task' }),
      });
      assert.equal(aiRes.status, 200);

      // 6. Encrypt inbound HMAC secret at rest (never echoed raw) + public webhook verify
      const rawSecret = 'whsec_inbound_ultra_secret_4455';
      const secPatch = await fetch(`${baseA}/workflows/${wf.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({
          status: 'published',
          inboundHmacSecret: rawSecret,
          triggers: [
            {
              id: 't_ts',
              type: 'ts_form_submitted',
              label: 'Form Submitted (Turbo-Static)',
              category: 'sites_turbo_static',
              filters: [],
              enabled: true,
            },
          ],
        }),
      });
      assert.equal(secPatch.status, 200);
      const secText = await secPatch.text();
      assert(!secText.includes(rawSecret), 'Raw inbound HMAC secret must never be returned');
      const secData = JSON.parse(secText) as {
        workflow: { hasInboundHmacSecret: boolean; maskedInboundHmacSecret: string | null };
      };
      assert.equal(secData.workflow.hasInboundHmacSecret, true);
      assert(secData.workflow.maskedInboundHmacSecret?.endsWith('4455'));

      const payloadStr = JSON.stringify({ name: 'Hook Lead', email: 'hook@lead.test' });
      const badHook = await fetch(`${baseUrl}/api/public/wf/${wf.inboundWebhookToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': '1', 'x-webhook-signature': 'bad' },
        body: payloadStr,
      });
      assert.equal(badHook.status, 401);

      const nowSec = Math.floor(Date.now() / 1000);
      const validSig = signWebhookPayload(payloadStr, rawSecret, nowSec);
      const goodHook = await fetch(`${baseUrl}/api/public/wf/${wf.inboundWebhookToken}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': String(nowSec),
          'x-webhook-signature': validSig,
        },
        body: payloadStr,
      });
      assert.equal(goodHook.status, 200);

      // 7. Turbo-Static signed webhook triggers published workflow
      const tsHeader = String(nowSec);
      const tsBody = JSON.stringify({
        eventId: 'evt_s08_form_001',
        eventType: 'form.submitted',
        locationId: locA.id,
        data: { name: 'TS Lead', email: 'ts@lead.test' },
      });
      const tsSig = signTurboStaticWebhookPayload('test-s08-secret', tsHeader, tsBody);
      const tsRes = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-turbo-timestamp': tsHeader,
          'x-turbo-signature': tsSig,
          'x-turbo-event-id': 'evt_s08_form_001',
          'x-turbo-event-type': 'form.submitted',
          'x-turbo-location-id': locA.id,
        },
        body: tsBody,
      });
      assert.equal(tsRes.status, 200);

      const enrRes = await fetch(`${baseA}/workflows/${wf.id}/enrollments`, { headers: hA });
      assert.equal(enrRes.status, 200);
      const enrData = (await enrRes.json()) as { enrollments: Array<{ contactEmail: string }> };
      assert(enrData.enrollments.some((e) => e.contactEmail === 'hook@lead.test'));
      assert(enrData.enrollments.some((e) => e.contactEmail === 'ts@lead.test'));

      // 8. Overview (7d/30d) + Global Workflow Settings + Retry failed seeded log
      const ovRes = await fetch(`${baseA}/overview?range=30d`, { headers: hA });
      assert.equal(ovRes.status, 200);
      const ovData = (await ovRes.json()) as {
        overview: {
          dailyVolume: Array<unknown>;
          workflowsWithErrors: Array<{ workflowId: string }>;
        };
      };
      assert.equal(ovData.overview.dailyVolume.length, 30);
      assert(ovData.overview.workflowsWithErrors.length >= 1);

      const errWfId = ovData.overview.workflowsWithErrors[0].workflowId;
      const errLogsRes = await fetch(`${baseA}/workflows/${errWfId}/logs`, { headers: hA });
      const errLogsData = (await errLogsRes.json()) as {
        logs: Array<{ id: string; status: string }>;
      };
      const failedLog = errLogsData.logs.find((l) => l.status === 'failed');
      assert(failedLog);
      const retryRes = await fetch(`${baseA}/workflows/${errWfId}/logs/${failedLog.id}/retry`, {
        method: 'POST',
        headers: hA,
      });
      assert.equal(retryRes.status, 201);

      const gsPatch = await fetch(`${baseA}/settings`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({
          alertEmails: ['ops@auto.test'],
          alertCadence: 'daily',
          autoPauseAfterErrors: 10,
        }),
      });
      assert.equal(gsPatch.status, 200);
      const gsData = (await gsPatch.json()) as {
        settings: { alertEmails: string[]; alertCadence: string; autoPauseAfterErrors: number };
      };
      assert.deepEqual(gsData.settings.alertEmails, ['ops@auto.test']);
      assert.equal(gsData.settings.alertCadence, 'daily');
      assert.equal(gsData.settings.autoPauseAfterErrors, 10);

      // 9. Clone & Bulk draft + delete
      const cloneRes = await fetch(`${baseA}/workflows/${wf.id}/clone`, {
        method: 'POST',
        headers: hA,
      });
      assert.equal(cloneRes.status, 201);
      const { workflow: cloned } = (await cloneRes.json()) as { workflow: { id: string } };
      const bulkRes = await fetch(`${baseA}/workflows/bulk`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ workflowIds: [cloned.id], action: 'delete' }),
      });
      assert.equal(bulkRes.status, 200);
      const bulkData = (await bulkRes.json()) as { affected: number };
      assert.equal(bulkData.affected, 1);

      // 10. QA-05 folder rename + delete + 404 & cross-tenant guards
      const folderRename = await fetch(`${baseA}/folders/${folder.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Launch Q2 Renamed' }),
      });
      assert.equal(folderRename.status, 200);
      const { folder: renamedFolder } = (await folderRename.json()) as {
        folder: { name: string };
      };
      assert.equal(renamedFolder.name, 'Launch Q2 Renamed');

      assert.equal(
        (await fetch(`${baseB}/folders/${folder.id}`, { method: 'PATCH', headers: hA, body: JSON.stringify({ name: 'Hack' }) })).status,
        403
      );
      assert.equal(
        (await fetch(`${baseA}/folders/missing_folder`, { method: 'PATCH', headers: hA, body: JSON.stringify({ name: 'Missing' }) })).status,
        404
      );
      assert.equal(
        (await fetch(`${baseA}/folders/${folder.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );
      assert.equal(
        (await fetch(`${baseA}/folders/missing_folder`, { method: 'DELETE', headers: hA })).status,
        404
      );
    } finally {
      server.close();
    }
  });
});
