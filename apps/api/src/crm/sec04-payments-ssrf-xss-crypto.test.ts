import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import { UserRole } from '@kore-base/shared';
import { createCrmFoundationRouter } from '../routes/crm-foundation';
import { createCrmS06Router } from '../routes/crm-s06';
import { createCrmS07Router, createPublicPaymentsRouter } from '../routes/crm-s07';
import { createCrmS08Router, createPublicWorkflowWebhookRouter } from '../routes/crm-s08';
import { createCrmS09Router } from '../routes/crm-s09';
import { createCrmS10Router, createPublicS10Router } from '../routes/crm-s10';
import { createCrmS11Router, createPublicS11Router } from '../routes/crm-s11';
import { createCrmS12Router } from '../routes/crm-s12';
import { crmStore } from '../db/crm-store';
import { crmS06Store } from '../db/crm-s06-store';
import { crmS07Store } from '../db/crm-s07-store';
import { crmS08Store } from '../db/crm-s08-store';
import { crmS09Store } from '../db/crm-s09-store';
import { crmS10Store } from '../db/crm-s10-store';
import { crmS11Store } from '../db/crm-s11-store';
import { crmS12Store } from '../db/crm-s12-store';
import {
  decryptSecretAtRest,
  encryptSecretAtRest,
  sanitizeCsvCell,
  signWebhookPayload,
  timingSafeEqualHex,
} from '../security/crypto-shield';
import {
  assertSafeOutboundUrl,
  isPrivateOrReservedIp,
  isSafeLogoUrl,
  isSafeOutboundUrlSync,
} from '../security/ssrf-guard';

interface TestAuthReq extends Request {
  auth?: { sub: string; email: string; role: UserRole; tokenVersion: number };
}

function fakeRequireAuth(req: TestAuthReq, res: Response, next: NextFunction): void {
  const sub = String(req.headers['x-test-sub'] || '').trim();
  const email = String(req.headers['x-test-email'] || '').trim();
  const role = (String(req.headers['x-test-role'] || '').trim() || UserRole.CLIENT) as UserRole;
  if (!sub || !email) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  req.auth = { sub, email, role, tokenVersion: 0 };
  next();
}

const TEST_PAY_WEBHOOK_SECRET = 'sec04-test-payment-webhook-secret-998877';

async function startTestServer() {
  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    })
  );
  app.use('/api/v1', createCrmFoundationRouter(fakeRequireAuth));
  app.use('/api/v1', createCrmS06Router(fakeRequireAuth));
  app.use('/api/v1', createCrmS07Router(fakeRequireAuth));
  app.use('/api/v1', createCrmS08Router(fakeRequireAuth));
  app.use('/api/v1', createCrmS09Router(fakeRequireAuth));
  app.use('/api/v1', createCrmS10Router(fakeRequireAuth));
  app.use('/api/v1', createCrmS11Router(fakeRequireAuth));
  app.use('/api/v1', createCrmS12Router(fakeRequireAuth));
  app.use('/api/public/pay', createPublicPaymentsRouter({ webhookSecret: TEST_PAY_WEBHOOK_SECRET }));
  app.use('/api/public/wf', createPublicWorkflowWebhookRouter());
  app.use('/api/public', createPublicS10Router());
  app.use('/api/public', createPublicS11Router());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

function authHeaders(sub: string, email: string, role: UserRole = UserRole.CLIENT) {
  return {
    'Content-Type': 'application/json',
    'x-test-sub': sub,
    'x-test-email': email,
    'x-test-role': role,
  };
}

describe('SEC-04: Payments, Webhooks, SSRF, XSS, Mass Assignment & Crypto Hardening', () => {
  it('C-04: public invoice pay only creates pending checkout session; settlement requires signed webhook + anti-replay; wallet credits require ADMIN', async () => {
    crmStore.resetForTest(true);
    crmS07Store.resetForTest(true);

    const ownerId = 'usr_sec04_owner';
    const agency = crmStore.createAgency({ name: 'Sec04 Agency', ownerUserId: ownerId });
    const loc = crmStore.createLocation({
      agencyId: agency.id,
      ownerUserId: ownerId,
      friendlyName: 'Sec04 Location',
    });

    const { server, baseUrl } = await startTestServer();
    try {
      const hOwner = authHeaders(ownerId, 'owner@sec04.test', UserRole.CLIENT);
      const hAdmin = authHeaders('usr_sec04_sysadmin', 'admin@sec04.test', UserRole.ADMIN);

      // 1. Create invoice
      const createInv = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/payments/invoices`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({
          title: 'Growth Retainer',
          contactName: 'Joao Client',
          contactEmail: 'joao@client.test',
          items: [{ name: 'Retainer', quantity: 1, unitPriceCents: 150000 }],
        }),
      });
      assert.equal(createInv.status, 201);
      const { invoice } = (await createInv.json()) as {
        invoice: { id: string; publicToken: string; status: string };
      };
      // M-04: >= 128-bit entropy token (inv_ + 32 hex chars)
      assert.match(invoice.publicToken, /^inv_[0-9a-f]{32}$/);

      // Public GET strips PII (locationId, contactEmail)
      const pubGet = await fetch(`${baseUrl}/api/public/pay/invoice/${invoice.publicToken}`);
      assert.equal(pubGet.status, 200);
      const pubGetData = (await pubGet.json()) as { invoice: Record<string, unknown> };
      assert.equal(pubGetData.invoice.locationId, undefined);
      assert.equal(pubGetData.invoice.contactEmail, undefined);

      // Unauthenticated POST /pay MUST NOT mark invoice paid
      const pubPay = await fetch(`${baseUrl}/api/public/pay/invoice/${invoice.publicToken}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: 'pix' }),
      });
      assert.equal(pubPay.status, 202);
      const pubPayJson = (await pubPay.json()) as {
        status: string;
        checkoutSession: { id: string; status: string };
        invoice: { status: string };
      };
      assert.equal(pubPayJson.status, 'checkout_session_created');
      assert.equal(pubPayJson.checkoutSession.status, 'pending_confirmation');
      assert.notEqual(pubPayJson.invoice.status, 'paid');

      // Unsigned webhook confirmation rejected (401)
      const webhookPayload = JSON.stringify({
        checkoutSessionId: pubPayJson.checkoutSession.id,
        method: 'pix',
      });
      const badWh = await fetch(`${baseUrl}/api/public/pay/webhook/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': String(Math.floor(Date.now() / 1000)),
          'x-webhook-signature': 'invalid-sig',
        },
        body: webhookPayload,
      });
      assert.equal(badWh.status, 401);

      // Valid signed webhook settles the invoice
      const ts = Math.floor(Date.now() / 1000);
      const sig = signWebhookPayload(webhookPayload, TEST_PAY_WEBHOOK_SECRET, ts);
      const okWh = await fetch(`${baseUrl}/api/public/pay/webhook/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': String(ts),
          'x-webhook-signature': sig,
        },
        body: webhookPayload,
      });
      assert.equal(okWh.status, 200);
      const okWhJson = (await okWh.json()) as { invoice: { status: string }; transaction: { receiptNumber: string } };
      assert.equal(okWhJson.invoice.status, 'paid');
      assert(okWhJson.transaction.receiptNumber.startsWith('REC-'));

      // Replay of same signed webhook rejected (409)
      const replayWh = await fetch(`${baseUrl}/api/public/pay/webhook/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': String(ts),
          'x-webhook-signature': sig,
        },
        body: webhookPayload,
      });
      assert.equal(replayWh.status, 409);

      // 2. Wallet credit restriction: non-ADMIN cannot mint free credits
      const freeCreditRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/wallet/transactions`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({ type: 'topup', amountCents: 999900, description: 'Free money' }),
      });
      assert.equal(freeCreditRes.status, 403);

      const disguisedCredit = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/wallet/transactions`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({ type: 'sms_usage', amountCents: 50000, description: 'Positive deduction trick' }),
      });
      assert.equal(disguisedCredit.status, 403);

      // ADMIN can grant topup credit
      const adminCredit = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/wallet/transactions`, {
        method: 'POST',
        headers: hAdmin,
        body: JSON.stringify({ type: 'topup', amountCents: 10000, description: 'Verified Stripe Topup' }),
      });
      assert.equal(adminCredit.status, 201);

      // Location owner can still record negative usage deductions
      const debitRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/wallet/transactions`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({ type: 'sms_usage', amountCents: -100, description: 'SMS usage' }),
      });
      assert.equal(debitRes.status, 201);
    } finally {
      server.close();
    }
  });

  it('H-02: workflow inbound webhook enforces published status, ReplayGuard, and fails closed on corrupted HMAC secret', async () => {
    crmStore.resetForTest(true);
    crmS08Store.resetForTest(true);

    const ownerId = 'usr_sec04_wf';
    const agency = crmStore.createAgency({ name: 'WF Agency', ownerUserId: ownerId });
    const loc = crmStore.createLocation({
      agencyId: agency.id,
      ownerUserId: ownerId,
      friendlyName: 'WF Location',
    });

    const { server, baseUrl } = await startTestServer();
    try {
      const hOwner = authHeaders(ownerId, 'wf@sec04.test', UserRole.CLIENT);

      const createWf = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/automation/workflows`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({ name: 'Secure Inbound WF', status: 'draft' }),
      });
      assert.equal(createWf.status, 201);
      const { workflow: wf } = (await createWf.json()) as {
        workflow: { id: string; inboundWebhookToken: string };
      };
      // M-04: >= 128-bit entropy token (wf_ + 32 hex chars)
      assert.match(wf.inboundWebhookToken, /^wf_[0-9a-f]{32}$/);

      // Draft workflow MUST reject public webhook (403)
      const draftHook = await fetch(`${baseUrl}/api/public/wf/${wf.inboundWebhookToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Draft Trigger' }),
      });
      assert.equal(draftHook.status, 403);

      // Publish & set HMAC secret
      const rawSecret = 'whsec_sec04_strong_hmac_secret_12345';
      const pubRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/automation/workflows/${wf.id}`, {
        method: 'PATCH',
        headers: hOwner,
        body: JSON.stringify({ status: 'published', inboundHmacSecret: rawSecret }),
      });
      assert.equal(pubRes.status, 200);

      const bodyStr = JSON.stringify({ name: 'Valid Lead', email: 'lead@sec04.test' });
      const ts = Math.floor(Date.now() / 1000);
      const sig = signWebhookPayload(bodyStr, rawSecret, ts);

      const okRes = await fetch(`${baseUrl}/api/public/wf/${wf.inboundWebhookToken}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': String(ts),
          'x-webhook-signature': sig,
        },
        body: bodyStr,
      });
      assert.equal(okRes.status, 200);

      // Replay of same timestamp+signature MUST return 409
      const replayRes = await fetch(`${baseUrl}/api/public/wf/${wf.inboundWebhookToken}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': String(ts),
          'x-webhook-signature': sig,
        },
        body: bodyStr,
      });
      assert.equal(replayRes.status, 409);

      // Simulate corrupted ciphertext in store -> MUST fail closed (500), never bypass HMAC!
      const internalState = (crmS08Store as unknown as {
        state: { workflows: Array<{ id: string; encryptedInboundHmacSecret: string | null }> };
      }).state;
      const targetWf = internalState.workflows.find((w) => w.id === wf.id)!;
      targetWf.encryptedInboundHmacSecret = 'gcm2$corrupted$ciphertext$badtag';

      const failClosedRes = await fetch(`${baseUrl}/api/public/wf/${wf.inboundWebhookToken}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': String(ts + 1),
          'x-webhook-signature': 'anything',
        },
        body: bodyStr,
      });
      assert.equal(failClosedRes.status, 500);
    } finally {
      server.close();
    }
  });

  it('H-03: public document signing blocks drafts, unknown signers, re-signing, and freezes sha256Hash without leaking PII', async () => {
    crmStore.resetForTest(true);
    crmS07Store.resetForTest(true);

    const ownerId = 'usr_sec04_doc';
    const agency = crmStore.createAgency({ name: 'Doc Agency', ownerUserId: ownerId });
    const loc = crmStore.createLocation({
      agencyId: agency.id,
      ownerUserId: ownerId,
      friendlyName: 'Doc Location',
    });

    const { server, baseUrl } = await startTestServer();
    try {
      const hOwner = authHeaders(ownerId, 'doc@sec04.test', UserRole.CLIENT);

      const createDoc = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/payments/documents`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({
          title: 'Master Services Agreement',
          contactName: 'Alice Signer',
          contactEmail: 'alice@signer.test',
          valueCents: 500000,
        }),
      });
      assert.equal(createDoc.status, 201);
      const { document: doc } = (await createDoc.json()) as {
        document: { id: string; publicToken: string };
      };
      assert.match(doc.publicToken, /^doc_[0-9a-f]{32}$/);

      // Draft document cannot be signed publicly
      const draftSign = await fetch(`${baseUrl}/api/public/pay/document/${doc.publicToken}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signerName: 'Alice Signer', signerEmail: 'alice@signer.test' }),
      });
      assert.equal(draftSign.status, 409);

      // Move to waiting_for_others
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/locations/${loc.id}/payments/documents/${doc.id}/status`, {
            method: 'PATCH',
            headers: hOwner,
            body: JSON.stringify({ status: 'waiting_for_others' }),
          })
        ).status,
        200
      );

      // Unauthorized third-party email cannot fall back to signers[0]
      const spoofSign = await fetch(`${baseUrl}/api/public/pay/document/${doc.publicToken}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signerName: 'Eve Attacker', signerEmail: 'eve@attacker.test' }),
      });
      assert.equal(spoofSign.status, 403);

      // Legitimate signer signs once
      const okSign = await fetch(`${baseUrl}/api/public/pay/document/${doc.publicToken}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: 'Alice Signer',
          signerEmail: 'alice@signer.test',
          signatureText: 'Alice Signer',
        }),
      });
      assert.equal(okSign.status, 200);
      const signedBody = (await okSign.json()) as {
        document: {
          status: string;
          sha256Hash: string;
          certificateIssuedAt: string;
          locationId?: string;
          signers: Array<{ email?: string; ipAddress?: string }>;
        };
      };
      assert.equal(signedBody.document.status, 'completed');
      assert.equal(signedBody.document.sha256Hash.length, 64);
      // Public DTO strips PII
      assert.equal(signedBody.document.locationId, undefined);
      assert.equal(signedBody.document.signers[0]?.email, undefined);
      assert.equal(signedBody.document.signers[0]?.ipAddress, undefined);

      // Attempted public re-signing MUST fail (409) and preserve hash
      const resign = await fetch(`${baseUrl}/api/public/pay/document/${doc.publicToken}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: 'Tamper',
          signerEmail: 'alice@signer.test',
          signatureText: 'Tampered Sig',
        }),
      });
      assert.equal(resign.status, 409);

      const getAfter = await fetch(`${baseUrl}/api/public/pay/document/${doc.publicToken}`);
      const getAfterJson = (await getAfter.json()) as {
        document: { sha256Hash: string; certificateIssuedAt: string };
      };
      assert.equal(getAfterJson.document.sha256Hash, signedBody.document.sha256Hash);
      assert.equal(getAfterJson.document.certificateIssuedAt, signedBody.document.certificateIssuedAt);
    } finally {
      server.close();
    }
  });

  it('H-04: centralized SSRF guard blocks IPv6 brackets, IPv4-mapped, CGNAT, loopback, DNS rebinding & llm-gateway enforces redirect:error', async () => {
    // Unit checks on IP & URL guards
    const blockedUrls = [
      'http://[::1]/admin',
      'https://[::1]:8080/v1',
      'http://[::ffff:127.0.0.1]/secret',
      'http://[::ffff:169.254.169.254]/latest/meta-data',
      'http://[::ffff:7f00:1]/secret',
      'http://[fe80::1]/link-local',
      'http://[fc00::1]/ula',
      'http://0.0.0.0/',
      'http://100.64.0.1/cgnat',
      'http://127.0.0.1/local',
      'http://10.0.0.5/internal',
      'http://172.16.0.9/private',
      'http://192.168.1.1/lan',
      'http://169.254.169.254/latest/meta-data',
      'http://metadata.google.internal/computeMetadata/v1/',
      'javascript:alert(1)',
      'file:///etc/passwd',
    ];
    for (const u of blockedUrls) {
      assert.equal(isSafeOutboundUrlSync(u, { allowHttp: true }), false, `Expected SSRF guard to block ${u}`);
    }
    assert.equal(isPrivateOrReservedIp('::ffff:169.254.169.254'), true);
    assert.equal(isPrivateOrReservedIp('100.100.100.200'), true);
    assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);
    assert.equal(isSafeOutboundUrlSync('https://api.example.com/v1', { allowHttp: false }), true);

    // DNS rebinding defense
    await assert.rejects(
      () =>
        assertSafeOutboundUrl('https://rebind.attacker.example/v1', {
          allowHttp: false,
          resolveDns: true,
          dnsLookup: async () => [{ address: '169.254.169.254', family: 4 }],
        }),
      /blocked|privado|interno|private/i
    );
    const safeResolved = await assertSafeOutboundUrl('https://api.example.com/v1', {
      allowHttp: false,
      resolveDns: true,
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
    });
    assert.equal(safeResolved, 'https://api.example.com/v1');

    // Route enforcement in S06 (trigger links), S08 (workflow webhooks), S09 (KB URLs)
    crmStore.resetForTest(true);
    crmS06Store.resetForTest(true);
    crmS08Store.resetForTest(true);
    crmS09Store.resetForTest(true);

    const ownerId = 'usr_sec04_ssrf';
    const agency = crmStore.createAgency({ name: 'SSRF Agency', ownerUserId: ownerId });
    const loc = crmStore.createLocation({
      agencyId: agency.id,
      ownerUserId: ownerId,
      friendlyName: 'SSRF Location',
    });

    const { server, baseUrl } = await startTestServer();
    try {
      const hOwner = authHeaders(ownerId, 'ssrf@sec04.test', UserRole.CLIENT);

      // S06 trigger link blocks IPv6 loopback & CGNAT
      const badTl = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/trigger-links`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({ name: 'Evil Link', redirectUrl: 'http://[::ffff:169.254.169.254]/meta' }),
      });
      assert.equal(badTl.status, 400);

      // S08 workflow custom_webhook blocks IPv6 bracket loopback
      const badWf = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/automation/workflows`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({
          name: 'SSRF WF',
          nodes: [
            {
              id: 'n1',
              type: 'custom_webhook',
              label: 'Hook',
              category: 'integrations',
              enabled: true,
              config: { url: 'http://[::1]:9000/internal' },
            },
          ],
        }),
      });
      assert.equal(badWf.status, 400);

      // S09 KB source blocks CGNAT
      const kbList = crmS09Store.listKnowledgeBases(loc.id);
      const badKbSrc = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/ai-agents/knowledge-bases/${kbList[0].id}/sources`,
        {
          method: 'POST',
          headers: hOwner,
          body: JSON.stringify({ type: 'url', label: 'Internal', contentOrUrl: 'http://100.64.0.10/secret' }),
        }
      );
      assert.equal(badKbSrc.status, 400);
    } finally {
      server.close();
    }

    // Verify llm-gateway.ts enforces redirect: 'error' on every fetch() call
    const gatewaySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/llm-gateway.ts'),
      'utf8'
    );
    const fetchMatches = [...gatewaySrc.matchAll(/await fetch\(/g)];
    assert(fetchMatches.length >= 6, 'Expected at least 6 fetch calls in llm-gateway.ts');
    const redirectErrorMatches = [...gatewaySrc.matchAll(/redirect:\s*'error'/g)];
    assert.equal(
      redirectErrorMatches.length,
      fetchMatches.length,
      'Every fetch() call in llm-gateway.ts must set redirect: "error"'
    );
  });

  it('H-08: blocks XSS in chat widget / email templates / logoUrl, blocks mass assignment in agency settings, and restricts planTier to ADMIN', async () => {
    crmStore.resetForTest(true);
    crmS10Store.resetForTest(true);
    crmS12Store.resetForTest(true);

    const ownerId = 'usr_sec04_xss';
    const agency = crmStore.createAgency({ name: 'XSS Agency', ownerUserId: ownerId });
    const loc = crmStore.createLocation({
      agencyId: agency.id,
      ownerUserId: ownerId,
      friendlyName: 'XSS Location',
    });

    const { server, baseUrl } = await startTestServer();
    try {
      const hOwner = authHeaders(ownerId, 'xss@sec04.test', UserRole.CLIENT);
      const hAdmin = authHeaders('usr_sec04_admin2', 'admin2@sec04.test', UserRole.ADMIN);

      // Chat widget rejects XSS in brandColor & invalid position
      const badColor = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/sites/chat-widget`, {
        method: 'PUT',
        headers: hOwner,
        body: JSON.stringify({ brandColor: '#fff" onload="alert(1)' }),
      });
      assert.equal(badColor.status, 400);

      const badPos = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/sites/chat-widget`, {
        method: 'PUT',
        headers: hOwner,
        body: JSON.stringify({ position: 'right"><script>alert(1)</script>' }),
      });
      assert.equal(badPos.status, 400);

      // Email template sanitizes <script>, onerror, javascript: href
      const tplRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/marketing/emails/templates`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({
          name: 'Safe Promo',
          subject: 'Hi',
          mode: 'html',
          bodyHtml:
            '<p>Hello</p><script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">Click</a>',
        }),
      });
      assert.equal(tplRes.status, 201);
      const { template } = (await tplRes.json()) as { template: { bodyHtml: string } };
      assert(!template.bodyHtml.includes('<script'), 'script tag must be stripped');
      assert(!/onerror\s*=/i.test(template.bodyHtml), 'inline event handler must be stripped');
      assert(!/javascript:/i.test(template.bodyHtml), 'javascript: URI must be neutralized');
      assert(template.bodyHtml.includes('<p>Hello</p>'), 'safe HTML must be preserved');

      // logoUrl validation across brand-board, location, agency
      assert.equal(isSafeLogoUrl('javascript:alert(1)'), false);
      assert.equal(isSafeLogoUrl('data:text/html,<script>alert(1)</script>'), false);
      assert.equal(isSafeLogoUrl('https://cdn.example.com/logo.png'), true);
      assert.equal(isSafeLogoUrl('/uploads/logo.png'), true);

      const badBb = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/marketing/brand-board`, {
        method: 'PUT',
        headers: hOwner,
        body: JSON.stringify({ logoLightUrl: 'javascript:alert(1)', syncTurboStatic: false }),
      });
      assert.equal(badBb.status, 400);

      const badLocLogo = await fetch(`${baseUrl}/api/v1/locations/${loc.id}`, {
        method: 'PATCH',
        headers: hOwner,
        body: JSON.stringify({ logoUrl: 'data:text/html;base64,PHNjcmlwdD4=' }),
      });
      assert.equal(badLocLogo.status, 400);

      // Agency planTier cannot be self-upgraded by non-ADMIN
      const badPlan = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}`, {
        method: 'PATCH',
        headers: hOwner,
        body: JSON.stringify({ planTier: 'saas_pro_497' }),
      });
      assert.equal(badPlan.status, 403);

      const okPlan = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}`, {
        method: 'PATCH',
        headers: hAdmin,
        body: JSON.stringify({ planTier: 'saas_pro_497' }),
      });
      assert.equal(okPlan.status, 200);

      // Agency settings mass assignment cannot forge stripeConnected / customMenuLinks / announcements
      const massRes = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/settings`, {
        method: 'PUT',
        headers: hOwner,
        body: JSON.stringify({
          companyName: 'Legit Name',
          stripeConnected: true,
          stripeAccountMasked: 'acct_forged',
          customMenuLinks: [{ id: 'forged', title: 'XSS', url: 'javascript:alert(1)', openMode: 'new_tab', visibility: 'all', enabled: true }],
          announcements: [{ id: 'forged', title: 'Pwned', body: 'x', placement: 'banner', createdAt: new Date().toISOString() }],
          agencyId: 'agn_other',
        }),
      });
      assert.equal(massRes.status, 200);
      const { settings } = (await massRes.json()) as {
        settings: {
          agencyId: string;
          companyName: string;
          stripeConnected: boolean;
          stripeAccountMasked: string | null;
          customMenuLinks: Array<{ id: string }>;
          announcements: Array<{ id: string }>;
        };
      };
      assert.equal(settings.agencyId, agency.id);
      assert.equal(settings.companyName, 'Legit Name');
      assert.equal(settings.stripeConnected, false);
      assert.equal(settings.stripeAccountMasked, null);
      assert(!settings.customMenuLinks.some((l) => l.id === 'forged'));
      assert(!settings.announcements.some((a) => a.id === 'forged'));
    } finally {
      server.close();
    }
  });

  it('M-03, M-04, L-01, L-02-CRYPTO: domain-separated encryption, >=128-bit tokens without PII, unified CSV guard, timingSafeEqual', async () => {
    // M-03: Domain-separated encryption (gcm2$) + backwards compatibility with legacy (gcm$)
    const masterKey = 'master-encryption-key-separate-from-jwt-2026';
    const legacyJwtSecret = 'legacy-jwt-secret-key-2025';
    const c2 = encryptSecretAtRest('super-secret-api-key', masterKey, 'llm');
    assert(c2.startsWith('gcm2$'), 'Expected domain-separated gcm2$ ciphertext');
    assert.equal(decryptSecretAtRest(c2, masterKey, { domain: 'llm' }), 'super-secret-api-key');
    assert.equal(decryptSecretAtRest(c2, masterKey, { domain: 'totp' }), null, 'Cross-domain decryption must fail');

    const legacyCipher = encryptSecretAtRest('old-secret-value', legacyJwtSecret);
    assert(legacyCipher.startsWith('gcm$'));
    assert.equal(
      decryptSecretAtRest(legacyCipher, masterKey, { domain: 'llm', fallbackSecret: legacyJwtSecret }),
      'old-secret-value',
      'Legacy gcm$ ciphertext must remain decryptable via fallbackSecret'
    );

    // L-01: Unified CSV formula injection & newline stripping
    assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
    assert.equal(sanitizeCsvCell('   +CMD("calc")'), `"'   +CMD(""calc"")"`);
    assert.equal(sanitizeCsvCell('\t@HYPERLINK("http://evil")'), `"'\t@HYPERLINK(""http://evil"")"`);
    assert.equal(sanitizeCsvCell('Line1\r\n=EVIL'), `"Line1 =EVIL"`);
    assert.equal(sanitizeCsvCell('Normal text'), `"Normal text"`);

    // L-02-CRYPTO: Constant-time hex equality & repository.ts check
    assert.equal(timingSafeEqualHex('a'.repeat(64), 'a'.repeat(64)), true);
    assert.equal(timingSafeEqualHex('a'.repeat(64), 'b'.repeat(64)), false);
    assert.equal(timingSafeEqualHex('abc', 'abcd'), false);

    const repoSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/db/repository.ts'), 'utf8');
    assert(repoSrc.includes('timingSafeEqualHex'), 'repository.ts must use timingSafeEqualHex for SHA-256 digests');

    // M-04: High-entropy tokens + minimal public DTOs in S10 & S11
    crmStore.resetForTest(true);
    crmS10Store.resetForTest(true);
    crmS11Store.resetForTest(true);

    const ownerId = 'usr_sec04_pii';
    const agency = crmStore.createAgency({ name: 'PII Agency', ownerUserId: ownerId });
    const loc = crmStore.createLocation({
      agencyId: agency.id,
      ownerUserId: ownerId,
      friendlyName: 'PII Location',
    });

    const { server, baseUrl } = await startTestServer();
    try {
      const hOwner = authHeaders(ownerId, 'pii@sec04.test', UserRole.CLIENT);

      const auditRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/marketing/prospecting`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({ businessName: 'Acme Clinic', website: 'https://acme.example', city: 'SP' }),
      });
      assert.equal(auditRes.status, 201);
      const { audit } = (await auditRes.json()) as { audit: { shareSlug: string } };
      assert.match(audit.shareSlug, /^audit-[0-9a-f]{32}$/);
      const pubAudit = (await (await fetch(`${baseUrl}/api/public/audit/${audit.shareSlug}`)).json()) as {
        audit: Record<string, unknown>;
      };
      assert.equal(pubAudit.audit.locationId, undefined);

      const credRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/memberships/credentials`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({
          kind: 'certificate',
          title: 'Security Pro',
          recipientName: 'Maria',
          recipientEmail: 'maria-private@example.com',
          courseTitle: 'AppSec 101',
        }),
      });
      assert.equal(credRes.status, 201);
      const { credential } = (await credRes.json()) as { credential: { verificationCode: string } };
      assert.match(credential.verificationCode, /^CERT-[0-9A-F]{32}$/);
      const pubCred = (
        await (await fetch(`${baseUrl}/api/public/verify/certificate/${credential.verificationCode}`)).json()
      ) as { valid: boolean; credential: Record<string, unknown> };
      assert.equal(pubCred.valid, true);
      assert.equal(pubCred.credential.locationId, undefined);
      assert.equal(pubCred.credential.recipientEmail, undefined);

      const vtRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/reputation/video-testimonials`, {
        method: 'POST',
        headers: hOwner,
        body: JSON.stringify({ title: 'Case Study', submitterName: 'Pedro' }),
      });
      assert.equal(vtRes.status, 201);
      const { testimonial } = (await vtRes.json()) as { testimonial: { shareSlug: string } };
      assert.match(testimonial.shareSlug, /^vt-[0-9a-f]{32}$/);
      const pubVt = (await (await fetch(`${baseUrl}/api/public/video-testimonial/${testimonial.shareSlug}`)).json()) as {
        testimonial: Record<string, unknown>;
      };
      assert.equal(pubVt.testimonial.locationId, undefined);
    } finally {
      server.close();
    }
  });
});
