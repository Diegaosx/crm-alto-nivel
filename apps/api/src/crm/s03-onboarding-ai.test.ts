import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { NextFunction, Request, Response } from 'express';
import {
  CRM_ONBOARDING_TRANSLATIONS,
  ONBOARDING_ASSET_CATEGORY_ORDER,
  ONBOARDING_TOTAL_ASSETS_COUNT,
  UserRole,
  buildOnboardingAssetsManifest,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { createCrmFoundationRouter } from '../routes/crm-foundation';
import { createCrmOnboardingRouter } from '../routes/crm-onboarding';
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

  app.use('/api/v1', createCrmOnboardingRouter(requireAuth));
  app.use('/api/v1', createCrmFoundationRouter(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S03-ONBOARDING-AI — Conversational /ask-ai, 63 Assets, Modal, Wallet $2->$17 & Quick Wins', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
  });

  it('defines exact 17 asset categories totaling 63 assets and full pt-BR/es/en parity', () => {
    assert.equal(ONBOARDING_ASSET_CATEGORY_ORDER.length, 17);
    assert.equal(ONBOARDING_TOTAL_ASSETS_COUNT, 63);

    const manifest = buildOnboardingAssetsManifest({
      industry: 'real_estate',
      locale: 'pt-BR',
    });
    assert.equal(manifest.categoriesCount, 17);
    assert.equal(manifest.totalCount, 63);
    assert.equal(
      manifest.categories.reduce((acc, c) => acc + c.count, 0),
      63
    );

    const ptKeys = Object.keys(CRM_ONBOARDING_TRANSLATIONS['pt-BR']).sort();
    const esKeys = Object.keys(CRM_ONBOARDING_TRANSLATIONS.es).sort();
    const enKeys = Object.keys(CRM_ONBOARDING_TRANSLATIONS.en).sort();
    assert.deepEqual(esKeys, ptKeys);
    assert.deepEqual(enKeys, ptKeys);

    assert.equal(Object.keys(CRM_ONBOARDING_TRANSLATIONS['pt-BR'].assetCategories).length, 17);
    assert.equal(Object.keys(CRM_ONBOARDING_TRANSLATIONS.es.assetCategories).length, 17);
    assert.equal(Object.keys(CRM_ONBOARDING_TRANSLATIONS.en.assetCategories).length, 17);
  });

  it('saves 4 onboarding answers with retroactive Change support', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'Acme Agency', ownerUserId: 'usr_owner_s03' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_owner_s03',
        friendlyName: 'Test Sub',
        website: 'https://example-biz.com',
        email: 'owner@example-biz.com',
      });
      const token = makeToken('usr_owner_s03', 'owner@example-biz.com', UserRole.CLIENT);

      const bpRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/blueprint`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(bpRes.status, 200);
      const bp = (await bpRes.json()) as {
        locationDomain: string;
        wallet: { balanceCents: number };
      };
      assert.equal(bp.locationDomain, 'example-biz.com');
      assert.equal(bp.wallet.balanceCents, 200);

      // Save Q1..Q4
      const a1 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/answers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usageModel: 'marketing_agency',
          industry: 'real_estate',
          clientVolume: '1_10',
          currentTools: ['hubspot', 'calendly'],
        }),
      });
      assert.equal(a1.status, 200);
      const a1Data = (await a1.json()) as {
        onboarding: { answers: { industry: string; currentTools: string[]; usageModel: string } };
      };
      assert.equal(a1Data.onboarding.answers.industry, 'real_estate');
      assert.deepEqual(a1Data.onboarding.answers.currentTools, ['hubspot', 'calendly']);

      // Retroactive Change on Q2
      const a2 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/answers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ industry: 'health_wellness' }),
      });
      assert.equal(a2.status, 200);
      const a2Data = (await a2.json()) as {
        onboarding: { answers: { industry: string; usageModel: string } };
      };
      assert.equal(a2Data.onboarding.answers.industry, 'health_wellness');
      assert.equal(a2Data.onboarding.answers.usageModel, 'marketing_agency');
    } finally {
      server.close();
    }
  });

  it('idempotently provisions 63 assets without double-crediting $2 welcome credit', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'Prov Agency', ownerUserId: 'usr_prov' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_prov',
        friendlyName: 'Prov Loc',
      });
      const token = makeToken('usr_prov', 'prov@example.com', UserRole.CLIENT);

      const p1 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/provision`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ industry: 'coaching_consulting', locale: 'en' }),
      });
      assert.equal(p1.status, 200);
      const d1 = (await p1.json()) as {
        assetsManifest: { totalCount: number; categoriesCount: number };
        wallet: { balanceCents: number };
      };
      assert.equal(d1.assetsManifest.totalCount, 63);
      assert.equal(d1.assetsManifest.categoriesCount, 17);
      assert.equal(d1.wallet.balanceCents, 200);

      // Call provision again — must NOT double-credit $2
      const p2 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/provision`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ industry: 'coaching_consulting', locale: 'en' }),
      });
      assert.equal(p2.status, 200);
      const d2 = (await p2.json()) as {
        wallet: { balanceCents: number };
        transactions: Array<{ type: string }>;
      };
      assert.equal(d2.wallet.balanceCents, 200);
      const welcomeTxs = d2.transactions.filter(
        (tx: { type: string }) => tx.type === 'welcome_credit'
      );
      assert.equal(welcomeTxs.length, 1);
    } finally {
      server.close();
    }
  });

  it('completes 3 Quick Wins, unlocks +$15 once ($2 -> $17), and supports idempotent +$25/+$50 bonuses', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'Win Agency', ownerUserId: 'usr_win' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_win',
        friendlyName: 'Win Loc',
      });
      const token = makeToken('usr_win', 'win@example.com', UserRole.CLIENT);

      // Skipping does NOT unlock +$15
      const skipRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/quick-win`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'contact', action: 'skip' }),
      });
      assert.equal(skipRes.status, 200);
      const skipData = (await skipRes.json()) as {
        wallet: { balanceCents: number };
        unlockedBonusCents: number;
      };
      assert.equal(skipData.wallet.balanceCents, 200);
      assert.equal(skipData.unlockedBonusCents, 0);

      // Win 2 (Calendar) — FIRST real completion unlocks +$15 ($2 -> $17)
      const calRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/quick-win`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'calendar', action: 'complete', payload: { name: 'Discovery Call' } }),
      });
      assert.equal(calRes.status, 200);
      const calData = (await calRes.json()) as {
        wallet: { balanceCents: number };
        unlockedBonusCents: number;
        createdRecord: { durationMinutes: number; bookingPath: string };
      };
      assert.equal(calData.wallet.balanceCents, 1700);
      assert.equal(calData.unlockedBonusCents, 1500);
      assert.equal(calData.createdRecord.durationMinutes, 30);
      assert.match(calData.createdRecord.bookingPath, /^\/widget\/booking\/cal_/);

      // Win 3 (Pipeline) — bonus must NOT be duplicated!
      const pipRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/quick-win`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'pipeline', action: 'complete', payload: { name: 'Sales' } }),
      });
      assert.equal(pipRes.status, 200);
      const pipData = (await pipRes.json()) as {
        wallet: { balanceCents: number };
        unlockedBonusCents: number;
        createdRecord: { stages: string[] };
        onboarding: { completedAt: string | null };
      };
      assert.equal(pipData.wallet.balanceCents, 1700);
      assert.equal(pipData.unlockedBonusCents, 0);
      assert.equal(pipData.createdRecord.stages.length, 7);
      assert.ok(pipData.onboarding.completedAt);

      // Claim +$25 call bonus twice — only credited once ($17 -> $42)
      const c1 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/wallet-action`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'join_call' }),
      });
      const c1Data = (await c1.json()) as {
        wallet: { balanceCents: number };
        unlockedBonusCents: number;
      };
      assert.equal(c1Data.wallet.balanceCents, 4200);
      assert.equal(c1Data.unlockedBonusCents, 2500);

      const c2 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/wallet-action`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'join_call' }),
      });
      const c2Data = (await c2.json()) as {
        wallet: { balanceCents: number };
        alreadyClaimed: boolean;
      };
      assert.equal(c2Data.wallet.balanceCents, 4200);
      assert.equal(c2Data.alreadyClaimed, true);

      // Claim +$50 skip trial bonus ($42 -> $92)
      const s1 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/wallet-action`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'skip_trial' }),
      });
      const s1Data = (await s1.json()) as { wallet: { balanceCents: number } };
      assert.equal(s1Data.wallet.balanceCents, 9200);

      // Verify audit logs recorded
      const logs = dbRepo.listAuditLogs({ limit: 50 });
      assert.ok(logs.some((l) => l.action === 'ONBOARDING_QUICK_WIN_COMPLETED'));
      assert.ok(logs.some((l) => l.action === 'ONBOARDING_WALLET_BONUS_CLAIMED'));
    } finally {
      server.close();
    }
  });

  it('blocks cross-tenant access to onboarding endpoints with 403', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({ name: 'Agency A', ownerUserId: 'usr_a' });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr_a',
        friendlyName: 'Loc A',
      });
      const tokenB = makeToken('usr_b', 'b@other.com', UserRole.CLIENT);

      const res = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/onboarding/blueprint`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(res.status, 403);
    } finally {
      server.close();
    }
  });

  it('QA-03: keeps Ask AI chat contextual to onboarding phase and supports DELETE chat reset', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'Ctx Agency', ownerUserId: 'usr_ctx_qa03' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_ctx_qa03',
        friendlyName: 'Ctx Loc',
      });
      const token = makeToken('usr_ctx_qa03', 'ctx@example.com', UserRole.CLIENT);
      const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      // Phase 1: Before Q1..Q4 complete, chat must NOT claim 63 assets exist or point to 3 quick wins
      const c1 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/chat`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ message: 'Quero configurar meus contatos e ativos', locale: 'pt-BR' }),
      });
      assert.equal(c1.status, 200);
      const d1 = (await c1.json()) as {
        onboardingContext: {
          phase: string;
          questionsCompleted: boolean;
          provisioned: boolean;
          nextPendingQuestion: number | null;
        };
        reply: { text: string };
      };
      assert.equal(d1.onboardingContext.phase, 'questions');
      assert.equal(d1.onboardingContext.questionsCompleted, false);
      assert.equal(d1.onboardingContext.provisioned, false);
      assert.equal(d1.onboardingContext.nextPendingQuestion, 1);
      assert.match(d1.reply.text, /pergunta 1 de 4/i);
      assert.doesNotMatch(d1.reply.text, /Passo 1 acima|Já adicionei 63/i);

      // Complete Q1..Q4 (still not provisioned)
      await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/answers`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({
          usageModel: 'marketing_agency',
          industry: 'real_estate',
          clientVolume: '1_10',
          currentTools: ['hubspot'],
        }),
      });

      const c2 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/chat`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ message: 'Como vejo meus ativos?', locale: 'es' }),
      });
      assert.equal(c2.status, 200);
      const d2 = (await c2.json()) as {
        onboardingContext: { phase: string; questionsCompleted: boolean; provisioned: boolean };
        reply: { text: string };
      };
      assert.equal(d2.onboardingContext.phase, 'provisioning_needed');
      assert.equal(d2.onboardingContext.questionsCompleted, true);
      assert.equal(d2.onboardingContext.provisioned, false);
      assert.match(d2.reply.text, /Finalizar y configurar cuenta/i);

      // Reset persisted chat history via DELETE
      const delRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/chat`, {
        method: 'DELETE',
        headers: h,
      });
      assert.equal(delRes.status, 200);
      const delData = (await delRes.json()) as { cleared: boolean; chatHistory: unknown[] };
      assert.equal(delData.cleared, true);
      assert.equal(delData.chatHistory.length, 0);

      const logs = dbRepo.listAuditLogs({ limit: 50 });
      assert.ok(logs.some((l) => l.action === 'ONBOARDING_ASK_AI_CHAT_CLEARED'));
    } finally {
      server.close();
    }
  });
});
