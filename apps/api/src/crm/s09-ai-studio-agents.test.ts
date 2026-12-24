import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { NextFunction, Request, Response } from 'express';
import {
  AGENT_LOG_VIEWS,
  AGENT_TEMPLATES_CATALOG,
  AI_AGENTS_TABS,
  AI_USAGE_PERIODS,
  CONTENT_AI_SOURCES,
  CONVERSATION_AI_CHANNELS,
  CRM_S09_TRANSLATIONS,
  MANAGED_AGENT_TOOLS,
  MANAGED_AGENT_USE_CASES,
  UserRole,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS09Store } from '../db/crm-s09-store';
import { crmStore } from '../db/crm-store';
import { createCrmS09Router } from '../routes/crm-s09';
import { signJwt, verifyJwt } from '../security/crypto-shield';

interface AuthedReq extends Request {
  auth?: ReturnType<typeof verifyJwt> extends infer T ? Exclude<T, null> : never;
}

async function startTestApp() {
  const app = express();
  app.use(express.json());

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

  app.use('/api/v1', createCrmS09Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S09-AI-STUDIO-AGENTS — 8 AI Agents Tabs, 9 Use Cases, WebRTC Test Call, SSRF Guard, KB Gaps, Templates, Content AI, Logs, Usage & AI Studio Beta', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS09Store.resetForTest(true);
  });

  it('enforces exact contract constants and 100% i18n parity across pt-BR, es and en', () => {
    assert.equal(AI_AGENTS_TABS.length, 8);
    assert.equal(MANAGED_AGENT_USE_CASES.length, 9);
    assert.equal(MANAGED_AGENT_TOOLS.length, 6);
    assert.equal(CONVERSATION_AI_CHANNELS.length, 6);
    assert.equal(CONTENT_AI_SOURCES.length, 7);
    assert.equal(AGENT_LOG_VIEWS.length, 3);
    assert.equal(AI_USAGE_PERIODS.length, 6);
    assert.equal(AGENT_TEMPLATES_CATALOG.length, 10);

    const ptSections = Object.keys(CRM_S09_TRANSLATIONS['pt-BR']).sort();
    assert.deepEqual(Object.keys(CRM_S09_TRANSLATIONS.es).sort(), ptSections);
    assert.deepEqual(Object.keys(CRM_S09_TRANSLATIONS.en).sort(), ptSections);

    for (const section of ptSections as Array<keyof (typeof CRM_S09_TRANSLATIONS)['pt-BR']>) {
      const ptKeys = Object.keys(CRM_S09_TRANSLATIONS['pt-BR'][section]).sort();
      assert.deepEqual(Object.keys(CRM_S09_TRANSLATIONS.es[section]).sort(), ptKeys);
      assert.deepEqual(Object.keys(CRM_S09_TRANSLATIONS.en[section]).sort(), ptKeys);
    }
  });

  it('supports full AI Agents (8 tabs) and AI Studio Beta lifecycle with tenant isolation and SSRF guard', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({ name: 'AI Agency A', ownerUserId: 'usr_s09_a' });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr_s09_a',
        friendlyName: 'AI Loc A',
      });
      const agencyB = crmStore.createAgency({ name: 'AI Agency B', ownerUserId: 'usr_s09_b' });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr_s09_b',
        friendlyName: 'AI Loc B',
      });

      const tokA = makeToken('usr_s09_a', 'a@ai.test', UserRole.CLIENT);
      const hA = { Authorization: `Bearer ${tokA}`, 'Content-Type': 'application/json' };
      const agentsA = `${baseUrl}/api/v1/locations/${locA.id}/ai-agents`;
      const agentsB = `${baseUrl}/api/v1/locations/${locB.id}/ai-agents`;
      const studioA = `${baseUrl}/api/v1/locations/${locA.id}/ai-studio`;
      const studioB = `${baseUrl}/api/v1/locations/${locB.id}/ai-studio`;

      // Cross-tenant isolation (403)
      assert.equal((await fetch(`${agentsB}/managed`, { headers: hA })).status, 403);
      assert.equal((await fetch(`${studioB}/projects`, { headers: hA })).status, 403);

      // Tab 1: Managed Agents (folder, create from use case, run, delete)
      const folderRes = await fetch(`${agentsA}/managed/folders`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Revenue Ops' }),
      });
      assert.equal(folderRes.status, 201);
      const { folder } = (await folderRes.json()) as { folder: { id: string } };

      const createManaged = await fetch(`${agentsA}/managed`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          name: 'Lead Scorer Alpha',
          folderId: folder.id,
          useCaseId: 'lead_research_scoring',
        }),
      });
      assert.equal(createManaged.status, 201);
      const { agent: mAgent } = (await createManaged.json()) as { agent: { id: string } };

      const runRes = await fetch(`${agentsA}/managed/${mAgent.id}/run`, {
        method: 'POST',
        headers: hA,
      });
      assert.equal(runRes.status, 200);
      const runData = (await runRes.json()) as { agent: { runCount: number } };
      assert.equal(runData.agent.runCount, 1);

      // Tab 2: Voice AI (create + WebRTC test call)
      const voiceRes = await fetch(`${agentsA}/voice`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Clara Receptionist', language: 'pt-BR' }),
      });
      assert.equal(voiceRes.status, 201);
      const { agent: vAgent } = (await voiceRes.json()) as { agent: { id: string } };

      const callRes = await fetch(`${agentsA}/voice/${vAgent.id}/test-call`, {
        method: 'POST',
        headers: hA,
      });
      assert.equal(callRes.status, 200);
      const callData = (await callRes.json()) as { agent: { testCallsCount: number } };
      assert.equal(callData.agent.testCallsCount, 1);

      // Tab 3: Conversation AI (6 KPIs, create, mode toggle)
      const convCreate = await fetch(`${agentsA}/conversation`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          name: 'Inbox Closer',
          channels: ['sms', 'whatsapp', 'live_chat'],
        }),
      });
      assert.equal(convCreate.status, 201);
      const { agent: cAgent } = (await convCreate.json()) as { agent: { id: string } };

      const modeRes = await fetch(`${agentsA}/conversation/${cAgent.id}/mode`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ mode: 'auto_pilot' }),
      });
      assert.equal(modeRes.status, 200);
      const modeData = (await modeRes.json()) as { agent: { mode: string } };
      assert.equal(modeData.agent.mode, 'auto_pilot');

      const convOv = await fetch(`${agentsA}/conversation`, { headers: hA });
      assert.equal(convOv.status, 200);
      const convData = (await convOv.json()) as {
        kpis: { totalUniqueContacts: number; totalMessages: number };
      };
      assert.equal(typeof convData.kpis.totalUniqueContacts, 'number');
      assert.equal(typeof convData.kpis.totalMessages, 'number');

      // Tab 4: Knowledge Base (SSRF blocked, valid URL allowed, FAQ, KB Gap -> FAQ)
      const kbList = await fetch(`${agentsA}/knowledge-bases`, { headers: hA });
      const { knowledgeBases } = (await kbList.json()) as {
        knowledgeBases: Array<{ id: string; gaps: Array<{ id: string; resolved: boolean }> }>;
      };
      assert(knowledgeBases.length >= 1);
      const kb = knowledgeBases[0];

      const ssrf1 = await fetch(`${agentsA}/knowledge-bases/${kb.id}/sources`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          type: 'url',
          title: 'Meta',
          contentOrUrl: 'http://169.254.169.254/latest/meta-data',
        }),
      });
      assert.equal(ssrf1.status, 400);

      const ssrf2 = await fetch(`${agentsA}/knowledge-bases/${kb.id}/sources`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          type: 'url',
          title: 'Local',
          contentOrUrl: 'http://localhost:3000/internal',
        }),
      });
      assert.equal(ssrf2.status, 400);

      const safeSrc = await fetch(`${agentsA}/knowledge-bases/${kb.id}/sources`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          type: 'url',
          title: 'Pricing Docs',
          contentOrUrl: 'https://example.com/pricing',
        }),
      });
      assert.equal(safeSrc.status, 201);

      const openGap = kb.gaps.find((g) => !g.resolved);
      if (openGap) {
        const resolveRes = await fetch(
          `${agentsA}/knowledge-bases/${kb.id}/gaps/${openGap.id}/resolve`,
          {
            method: 'POST',
            headers: hA,
            body: JSON.stringify({ answer: 'We accept Pix, card and invoice.' }),
          }
        );
        assert.equal(resolveRes.status, 200);
      }

      // Tab 5: Agent Templates (filter + 1-click install)
      const tplRes = await fetch(`${agentsA}/templates?kind=voice_ai&pricing=free`, { headers: hA });
      assert.equal(tplRes.status, 200);
      const { templates } = (await tplRes.json()) as { templates: Array<{ id: string }> };
      assert(templates.length >= 1);

      const instRes = await fetch(`${agentsA}/templates/${templates[0].id}/install`, {
        method: 'POST',
        headers: hA,
      });
      assert.equal(instRes.status, 201);

      // Tab 6: Content AI (text + image brief, zero forbidden generators)
      const txtRes = await fetch(`${agentsA}/content/generate`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          kind: 'text',
          source: 'social_planner',
          prompt: 'Launch campaign for new CRM feature',
          variations: 2,
        }),
      });
      assert.equal(txtRes.status, 201);

      const imgRes = await fetch(`${agentsA}/content/generate`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          kind: 'image',
          source: 'funnel',
          prompt: 'Modern SaaS hero visual in deep slate and royal blue',
        }),
      });
      assert.equal(imgRes.status, 201);
      const imgText = await imgRes.text();
      assert(!/pollinations|unsplash|pexels/i.test(imgText), 'Forbidden image URL detected');

      // Tab 7: Agent Logs
      const logsRes = await fetch(`${agentsA}/logs`, { headers: hA });
      assert.equal(logsRes.status, 200);
      const { logs } = (await logsRes.json()) as {
        logs: Array<{ transcript: Array<unknown>; toolCalls: Array<unknown> }>;
      };
      assert(logs.length >= 2);
      assert(logs[0].transcript.length >= 1);

      // Tab 8: AI Usage & spending limit edit
      const usageRes = await fetch(`${agentsA}/usage?period=7d`, { headers: hA });
      assert.equal(usageRes.status, 200);
      const usageData = (await usageRes.json()) as {
        usage: { period: string; series: Array<unknown> };
      };
      assert.equal(usageData.usage.period, '7d');
      assert(usageData.usage.series.length >= 1);

      const limitRes = await fetch(`${agentsA}/usage/limit`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ spendingLimitCents: 25000, aiPlan: 'unlimited' }),
      });
      assert.equal(limitRes.status, 200);
      const limitData = (await limitRes.json()) as {
        usage: { spendingLimitCents: number; plan: string };
      };
      assert.equal(limitData.usage.spendingLimitCents, 25000);
      assert.equal(limitData.usage.plan, 'unlimited');

      // AI Studio [Beta] — generate, iterate, publish
      const genRes = await fetch(`${studioA}/projects/generate`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          title: 'Dental Lead Funnel',
          assetType: 'funnel',
          prompt: 'High-converting dental evaluation funnel with instant booking',
        }),
      });
      assert.equal(genRes.status, 201);
      const { project } = (await genRes.json()) as { project: { id: string; status: string } };
      assert.equal(project.status, 'draft');

      const iterRes = await fetch(`${studioA}/projects/${project.id}/iterate`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ instruction: 'Update headline to emphasize free assessment' }),
      });
      assert.equal(iterRes.status, 200);
      const iterData = (await iterRes.json()) as { project: { messages: Array<unknown> } };
      assert(iterData.project.messages.length >= 3);

      const pubRes = await fetch(`${studioA}/projects/${project.id}/publish`, {
        method: 'POST',
        headers: hA,
      });
      assert.equal(pubRes.status, 200);
      const pubData = (await pubRes.json()) as { project: { status: string } };
      assert.equal(pubData.project.status, 'published');

      // QA-05 full CRUD coverage across S09 entities (PATCH + DELETE + 404/cross-tenant)
      // Managed folders PATCH + DELETE
      const mFolderPatch = await fetch(`${agentsA}/managed/folders/${folder.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Revenue Ops v2' }),
      });
      assert.equal(mFolderPatch.status, 200);
      assert.equal(
        (await fetch(`${agentsB}/managed/folders/${folder.id}`, { method: 'DELETE', headers: hA })).status,
        403
      );
      assert.equal(
        (await fetch(`${agentsA}/managed/folders/missing_folder`, { method: 'DELETE', headers: hA })).status,
        404
      );

      // Managed agent PATCH
      const mAgentPatch = await fetch(`${agentsA}/managed/${mAgent.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Lead Scorer Beta', autonomy: 'autonomous' }),
      });
      assert.equal(mAgentPatch.status, 200);
      const mAgentUpd = (await mAgentPatch.json()) as { agent: { name: string; autonomy: string } };
      assert.equal(mAgentUpd.agent.name, 'Lead Scorer Beta');
      assert.equal(mAgentUpd.agent.autonomy, 'autonomous');

      // Voice AI PATCH + DELETE
      const vAgentPatch = await fetch(`${agentsA}/voice/${vAgent.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Clara Pro', workingHours: '08:00-20:00' }),
      });
      assert.equal(vAgentPatch.status, 200);
      assert.equal(
        (await fetch(`${agentsA}/voice/${vAgent.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );

      // Conversation AI PATCH + DELETE
      const cAgentPatch = await fetch(`${agentsA}/conversation/${cAgent.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Inbox Closer Pro', channels: ['whatsapp', 'email'] }),
      });
      assert.equal(cAgentPatch.status, 200);
      assert.equal(
        (await fetch(`${agentsA}/conversation/${cAgent.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );

      // Knowledge Base + Source + FAQ PATCH/DELETE + SSRF guard on PATCH
      const kbPatch = await fetch(`${agentsA}/knowledge-bases/${kb.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Updated Main KB' }),
      });
      assert.equal(kbPatch.status, 200);
      const { knowledgeBase: kbAfterSrc } = (await safeSrc.json()) as {
        knowledgeBase: { sources: Array<{ id: string }>; faqs: Array<{ id: string }> };
      };
      const addedSource = kbAfterSrc.sources[kbAfterSrc.sources.length - 1];
      assert.equal(
        (
          await fetch(`${agentsA}/knowledge-bases/${kb.id}/sources/${addedSource.id}`, {
            method: 'PATCH',
            headers: hA,
            body: JSON.stringify({ contentOrUrl: 'http://127.0.0.1/secret' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${agentsA}/knowledge-bases/${kb.id}/sources/${addedSource.id}`, {
            method: 'PATCH',
            headers: hA,
            body: JSON.stringify({ title: 'Pricing Docs v2', contentOrUrl: 'https://example.com/pricing-v2' }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${agentsA}/knowledge-bases/${kb.id}/sources/${addedSource.id}`, {
            method: 'DELETE',
            headers: hA,
          })
        ).status,
        200
      );

      const faqCreate = await fetch(`${agentsA}/knowledge-bases/${kb.id}/faqs`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ question: 'Refund policy?', answer: '30 days guarantee.' }),
      });
      assert.equal(faqCreate.status, 201);
      const { knowledgeBase: kbAfterFaq } = (await faqCreate.json()) as {
        knowledgeBase: { faqs: Array<{ id: string }> };
      };
      const addedFaq = kbAfterFaq.faqs[kbAfterFaq.faqs.length - 1];
      assert.equal(
        (
          await fetch(`${agentsA}/knowledge-bases/${kb.id}/faqs/${addedFaq.id}`, {
            method: 'PATCH',
            headers: hA,
            body: JSON.stringify({ answer: '60 days full guarantee.' }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${agentsA}/knowledge-bases/${kb.id}/faqs/${addedFaq.id}`, {
            method: 'DELETE',
            headers: hA,
          })
        ).status,
        200
      );

      // Content AI PATCH + DELETE
      const txtData = (await txtRes.json()) as { items?: Array<{ id: string }> };
      if (txtData.items && txtData.items.length > 0) {
        const itemId = txtData.items[0].id;
        assert.equal(
          (
            await fetch(`${agentsA}/content/${itemId}`, {
              method: 'PATCH',
              headers: hA,
              body: JSON.stringify({ content: 'Updated campaign copy via QA-05' }),
            })
          ).status,
          200
        );
        assert.equal(
          (await fetch(`${agentsA}/content/${itemId}`, { method: 'DELETE', headers: hA })).status,
          200
        );
      }
      assert.equal(
        (await fetch(`${agentsA}/content/missing_content`, { method: 'DELETE', headers: hA })).status,
        404
      );

      // AI Studio Project PATCH + DELETE + cross-tenant 403
      const projPatch = await fetch(`${studioA}/projects/${project.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ title: 'Dental Funnel Pro' }),
      });
      assert.equal(projPatch.status, 200);
      assert.equal(
        (await fetch(`${studioB}/projects/${project.id}`, { method: 'DELETE', headers: hA })).status,
        403
      );
      assert.equal(
        (await fetch(`${studioA}/projects/${project.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );
      assert.equal(
        (await fetch(`${studioA}/projects/missing_proj`, { method: 'DELETE', headers: hA })).status,
        404
      );

      // Cleanup managed agent & folder
      assert.equal(
        (await fetch(`${agentsA}/managed/${mAgent.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );
      assert.equal(
        (await fetch(`${agentsA}/managed/folders/${folder.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );
    } finally {
      server.close();
    }
  });
});
