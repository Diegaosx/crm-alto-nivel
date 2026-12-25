import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { NextFunction, Request, Response } from 'express';
import {
  CRM_S07_TRANSLATIONS,
  DOCUMENT_STATUSES,
  INVOICE_STATUSES,
  PAYMENT_GATEWAY_PROVIDERS,
  PAYMENTS_SETTINGS_SECTIONS,
  PAYMENTS_TABS,
  UserRole,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS07Store } from '../db/crm-s07-store';
import { crmStore } from '../db/crm-store';
import { createTurboStaticWebhookRouter } from '../routes/crm-foundation';
import { createCrmS07Router, createPublicPaymentsRouter } from '../routes/crm-s07';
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

  app.use('/api/public/pay', createPublicPaymentsRouter());
  app.use('/api/v1/webhooks', createTurboStaticWebhookRouter({ secret: 'test-s07-secret' }));
  app.use('/api/v1', createCrmS07Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S07-PAYMENTS-COMMERCE — 11 Tabs, 7 Settings, SHA-256 Contracts, AES-256-GCM Gateways, Turbo-Static Webhooks & Isolation', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS07Store.resetForTest(true);
  });

  it('enforces exact contract constants and i18n parity across pt-BR, es and en', () => {
    assert.equal(PAYMENTS_TABS.length, 11);
    assert.equal(PAYMENTS_SETTINGS_SECTIONS.length, 7);
    assert.equal(INVOICE_STATUSES.length, 7);
    assert.equal(DOCUMENT_STATUSES.length, 5);
    assert.equal(PAYMENT_GATEWAY_PROVIDERS.length, 7);

    const ptSections = Object.keys(CRM_S07_TRANSLATIONS['pt-BR']).sort();
    assert.deepEqual(Object.keys(CRM_S07_TRANSLATIONS.es).sort(), ptSections);
    assert.deepEqual(Object.keys(CRM_S07_TRANSLATIONS.en).sort(), ptSections);

    for (const section of ptSections as Array<keyof typeof CRM_S07_TRANSLATIONS['pt-BR']>) {
      const ptKeys = Object.keys(CRM_S07_TRANSLATIONS['pt-BR'][section]).sort();
      assert.deepEqual(Object.keys(CRM_S07_TRANSLATIONS.es[section]).sort(), ptKeys);
      assert.deepEqual(Object.keys(CRM_S07_TRANSLATIONS.en[section]).sort(), ptKeys);
    }
  });

  it('supports full Payments & Commerce lifecycle with encrypted gateway secrets, SHA-256 e-sign, CSV sanitization and cross-tenant isolation', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({ name: 'Pay Agency A', ownerUserId: 'usr_s07_a' });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr_s07_a',
        friendlyName: 'Pay Loc A',
      });
      const agencyB = crmStore.createAgency({ name: 'Pay Agency B', ownerUserId: 'usr_s07_b' });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr_s07_b',
        friendlyName: 'Pay Loc B',
      });

      const tokA = makeToken('usr_s07_a', 'a@pay.test', UserRole.CLIENT);
      const hA = { Authorization: `Bearer ${tokA}`, 'Content-Type': 'application/json' };
      const baseA = `${baseUrl}/api/v1/locations/${locA.id}/payments`;
      const baseB = `${baseUrl}/api/v1/locations/${locB.id}/payments`;

      // Cross-tenant isolation check
      const crossRes = await fetch(`${baseB}/invoices`, { headers: hA });
      assert.equal(crossRes.status, 403);

      // 1. Invoices & Estimates + CSV neutralization + public pay
      const createInvRes = await fetch(`${baseA}/invoices`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          kind: 'estimate',
          title: '=SUM(1,1) Audit Proposal',
          contactName: 'Maria Test',
          contactEmail: 'maria@test.com',
          items: [{ id: 'li_1', name: 'Consulting', quantity: 1, unitPriceCents: 75000, taxPct: 0 }],
        }),
      });
      assert.equal(createInvRes.status, 201);
      const { invoice: estimate } = (await createInvRes.json()) as {
        invoice: { id: string; publicToken: string; amountCents: number };
      };
      assert.equal(estimate.amountCents, 75000);

      const convRes = await fetch(`${baseA}/invoices/${estimate.id}/convert`, {
        method: 'POST',
        headers: hA,
      });
      assert.equal(convRes.status, 201);
      const { invoice: converted } = (await convRes.json()) as {
        invoice: { id: string; kind: string; publicToken: string };
      };
      assert.equal(converted.kind, 'invoice');

      const csvRes = await fetch(`${baseA}/invoices/export`, { headers: hA });
      assert.equal(csvRes.status, 200);
      const csvText = await csvRes.text();
      assert(csvText.includes("'=SUM(1,1) Audit Proposal"), 'CSV formula should be neutralized');

      const pubPayRes = await fetch(`${baseUrl}/api/public/pay/invoice/${converted.publicToken}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: 'pix' }),
      });
      assert.equal(pubPayRes.status, 202);
      const pubPayData = (await pubPayRes.json()) as {
        status: string;
        checkoutSession: { id: string; status: string };
        invoice: { status: string };
      };
      assert.equal(pubPayData.status, 'checkout_session_created');
      assert.equal(pubPayData.checkoutSession.status, 'pending_confirmation');
      assert.notEqual(pubPayData.invoice.status, 'paid');

      // Settle via authenticated staff record-payment (or signed gateway webhook)
      const settleRes = await fetch(`${baseA}/invoices/${converted.id}/record-payment`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ method: 'pix' }),
      });
      assert.equal(settleRes.status, 200);
      const settleData = (await settleRes.json()) as {
        invoice: { status: string };
        transaction: { receiptNumber: string };
      };
      assert.equal(settleData.invoice.status, 'paid');
      assert(settleData.transaction.receiptNumber.startsWith('REC-'));

      // 2. Documents & Contracts + SHA-256 certificate signing
      const createDocRes = await fetch(`${baseA}/documents`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          title: 'Enterprise SLA',
          contactName: 'Carlos Signer',
          contactEmail: 'carlos@sign.test',
          valueCents: 300000,
        }),
      });
      assert.equal(createDocRes.status, 201);
      const { document: doc } = (await createDocRes.json()) as {
        document: { id: string; publicToken: string };
      };

      // Move document to 'waiting_for_others' before public signing (H-03: draft documents cannot be signed publicly)
      const sendDocRes = await fetch(`${baseA}/documents/${doc.id}/status`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ status: 'waiting_for_others' }),
      });
      assert.equal(sendDocRes.status, 200);

      const signRes = await fetch(`${baseUrl}/api/public/pay/document/${doc.publicToken}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: 'Carlos Signer',
          signerEmail: 'carlos@sign.test',
          signatureText: 'Carlos Signer',
        }),
      });
      assert.equal(signRes.status, 200);
      const { document: signedDoc } = (await signRes.json()) as {
        document: { status: string; sha256Hash: string | null };
      };
      assert.equal(signedDoc.status, 'completed');
      assert(signedDoc.sha256Hash && signedDoc.sha256Hash.length === 64);

      // 3. Products + inventory + sync Turbo-Static
      const createProdRes = await fetch(`${baseA}/products`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          title: 'Turbo Plan',
          priceCents: 19900,
          stock: 10,
          includeInOnlineStore: true,
        }),
      });
      assert.equal(createProdRes.status, 201);
      const { product: prod } = (await createProdRes.json()) as {
        product: { id: string; variants: Array<{ id: string; stock: number }> };
      };

      const stockRes = await fetch(
        `${baseA}/products/${prod.id}/variants/${prod.variants[0].id}/stock`,
        {
          method: 'PATCH',
          headers: hA,
          body: JSON.stringify({ stock: 25 }),
        }
      );
      assert.equal(stockRes.status, 200);
      const { product: prodAfter } = (await stockRes.json()) as {
        product: { variants: Array<{ stock: number }> };
      };
      assert.equal(prodAfter.variants[0].stock, 25);

      const syncRes = await fetch(`${baseA}/products/sync-turbo-static`, {
        method: 'POST',
        headers: hA,
      });
      assert.equal(syncRes.status, 200);
      const syncData = (await syncRes.json()) as { syncedCount: number };
      assert(syncData.syncedCount >= 1);

      // 4. Coupons & Gift Cards (partial redeem)
      const cpnRes = await fetch(`${baseA}/coupons`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          name: 'Black Friday',
          code: 'BF30',
          discountType: 'percent',
          discountValue: 30,
        }),
      });
      assert.equal(cpnRes.status, 201);

      const gcRes = await fetch(`${baseA}/gift-cards`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          name: 'Holiday Card',
          recipientEmail: 'gift@test.com',
          amountCents: 10000,
        }),
      });
      assert.equal(gcRes.status, 201);
      const { giftCard: gc } = (await gcRes.json()) as {
        giftCard: { id: string; code: string; balanceCents: number };
      };
      assert(gc.code.startsWith('GC-'));
      const redeemRes = await fetch(`${baseA}/gift-cards/${gc.id}/redeem`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ amountCents: 4000, note: 'Order 1' }),
      });
      assert.equal(redeemRes.status, 200);
      const { giftCard: gcAfter } = (await redeemRes.json()) as {
        giftCard: { balanceCents: number };
      };
      assert.equal(gcAfter.balanceCents, 6000);

      // 5. Integrations AES-256-GCM secret masking (Asaas + Stripe)
      const rawKey = 'asaas_prod_secret_key_998877665544';
      const intPatch = await fetch(`${baseA}/integrations/asaas`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ enabled: true, mode: 'live', apiKey: rawKey }),
      });
      assert.equal(intPatch.status, 200);
      const intText = await intPatch.text();
      assert(!intText.includes(rawKey), 'Raw gateway API key must never be returned');
      const intData = JSON.parse(intText) as {
        integration: { enabled: boolean; hasCredentials: boolean; maskedKey: string | null };
      };
      assert.equal(intData.integration.enabled, true);
      assert.equal(intData.integration.hasCredentials, true);
      assert(intData.integration.maskedKey && intData.integration.maskedKey.endsWith('5544'));

      // 6. Turbo-Static HMAC Checkout Webhook (step1 -> abandoned checkout, order -> orders + txn)
      const tsHeader = String(Math.floor(Date.now() / 1000));
      const webhookPayload = JSON.stringify({
        eventId: 'evt_s07_001',
        eventType: 'checkout.step1_captured',
        locationId: locA.id,
        data: {
          name: 'Lead Checkout',
          email: 'lead@checkout.test',
          phone: '+5511999998888',
          amountCents: 9900,
          source: 'funnel',
        },
      });
      const sig = signTurboStaticWebhookPayload('test-s07-secret', tsHeader, webhookPayload);
      const whRes = await fetch(`${baseUrl}/api/v1/webhooks/turbo-static`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-turbo-timestamp': tsHeader,
          'x-turbo-signature': sig,
          'x-turbo-event-id': 'evt_s07_001',
          'x-turbo-event-type': 'checkout.step1_captured',
          'x-turbo-location-id': locA.id,
        },
        body: webhookPayload,
      });
      assert.equal(whRes.status, 200);

      const ordListRes = await fetch(`${baseA}/orders`, { headers: hA });
      assert.equal(ordListRes.status, 200);
      const ordData = (await ordListRes.json()) as {
        abandonedCheckouts: Array<{ contactEmail: string }>;
        orders: Array<{ id: string }>;
      };
      assert(ordData.abandonedCheckouts.some((a) => a.contactEmail === 'lead@checkout.test'));

      // 7. QA-05 full CRUD coverage (PATCH + DELETE + 404/cross-tenant) across S07 entities
      // Documents: completed/sealed doc stays immutable (H-03); draft doc supports full PATCH + DELETE
      const sealedPatch = await fetch(`${baseA}/documents/${doc.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ title: 'Tampered SLA', valueCents: 999999 }),
      });
      assert.equal(sealedPatch.status, 200);
      const { document: sealedDocAfter } = (await sealedPatch.json()) as {
        document: { title: string; valueCents: number };
      };
      assert.equal(sealedDocAfter.title, 'Enterprise SLA');
      assert.equal(sealedDocAfter.valueCents, 300000);

      const createDraftDocRes = await fetch(`${baseA}/documents`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          title: 'Enterprise SLA Draft',
          contactName: 'Carlos Draft',
          contactEmail: 'carlos@draft.test',
          valueCents: 300000,
        }),
      });
      assert.equal(createDraftDocRes.status, 201);
      const { document: draftDoc } = (await createDraftDocRes.json()) as {
        document: { id: string };
      };

      const docPatch = await fetch(`${baseA}/documents/${draftDoc.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ title: 'Enterprise SLA v2', valueCents: 350000 }),
      });
      assert.equal(docPatch.status, 200);
      const { document: docUpdated } = (await docPatch.json()) as {
        document: { title: string; valueCents: number };
      };
      assert.equal(docUpdated.title, 'Enterprise SLA v2');
      assert.equal(docUpdated.valueCents, 350000);
      assert.equal(
        (await fetch(`${baseB}/documents/${draftDoc.id}`, { method: 'DELETE', headers: hA })).status,
        403
      );
      assert.equal(
        (await fetch(`${baseA}/documents/${draftDoc.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );
      assert.equal(
        (await fetch(`${baseA}/documents/nonexistent_doc`, { method: 'DELETE', headers: hA })).status,
        404
      );

      // Products: PATCH + DELETE
      const prodPatch = await fetch(`${baseA}/products/${prod.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ title: 'Turbo Plan Pro', priceCents: 24900 }),
      });
      assert.equal(prodPatch.status, 200);
      const { product: prodUpdated } = (await prodPatch.json()) as {
        product: {
          title: string;
          prices: Array<{ amountCents: number }>;
          variants: Array<{ priceCents: number }>;
        };
      };
      assert.equal(prodUpdated.title, 'Turbo Plan Pro');
      assert.equal(prodUpdated.prices[0].amountCents, 24900);
      assert.equal(prodUpdated.variants[0].priceCents, 24900);

      // Collections: POST + PATCH + DELETE
      const colCreate = await fetch(`${baseA}/collections`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'SaaS Plans' }),
      });
      assert.equal(colCreate.status, 201);
      const { collection: col } = (await colCreate.json()) as { collection: { id: string } };
      const colPatch = await fetch(`${baseA}/collections/${col.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Enterprise Plans' }),
      });
      assert.equal(colPatch.status, 200);
      assert.equal(
        (await fetch(`${baseA}/collections/${col.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );
      assert.equal(
        (await fetch(`${baseA}/collections/missing_col`, { method: 'DELETE', headers: hA })).status,
        404
      );

      // Coupons: PATCH + DELETE
      const { coupon: cpn } = (await cpnRes.json()) as { coupon: { id: string } };
      const cpnPatch = await fetch(`${baseA}/coupons/${cpn.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Black Friday VIP', discountValue: 35, status: 'expired' }),
      });
      assert.equal(cpnPatch.status, 200);
      const { coupon: cpnUpdated } = (await cpnPatch.json()) as {
        coupon: { name: string; discountValue: number; status: string };
      };
      assert.equal(cpnUpdated.name, 'Black Friday VIP');
      assert.equal(cpnUpdated.discountValue, 35);
      assert.equal(cpnUpdated.status, 'expired');
      assert.equal(
        (await fetch(`${baseA}/coupons/${cpn.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );

      // Gift Cards: PATCH + DELETE
      const gcPatch = await fetch(`${baseA}/gift-cards/${gc.id}`, {
        method: 'PATCH',
        headers: hA,
        body: JSON.stringify({ name: 'Holiday VIP Card', balanceCents: 7500 }),
      });
      assert.equal(gcPatch.status, 200);
      const { giftCard: gcUpdated } = (await gcPatch.json()) as {
        giftCard: { name: string; balanceCents: number };
      };
      assert.equal(gcUpdated.name, 'Holiday VIP Card');
      assert.equal(gcUpdated.balanceCents, 7500);
      assert.equal(
        (await fetch(`${baseA}/gift-cards/${gc.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );

      // Subscriptions: list + PATCH + DELETE
      const subsRes = await fetch(`${baseA}/subscriptions`, { headers: hA });
      assert.equal(subsRes.status, 200);
      const { subscriptions } = (await subsRes.json()) as {
        subscriptions: Array<{ id: string }>;
      };
      if (subscriptions.length > 0) {
        const subId = subscriptions[0].id;
        const subPatch = await fetch(`${baseA}/subscriptions/${subId}`, {
          method: 'PATCH',
          headers: hA,
          body: JSON.stringify({ status: 'paused' }),
        });
        assert.equal(subPatch.status, 200);
        assert.equal(
          (await fetch(`${baseA}/subscriptions/${subId}`, { method: 'DELETE', headers: hA })).status,
          200
        );
      }
      assert.equal(
        (await fetch(`${baseA}/subscriptions/missing_sub`, { method: 'DELETE', headers: hA })).status,
        404
      );

      // Orders: DELETE (missing -> 404, existing -> 200)
      assert.equal(
        (await fetch(`${baseA}/orders/missing_order`, { method: 'DELETE', headers: hA })).status,
        404
      );
      if (ordData.orders.length > 0) {
        assert.equal(
          (await fetch(`${baseA}/orders/${ordData.orders[0].id}`, { method: 'DELETE', headers: hA })).status,
          200
        );
      }

      // Product DELETE cleanup
      assert.equal(
        (await fetch(`${baseA}/products/${prod.id}`, { method: 'DELETE', headers: hA })).status,
        200
      );
    } finally {
      server.close();
    }
  });
});
