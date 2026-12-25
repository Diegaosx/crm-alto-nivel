import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, it } from 'node:test';
import express from 'express';
import { UserRole, UserStatus } from '@kore-base/shared';
import { env } from '../config/env';
import { crmStore } from '../db/crm-store';
import { crmS04Store } from '../db/crm-s04-store';
import { crmS05Store } from '../db/crm-s05-store';
import { crmS06Store } from '../db/crm-s06-store';
import { crmS10Store } from '../db/crm-s10-store';
import { crmS12Store } from '../db/crm-s12-store';
import { dbRepo } from '../db/repository';
import { createAuthMiddlewares } from '../security/auth-middleware';
import { signJwt, validateFileUpload } from '../security/crypto-shield';
import { storageService } from '../services/storage-service';
import { createCrmFoundationRouter } from '../routes/crm-foundation';
import { createCrmOnboardingRouter } from '../routes/crm-onboarding';
import { createCrmS04Router } from '../routes/crm-s04';
import { createCrmS05Router } from '../routes/crm-s05';
import { createCrmS06Router } from '../routes/crm-s06';
import { createCrmS10Router } from '../routes/crm-s10';
import { createCrmS12Router } from '../routes/crm-s12';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

async function startSec03TestApp() {
  const app = express();
  app.use(express.json());

  const { requireAuth } = createAuthMiddlewares({
    sessionCookieName: 'kore_session',
    parseCookies: () => ({}),
    clearSessionCookie: () => undefined,
    getClientIp: () => '127.0.0.1',
  });

  app.use('/api/v1', createCrmFoundationRouter(requireAuth));
  app.use('/api/v1', createCrmOnboardingRouter(requireAuth));
  app.use('/api/v1', createCrmS04Router(requireAuth));
  app.use('/api/v1', createCrmS05Router(requireAuth));
  app.use('/api/v1', createCrmS06Router(requireAuth));
  app.use('/api/v1', createCrmS10Router(requireAuth));
  app.use('/api/v1', createCrmS12Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

function makeAuthHeader(user: { id: string; email: string; role: UserRole }) {
  const token = signJwt(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.JWT_SECRET,
    900
  );
  return { Authorization: `Bearer ${token}` };
}

describe('SEC-03 — Tenant Isolation, Audit Logs, Turbo-Static SSO IDOR, Storage Privacy, RBAC onlyAssignedData & Snapshots', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
  });

  it('C-03: isolates location audit logs, agency CSV export, and non-ADMIN dashboard metrics strictly by tenant/user', async () => {
    const { server, baseUrl } = await startSec03TestApp();
    try {
      const suffix = Date.now().toString(36);
      const ownerA = await dbRepo.createUser({
        name: 'Owner A',
        email: `sec03-owner-a-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });
      const ownerB = await dbRepo.createUser({
        name: 'Owner B',
        email: `sec03-owner-b-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });

      const agencyA = crmStore.createAgency({
        name: `Agency A ${suffix}`,
        slug: `agency-a-${suffix}`,
        ownerUserId: ownerA.id,
      });
      const agencyB = crmStore.createAgency({
        name: `Agency B ${suffix}`,
        slug: `agency-b-${suffix}`,
        ownerUserId: ownerB.id,
      });

      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: ownerA.id,
        friendlyName: 'Location A',
        email: `loc-a-${suffix}@test.local`,
      });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: ownerB.id,
        friendlyName: 'Location B',
        email: `loc-b-${suffix}@test.local`,
      });

      const markerA = `SEC03_LOC_A_${suffix}`;
      const markerB = `SEC03_LOC_B_${suffix}`;
      const markerGlobal = `SEC03_GLOBAL_${suffix}`;

      dbRepo.appendAuditLog({
        actorId: ownerA.id,
        actorEmail: ownerA.email,
        actorRole: UserRole.CLIENT,
        action: markerA,
        category: 'crm',
        resource: `/api/v1/locations/${locA.id}/contacts`,
        status: 'success',
        ipAddress: '127.0.0.1',
        latencyMs: 5,
        metadata: {},
      });
      dbRepo.appendAuditLog({
        actorId: ownerB.id,
        actorEmail: ownerB.email,
        actorRole: UserRole.CLIENT,
        action: markerB,
        category: 'crm',
        resource: `/api/v1/locations/${locB.id}/contacts`,
        status: 'success',
        ipAddress: '127.0.0.1',
        latencyMs: 5,
        metadata: {},
      });
      dbRepo.appendAuditLog({
        actorId: 'sys-admin',
        actorEmail: 'root@platform.local',
        actorRole: UserRole.ADMIN,
        action: markerGlobal,
        category: 'security',
        resource: '/api/settings',
        status: 'success',
        ipAddress: '127.0.0.1',
        latencyMs: 5,
        metadata: {},
      });

      // 1) Location A audit logs MUST contain markerA and NEVER markerB or markerGlobal
      const locAResp = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/settings-v2/audit-logs?limit=100`, {
        headers: makeAuthHeader(ownerA),
      });
      assert.equal(locAResp.status, 200);
      const locAData = (await locAResp.json()) as { logs: Array<{ action: string; locationId?: string | null }> };
      assert.ok(locAData.logs.some((l) => l.action === markerA));
      assert.equal(locAData.logs.some((l) => l.action === markerB), false);
      assert.equal(locAData.logs.some((l) => l.action === markerGlobal), false);

      // 2) Agency A CSV export MUST include markerA (owned location) and NEVER markerB or markerGlobal
      const csvResp = await fetch(`${baseUrl}/api/v1/agencies/${agencyA.id}/settings/audit-logs/export.csv`, {
        headers: makeAuthHeader(ownerA),
      });
      assert.equal(csvResp.status, 200);
      const csvText = await csvResp.text();
      assert.ok(csvText.includes(markerA));
      assert.equal(csvText.includes(markerB), false);
      assert.equal(csvText.includes(markerGlobal), false);

      // 3) Scoped dashboard metrics for non-ADMIN MUST NOT leak global platform user counts or other users' logs
      const globalSummary = dbRepo.getDashboardSummary(7);
      const scoped = dbRepo.getScopedDashboardSummary(ownerA.id, 7);
      assert.equal(scoped.totals.totalUsers, 1);
      assert.ok(globalSummary.totals.totalUsers > 1);
      assert.ok(scoped.totals.actionsLast30d >= 1);
      assert.ok(scoped.totals.actionsLast30d < globalSummary.totals.actionsLast30d);
    } finally {
      server.close();
    }
  });

  it('H-01: blocks cross-tenant Turbo-Static SSO siteId IDOR and untrusted parentOrigin', async () => {
    const { server, baseUrl } = await startSec03TestApp();
    try {
      const suffix = Date.now().toString(36);
      const ownerA = await dbRepo.createUser({
        name: 'SSO Owner A',
        email: `sec03-sso-a-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });
      const ownerB = await dbRepo.createUser({
        name: 'SSO Owner B',
        email: `sec03-sso-b-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });

      const agencyA = crmStore.createAgency({
        name: `SSO Agency A ${suffix}`,
        slug: `sso-a-${suffix}`,
        ownerUserId: ownerA.id,
      });
      const agencyB = crmStore.createAgency({
        name: `SSO Agency B ${suffix}`,
        slug: `sso-b-${suffix}`,
        ownerUserId: ownerB.id,
      });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: ownerA.id,
        friendlyName: 'SSO Loc A',
        email: `sso-loc-a-${suffix}@test.local`,
      });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: ownerB.id,
        friendlyName: 'SSO Loc B',
        email: `sso-loc-b-${suffix}@test.local`,
      });

      const siteA = crmS10Store.createSite(locA.id, {
        siteKind: 'website',
        name: 'Site A',
        domain: `a-${suffix}.local`,
      });
      const siteB = crmS10Store.createSite(locB.id, {
        siteKind: 'website',
        name: 'Site B',
        domain: `b-${suffix}.local`,
      });

      // Cross-tenant siteId on /sites/sso MUST be 403
      const crossS10 = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/sites/sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(ownerA) },
        body: JSON.stringify({ siteId: siteB.id }),
      });
      assert.equal(crossS10.status, 403);

      // Cross-tenant siteId on /turbo-static/sso MUST be 403
      const crossFoundation = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/turbo-static/sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(ownerA) },
        body: JSON.stringify({ siteId: siteB.id }),
      });
      assert.equal(crossFoundation.status, 403);

      // Untrusted parentOrigin on owned site MUST be 400
      const evilOrigin = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/sites/sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(ownerA) },
        body: JSON.stringify({ siteId: siteA.id, parentOrigin: 'https://evil-attacker.example' }),
      });
      assert.equal(evilOrigin.status, 400);

      // javascript: parentOrigin MUST be 400
      const jsOrigin = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/turbo-static/sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(ownerA) },
        body: JSON.stringify({ siteId: siteA.id, parentOrigin: 'javascript:alert(1)' }),
      });
      assert.equal(jsOrigin.status, 400);

      // Valid owned siteId + allowed parentOrigin succeeds
      const allowedOrigin = new URL(env.ADMIN_URL).origin;
      const validS10 = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/sites/sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(ownerA) },
        body: JSON.stringify({ siteId: siteA.id, parentOrigin: allowedOrigin }),
      });
      assert.equal(validS10.status, 200);
    } finally {
      server.close();
    }
  });

  it('H-06 & M-06: enforces private attachments, >=128-bit storage keys, path traversal defense, and WebP bytes 8-11 signature', async () => {
    // 1) WebP signature check (RIFF + non-WEBP WAV header must fail)
    const fakeWavAsWebp = Buffer.concat([
      Buffer.from('RIFF', 'ascii'),
      Buffer.from([0x24, 0x00, 0x00, 0x00]),
      Buffer.from('WAVE', 'ascii'),
      Buffer.from('fmt ', 'ascii'),
    ]);
    const badWebpCheck = validateFileUpload({
      filename: 'spoof.webp',
      mimeType: 'image/webp',
      sizeBytes: fakeWavAsWebp.length,
      magicBytesHex: fakeWavAsWebp.subarray(0, 16).toString('hex'),
    });
    assert.equal(badWebpCheck.valid, false);

    const realWebp = Buffer.concat([
      Buffer.from('RIFF', 'ascii'),
      Buffer.from([0x24, 0x00, 0x00, 0x00]),
      Buffer.from('WEBP', 'ascii'),
      Buffer.from('VP8 ', 'ascii'),
    ]);
    const goodWebpCheck = validateFileUpload({
      filename: 'real.webp',
      mimeType: 'image/webp',
      sizeBytes: realWebp.length,
      magicBytesHex: realWebp.subarray(0, 16).toString('hex'),
    });
    assert.equal(goodWebpCheck.valid, true);

    // 2) Path traversal rejection in storageService
    assert.equal(storageService.resolveLocalFilePath('..'), null);
    assert.equal(storageService.resolveLocalFilePath('.'), null);
    assert.equal(storageService.resolveLocalFilePath('../etc/passwd'), null);
    assert.equal(storageService.resolveLocalFilePath('avatar/../../secret.txt'), null);

    // 3) Attachment upload gets >=128-bit random hex key & empty publicUrl (rewritten to authenticated download route)
    const png1x1 = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const saved = await storageService.putValidatedObject({
      filename: 'private-doc.png',
      mimeType: 'image/png',
      buffer: png1x1,
      scope: 'attachment',
    });
    try {
      // Key format: attachment_<timestamp>_<32 hex chars>.png
      assert.match(saved.storageKey, /^attachment_\d+_[a-f0-9]{32}\.png$/);
      assert.equal(saved.publicUrl, '');

      const record = dbRepo.recordStoredFile({
        ownerId: 'user-sec03',
        ownerEmail: 'user-sec03@test.local',
        scope: 'attachment',
        originalName: 'private-doc.png',
        storageKey: saved.storageKey,
        mimeType: 'image/png',
        sizeBytes: saved.sizeBytes,
        driver: saved.driver,
        publicUrl: saved.publicUrl,
      });
      assert.equal(record.publicUrl, `/api/storage/files/${record.id}/download`);
    } finally {
      await storageService.deleteObject(saved.storageKey, saved.driver);
    }

    // 4) Static verification of server.ts storage privacy & media-storage payload limit
    const serverSource = fs.readFileSync(path.join(REPO_ROOT, 'apps/api/src/server.ts'), 'utf8');
    assert.ok(serverSource.includes("record.scope !== 'avatar'"), 'Public uploads must restrict to avatars');
    assert.ok(serverSource.includes("'/api/storage/files/:id/download'"), 'Authenticated download endpoint must exist');
    assert.ok(serverSource.includes('media-storage\\/upload'), 'Media storage upload must use uploadJsonParser');
    assert.ok(serverSource.includes('Only an organization owner or system admin can remove an owner'), 'Org admin cannot remove org owner');
  });

  it('H-07: enforces onlyAssignedData across S04/S05/S06, onboarding write permissions, and role escalation guards', async () => {
    const { server, baseUrl } = await startSec03TestApp();
    try {
      const suffix = Date.now().toString(36);
      const owner = await dbRepo.createUser({
        name: 'Agency Owner',
        email: `sec03-ag-owner-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });
      const agencyAdmin = await dbRepo.createUser({
        name: 'Agency Admin',
        email: `sec03-ag-admin-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });
      const accAdmin = await dbRepo.createUser({
        name: 'Account Admin',
        email: `sec03-acc-admin-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });
      const repA = await dbRepo.createUser({
        name: 'Rep A Restricted',
        email: `sec03-rep-a-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });
      const repB = await dbRepo.createUser({
        name: 'Rep B',
        email: `sec03-rep-b-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });

      const agency = crmStore.createAgency({
        name: `RBAC Agency ${suffix}`,
        slug: `rbac-ag-${suffix}`,
        ownerUserId: owner.id,
      });
      crmStore.upsertAgencyMember(agency.id, agencyAdmin.id, 'agency_admin');
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: owner.id,
        friendlyName: 'RBAC Loc',
        email: `rbac-loc-${suffix}@test.local`,
      });
      crmStore.upsertLocationMember({
        locationId: loc.id,
        userId: accAdmin.id,
        role: 'ACCOUNT_ADMIN',
      });
      crmStore.upsertLocationMember({
        locationId: loc.id,
        userId: repA.id,
        role: 'ACCOUNT_USER',
        onlyAssignedData: true,
        permissions: {
          contacts: { read: true, write: true, delete: true },
          opportunities: { read: true, write: true, delete: true },
          calendars: { read: true, write: true, delete: true },
          conversations: { read: true, write: true, delete: true },
          launchpad: { read: true, write: false, delete: false },
          settings: { read: true, write: false, delete: false },
        },
      });
      crmStore.upsertLocationMember({
        locationId: loc.id,
        userId: repB.id,
        role: 'ACCOUNT_USER',
      });

      // --- Role escalation & member integrity checks ---
      // 1) agency_admin cannot assign agency_owner
      const escOwnerResp = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(agencyAdmin) },
        body: JSON.stringify({ userId: repB.id, role: 'agency_owner' }),
      });
      assert.equal(escOwnerResp.status, 403);

      // 2) non-existent userId rejected with 404
      const ghostMemberResp = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(owner) },
        body: JSON.stringify({ userId: 'usr-does-not-exist', role: 'agency_user' }),
      });
      assert.equal(ghostMemberResp.status, 404);

      // 3) agency_admin cannot self-escalate
      const selfEscResp = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(agencyAdmin) },
        body: JSON.stringify({ userId: agencyAdmin.id, role: 'agency_owner' }),
      });
      assert.equal(selfEscResp.status, 403);

      // 4) ACCOUNT_ADMIN cannot delete location (requires agency_admin/owner or ADMIN)
      const accAdminDelLoc = await fetch(`${baseUrl}/api/v1/locations/${loc.id}`, {
        method: 'DELETE',
        headers: makeAuthHeader(accAdmin),
      });
      assert.equal(accAdminDelLoc.status, 403);

      // --- Onboarding write permission checks ---
      const onboardChatReadOnly = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(repA) },
        body: JSON.stringify({ message: 'Hello' }),
      });
      assert.equal(onboardChatReadOnly.status, 403);

      const onboardPatchReadOnly = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/onboarding`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(repA) },
        body: JSON.stringify({ stepId: 'business_profile', completed: true }),
      });
      assert.equal(onboardPatchReadOnly.status, 403);

      // --- onlyAssignedData in S04 (Contacts & Tasks) ---
      const contactA = crmS04Store.createContact(loc.id, {
        firstName: 'LeadA',
        email: `leada-${suffix}@x.local`,
        assignedTo: repA.email,
      }, owner.email);
      const contactB = crmS04Store.createContact(loc.id, {
        firstName: 'LeadB',
        email: `leadb-${suffix}@x.local`,
        assignedTo: repB.email,
      }, owner.email);

      const s04List = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts`, {
        headers: makeAuthHeader(repA),
      });
      assert.equal(s04List.status, 200);
      const s04ListBody = (await s04List.json()) as { items: Array<{ id: string }> };
      assert.ok(s04ListBody.items.some((c) => c.id === contactA.id));
      assert.equal(s04ListBody.items.some((c) => c.id === contactB.id), false);

      const s04Csv = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts-export`, {
        headers: makeAuthHeader(repA),
      });
      assert.equal(s04Csv.status, 200);
      const s04CsvText = await s04Csv.text();
      assert.ok(s04CsvText.includes(`leada-${suffix}@x.local`));
      assert.equal(s04CsvText.includes(`leadb-${suffix}@x.local`), false);

      const s04GetOther = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts/${contactB.id}`, {
        headers: makeAuthHeader(repA),
      });
      assert.equal(s04GetOther.status, 403);

      const s04BulkOther = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(repA) },
        body: JSON.stringify({ operation: 'add_tag', contactIds: [contactB.id], payload: { tag: 'hijacked' } }),
      });
      assert.equal(s04BulkOther.status, 403);

      // --- onlyAssignedData in S05 (Opportunities & Appointments) ---
      const oppA = crmS05Store.createOpportunity(loc.id, {
        title: `Deal A ${suffix}`,
        valueCents: 100000,
        assignedTo: repA.email,
      }, owner.email);
      const oppB = crmS05Store.createOpportunity(loc.id, {
        title: `Deal B ${suffix}`,
        valueCents: 200000,
        assignedTo: repB.email,
      }, owner.email);

      const s05List = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/opportunities`, {
        headers: makeAuthHeader(repA),
      });
      assert.equal(s05List.status, 200);
      const s05ListBody = (await s05List.json()) as { opportunities: Array<{ id: string }> };
      assert.ok(s05ListBody.opportunities.some((o) => o.id === oppA.id));
      assert.equal(s05ListBody.opportunities.some((o) => o.id === oppB.id), false);

      const s05PatchOther = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/opportunities/${oppB.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(repA) },
        body: JSON.stringify({ title: 'Tampered' }),
      });
      assert.equal(s05PatchOther.status, 403);

      const s05BulkOther = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/opportunities/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(repA) },
        body: JSON.stringify({ operation: 'change_status', opportunityIds: [oppB.id], payload: { status: 'won' } }),
      });
      assert.equal(s05BulkOther.status, 403);

      const apptB = crmS05Store.createAppointment(loc.id, {
        title: `Appt B ${suffix}`,
        assignedTo: repB.email,
      }, owner.email);
      const s05ApptDelOther = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/appointments/${apptB.id}`, {
        method: 'DELETE',
        headers: makeAuthHeader(repA),
      });
      assert.equal(s05ApptDelOther.status, 403);

      // --- onlyAssignedData in S06 (Conversations & Manual Actions) ---
      const threadA = crmS06Store.composeNewThread(loc.id, {
        contactName: `Chat A ${suffix}`,
        channel: 'sms',
        body: 'Hi A',
        authorName: owner.email,
        assignedTo: repA.email,
      }).thread;
      const threadB = crmS06Store.composeNewThread(loc.id, {
        contactName: `Chat B ${suffix}`,
        channel: 'sms',
        body: 'Hi B',
        authorName: owner.email,
        assignedTo: repB.email,
      }).thread;

      const s06List = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/conversations?scope=all`, {
        headers: makeAuthHeader(repA),
      });
      assert.equal(s06List.status, 200);
      const s06ListBody = (await s06List.json()) as { threads: Array<{ id: string }> };
      assert.ok(s06ListBody.threads.some((t) => t.id === threadA.id));
      assert.equal(s06ListBody.threads.some((t) => t.id === threadB.id), false);

      const s06GetOther = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/conversations/${threadB.id}`, {
        headers: makeAuthHeader(repA),
      });
      assert.equal(s06GetOther.status, 403);

      const s06BulkOther = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/conversations/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(repA) },
        body: JSON.stringify({ operation: 'mark_read', threadIds: [threadB.id] }),
      });
      assert.equal(s06BulkOther.status, 403);
    } finally {
      server.close();
    }
  });

  it('M-07: eliminates /agencies/:agencyId/snapshots route shadowing and verifies SHA-256 checksum on apply', async () => {
    const { server, baseUrl } = await startSec03TestApp();
    try {
      const suffix = Date.now().toString(36);
      const owner = await dbRepo.createUser({
        name: 'Snap Owner',
        email: `sec03-snap-${suffix}@test.local`,
        passwordPlain: 'StrongPass#1234',
        role: UserRole.CLIENT,
        status: UserStatus.ACTIVE,
      });
      const agency = crmStore.createAgency({
        name: `Snap Agency ${suffix}`,
        slug: `snap-ag-${suffix}`,
        ownerUserId: owner.id,
      });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: owner.id,
        friendlyName: 'Snap Target Loc',
        email: `snap-loc-${suffix}@test.local`,
      });

      const createResp = await fetch(`${baseUrl}/api/v1/agencies/${agency.id}/snapshots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...makeAuthHeader(owner) },
        body: JSON.stringify({ name: 'Verified Blueprint', category: 'Saas' }),
      });
      assert.equal(createResp.status, 201);
      const createdBody = (await createResp.json()) as {
        snapshot: { id: string; checksumSha256?: string; checksumValid?: boolean };
      };
      assert.ok(createdBody.snapshot.checksumSha256 && createdBody.snapshot.checksumSha256.length === 64);
      assert.equal(createdBody.snapshot.checksumValid, true);

      // Valid checksum applies cleanly
      const applyOk = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/snapshots/${createdBody.snapshot.id}/apply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...makeAuthHeader(owner) },
          body: JSON.stringify({ locationId: loc.id }),
        }
      );
      assert.equal(applyOk.status, 200);

      // Corrupt checksum directly in store and verify apply fails closed with 409
      const rawSnapshots = (crmS12Store as unknown as { state: { agencySnapshots: Array<{ id: string; checksumSha256?: string }> } }).state.agencySnapshots;
      const targetSnap = rawSnapshots.find((s) => s.id === createdBody.snapshot.id);
      assert.ok(targetSnap);
      targetSnap.checksumSha256 = '0'.repeat(64);

      const applyTampered = await fetch(
        `${baseUrl}/api/v1/agencies/${agency.id}/snapshots/${createdBody.snapshot.id}/apply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...makeAuthHeader(owner) },
          body: JSON.stringify({ locationId: loc.id }),
        }
      );
      assert.equal(applyTampered.status, 409);

      // Ensure crm-foundation.ts no longer defines a shadowing /agencies/:agencyId/snapshots route
      const foundationSrc = fs.readFileSync(
        path.join(REPO_ROOT, 'apps/api/src/routes/crm-foundation.ts'),
        'utf8'
      );
      assert.equal(foundationSrc.includes("'/agencies/:agencyId/snapshots'"), false);
    } finally {
      server.close();
    }
  });
});
