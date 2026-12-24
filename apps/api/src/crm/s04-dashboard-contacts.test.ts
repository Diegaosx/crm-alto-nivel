import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { NextFunction, Request, Response } from 'express';
import {
  COMPANY_TABLE_COLUMNS,
  CONTACT_BULK_ACTION_TYPES,
  CONTACT_DND_CHANNELS,
  CRM_S04_TRANSLATIONS,
  DASHBOARD_CATALOG_TOTAL_COUNT,
  DASHBOARD_WIDGET_CATEGORIES,
  DEFAULT_DASHBOARD_WIDGET_KEYS,
  UserRole,
  buildDashboardWidgetCatalog,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS04Store } from '../db/crm-s04-store';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { createCrmS04Router } from '../routes/crm-s04';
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

  app.use('/api/v1', createCrmS04Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S04-DASHBOARD-CONTACTS — 235 Widgets, Contacts 14 Bulk Actions, Restore, Tasks, Companies 14 cols & 360', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS04Store.resetForTest(true);
  });

  it('enforces exact widget counts (15 categories = 235), 14 defaults, 14 bulk actions, 14 company columns & i18n parity', () => {
    assert.equal(DASHBOARD_WIDGET_CATEGORIES.length, 15);
    assert.equal(DASHBOARD_CATALOG_TOTAL_COUNT, 235);
    const catSum = DASHBOARD_WIDGET_CATEGORIES.reduce((s, c) => s + c.count, 0);
    assert.equal(catSum, 235);

    const catalog = buildDashboardWidgetCatalog();
    assert.equal(catalog.filter((w) => w.recommended).length, 4);
    assert.equal(catalog.filter((w) => !w.recommended).length, 235);

    assert.equal(DEFAULT_DASHBOARD_WIDGET_KEYS.length, 14);
    assert.equal(CONTACT_BULK_ACTION_TYPES.length, 14);
    assert.equal(COMPANY_TABLE_COLUMNS.length, 14);
    assert.equal(CONTACT_DND_CHANNELS.length, 9);

    const ptKeys = Object.keys(CRM_S04_TRANSLATIONS['pt-BR'].dashboard).sort();
    assert.deepEqual(Object.keys(CRM_S04_TRANSLATIONS.es.dashboard).sort(), ptKeys);
    assert.deepEqual(Object.keys(CRM_S04_TRANSLATIONS.en.dashboard).sort(), ptKeys);

    const ptCKeys = Object.keys(CRM_S04_TRANSLATIONS['pt-BR'].contacts).sort();
    assert.deepEqual(Object.keys(CRM_S04_TRANSLATIONS.es.contacts).sort(), ptCKeys);
    assert.deepEqual(Object.keys(CRM_S04_TRANSLATIONS.en.contacts).sort(), ptCKeys);
  });

  it('supports Dashboard CRUD, 235 catalog endpoint, AI executive summary & clear examples', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'Dash Agency', ownerUserId: 'usr_s04_dash' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_s04_dash',
        friendlyName: 'Dash Loc',
      });
      const token = makeToken('usr_s04_dash', 'dash@example.com', UserRole.CLIENT);
      const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      const listRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards`, { headers: h });
      assert.equal(listRes.status, 200);
      const listData = (await listRes.json()) as {
        dashboards: Array<{ id: string; widgets: unknown[] }>;
        metrics: { totalContacts: number };
      };
      assert.equal(listData.dashboards.length, 1);
      assert.equal(listData.dashboards[0].widgets.length, 14);
      assert.equal(listData.metrics.totalContacts, 5);

      const catRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/catalog`, { headers: h });
      assert.equal(catRes.status, 200);
      const catData = (await catRes.json()) as { totalCount: number; categories: unknown[] };
      assert.equal(catData.totalCount, 235);
      assert.equal(catData.categories.length, 15);

      const sumRes = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/dashboards/${listData.dashboards[0].id}/summary?locale=pt-BR`,
        { method: 'POST', headers: h, body: JSON.stringify({ dateRange: 'last_30_days' }) }
      );
      assert.equal(sumRes.status, 200);
      const sumData = (await sumRes.json()) as { summary: string };
      assert.match(sumData.summary, /Resumo executivo/);

      const clearRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/clear-examples`, {
        method: 'POST',
        headers: h,
      });
      assert.equal(clearRes.status, 200);
      const clearData = (await clearRes.json()) as { removedContacts: number; removedCompanies: number };
      assert.equal(clearData.removedContacts, 5);
      assert.equal(clearData.removedCompanies, 6);
    } finally {
      server.close();
    }
  });

  it('supports Contacts CRUD, Smart Lists AND/OR, Bulk Actions + Undo, CSV formula safety, Restore, Tasks, Companies & Detail 360', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'Contacts Agency', ownerUserId: 'usr_s04_cnt' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_s04_cnt',
        friendlyName: 'Contacts Loc',
      });
      const token = makeToken('usr_s04_cnt', 'cnt@example.com', UserRole.CLIENT);
      const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      // Create contact with formula-injection payload to test CSV neutralization
      const createRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({
          firstName: '=CMD()',
          lastName: 'Tester',
          email: 'tester@example.com',
          source: 'API',
          tags: ['vip'],
        }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as { contact: { id: string } };
      const cid = created.contact.id;

      // Verify CSV export neutralizes leading '='
      const csvRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts-export`, { headers: h });
      assert.equal(csvRes.status, 200);
      const csvText = await csvRes.text();
      assert.ok(csvText.includes("'=CMD()"));

      // Smart List OR rule
      const slRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/smart-lists`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({
          name: 'VIP or Referral',
          logic: 'OR',
          filters: [
            { field: 'tag', operator: 'equals', value: 'vip' },
            { field: 'source', operator: 'equals', value: 'Referral' },
          ],
        }),
      });
      assert.equal(slRes.status, 201);
      const slData = (await slRes.json()) as { smartList: { id: string } };

      const filteredRes = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/contacts?smartListId=${slData.smartList.id}`,
        { headers: h }
      );
      const filteredData = (await filteredRes.json()) as { total: number };
      assert.equal(filteredData.total, 2);

      // Bulk add_tag
      const tagRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts/bulk`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({
          operation: 'add_tag',
          contactIds: [cid],
          payload: { tag: 'promo-q1' },
        }),
      });
      assert.equal(tagRes.status, 201);

      // Contact Detail 360: DND all, note & message
      const dndRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts/${cid}`, {
        method: 'PATCH',
        headers: h,
        body: JSON.stringify({ dnd: { all: true } }),
      });
      assert.equal(dndRes.status, 200);
      const dndData = (await dndRes.json()) as { contact: { dnd: { whatsapp: boolean; sms: boolean } } };
      assert.equal(dndData.contact.dnd.whatsapp, true);
      assert.equal(dndData.contact.dnd.sms, true);

      const noteRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts/${cid}/notes`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ body: 'Key enterprise decision maker' }),
      });
      assert.equal(noteRes.status, 201);

      const msgRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts/${cid}/messages`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ channel: 'whatsapp', body: 'Hello from 360 view' }),
      });
      assert.equal(msgRes.status, 201);

      // Soft delete via bulk action & undo
      const delRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts/bulk`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ operation: 'delete_contacts', contactIds: [cid] }),
      });
      assert.equal(delRes.status, 201);
      const delData = (await delRes.json()) as { bulkAction: { id: string; canUndo: boolean } };
      assert.equal(delData.bulkAction.canUndo, true);

      const undoRes = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/bulk-actions/${delData.bulkAction.id}/undo`,
        { method: 'POST', headers: h }
      );
      assert.equal(undoRes.status, 200);

      // Companies 14 columns CRUD
      const compRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/companies`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ companyName: 'Acme Corp', domainName: 'acme.example', city: 'Recife' }),
      });
      assert.equal(compRes.status, 201);

      // Tasks CRUD
      const taskRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/tasks`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ title: 'Call Acme', contactId: cid }),
      });
      assert.equal(taskRes.status, 201);

      // Audit logs check
      const logs = dbRepo.listAuditLogs({ limit: 50 });
      assert.ok(logs.some((l) => l.action === 'CONTACT_CREATED'));
      assert.ok(logs.some((l) => l.action === 'CONTACTS_BULK_ACTION'));
    } finally {
      server.close();
    }
  });

  it('blocks cross-tenant access to S04 dashboard and contacts routes with 403', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({ name: 'Tenant A', ownerUserId: 'usr_a_s04' });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr_a_s04',
        friendlyName: 'Loc A',
      });
      const tokenB = makeToken('usr_b_s04', 'b@other.com', UserRole.CLIENT);

      const dRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/dashboards`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(dRes.status, 403);

      const cRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/contacts`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(cRes.status, 403);
    } finally {
      server.close();
    }
  });

  it('QA-03: enforces dashboard detail, clone/delete guards, accented summaries, pipeline widget config & audit logs', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'QA03 Dash Agency', ownerUserId: 'usr_qa03_dash' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_qa03_dash',
        friendlyName: 'QA03 Dash Loc',
      });
      const token = makeToken('usr_qa03_dash', 'qa03@example.com', UserRole.CLIENT);
      const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      const listRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards`, { headers: h });
      const listData = (await listRes.json()) as {
        dashboards: Array<{ id: string; name: string; widgets: Array<{ id: string; widgetKey: string; config?: Record<string, unknown> }> }>;
      };
      const primary = listData.dashboards[0];

      // GET detail (200 and 404)
      const detOk = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/${primary.id}`, { headers: h });
      assert.equal(detOk.status, 200);
      const det404 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/dash_missing`, { headers: h });
      assert.equal(det404.status, 404);

      // Summary 404 guard & accented pt-BR / es responses
      const sum404 = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/dash_missing/summary`, {
        method: 'POST',
        headers: h,
      });
      assert.equal(sum404.status, 404);

      const sumPt = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/${primary.id}/summary?locale=pt-BR`, {
        method: 'POST',
        headers: h,
      });
      const sumPtData = (await sumPt.json()) as { summary: string };
      assert.match(sumPtData.summary, /conversão média/);
      assert.match(sumPtData.summary, /Recomendação:/);
      assert.ok(sumPtData.summary.includes(primary.name));

      const sumEs = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/${primary.id}/summary?locale=es`, {
        method: 'POST',
        headers: h,
      });
      const sumEsData = (await sumEs.json()) as { summary: string };
      assert.match(sumEsData.summary, /conversión media/);
      assert.match(sumEsData.summary, /Recomendación:/);

      // Cannot delete last remaining dashboard
      const delLast = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/${primary.id}`, {
        method: 'DELETE',
        headers: h,
      });
      assert.equal(delLast.status, 400);

      // Persist widget pipeline filter inside widget.config.pipeline
      const updatedWidgets = primary.widgets.map((w) =>
        w.widgetKey === 'opportunity_status' ? { ...w, config: { ...(w.config ?? {}), pipeline: 'sales' } } : w
      );
      const patchRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/${primary.id}`, {
        method: 'PATCH',
        headers: h,
        body: JSON.stringify({ name: 'Painel QA-03', widgets: updatedWidgets }),
      });
      assert.equal(patchRes.status, 200);
      const patched = (await patchRes.json()) as {
        dashboard: { name: string; widgets: Array<{ widgetKey: string; config?: Record<string, unknown> }> };
      };
      assert.equal(patched.dashboard.name, 'Painel QA-03');
      const oppStatusW = patched.dashboard.widgets.find((w) => w.widgetKey === 'opportunity_status');
      assert.equal(oppStatusW?.config?.pipeline, 'sales');

      // Clone then delete cloned dashboard
      const cloneRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/${primary.id}/clone`, {
        method: 'POST',
        headers: h,
      });
      assert.equal(cloneRes.status, 201);
      const cloned = (await cloneRes.json()) as { dashboard: { id: string } };

      const delClone = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/dashboards/${cloned.dashboard.id}`, {
        method: 'DELETE',
        headers: h,
      });
      assert.equal(delClone.status, 200);

      const logs = dbRepo.listAuditLogs({ limit: 50 });
      assert.ok(logs.some((l) => l.action === 'DASHBOARD_CLONED'));
      assert.ok(logs.some((l) => l.action === 'DASHBOARD_DELETED'));
      assert.ok(logs.some((l) => l.action === 'DASHBOARD_SUMMARY_GENERATED'));
    } finally {
      server.close();
    }
  });

  it('QA-04: supports full Contact Notes and Smart Lists PATCH/DELETE CRUD with guards and audit logs', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'QA04 Contacts Agency', ownerUserId: 'usr_qa04_cnt' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_qa04_cnt',
        friendlyName: 'QA04 Contacts Loc',
      });
      const token = makeToken('usr_qa04_cnt', 'qa04cnt@example.com', UserRole.CLIENT);
      const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      const createRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ firstName: 'Clara', lastName: 'QA', email: 'clara@example.com' }),
      });
      assert.equal(createRes.status, 201);
      const cid = ((await createRes.json()) as { contact: { id: string } }).contact.id;

      // Notes CREATE -> PATCH -> 400 empty -> DELETE -> 404
      const noteCreate = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/contacts/${cid}/notes`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ body: 'Nota inicial' }),
      });
      assert.equal(noteCreate.status, 201);
      const noteId = ((await noteCreate.json()) as { note: { id: string } }).note.id;

      const noteEmpty = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/contacts/${cid}/notes/${noteId}`,
        { method: 'PATCH', headers: h, body: JSON.stringify({ body: '   ' }) }
      );
      assert.equal(noteEmpty.status, 400);

      const notePatch = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/contacts/${cid}/notes/${noteId}`,
        { method: 'PATCH', headers: h, body: JSON.stringify({ body: 'Nota atualizada' }) }
      );
      assert.equal(notePatch.status, 200);
      const notePatched = (await notePatch.json()) as { note: { body: string } };
      assert.equal(notePatched.note.body, 'Nota atualizada');

      const noteDel = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/contacts/${cid}/notes/${noteId}`,
        { method: 'DELETE', headers: h }
      );
      assert.equal(noteDel.status, 200);

      const noteDel404 = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/contacts/${cid}/notes/${noteId}`,
        { method: 'DELETE', headers: h }
      );
      assert.equal(noteDel404.status, 404);

      // Smart Lists CREATE -> PATCH -> DELETE -> system list guard
      const slCreate = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/smart-lists`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({
          name: 'VIP QA',
          logic: 'AND',
          filters: [{ field: 'tag', operator: 'contains', value: 'vip' }],
        }),
      });
      assert.equal(slCreate.status, 201);
      const slId = ((await slCreate.json()) as { smartList: { id: string } }).smartList.id;

      const slPatch = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/smart-lists/${slId}`, {
        method: 'PATCH',
        headers: h,
        body: JSON.stringify({ name: 'VIP QA Rename', logic: 'OR' }),
      });
      assert.equal(slPatch.status, 200);
      const slPatched = (await slPatch.json()) as { smartList: { name: string; logic: string } };
      assert.equal(slPatched.smartList.name, 'VIP QA Rename');
      assert.equal(slPatched.smartList.logic, 'OR');

      const slDel = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/smart-lists/${slId}`, {
        method: 'DELETE',
        headers: h,
      });
      assert.equal(slDel.status, 200);

      const slList = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/smart-lists`, { headers: h });
      const slAll = ((await slList.json()) as { smartLists: Array<{ id: string; isSystem: boolean }> }).smartLists;
      const sysList = slAll.find((s) => s.isSystem);
      assert.ok(sysList);
      const sysPatch = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/smart-lists/${sysList.id}`, {
        method: 'PATCH',
        headers: h,
        body: JSON.stringify({ name: 'Hack' }),
      });
      assert.equal(sysPatch.status, 404);

      const logs = dbRepo.listAuditLogs({ limit: 80 });
      assert.ok(logs.some((l) => l.action === 'CONTACT_NOTE_UPDATED'));
      assert.ok(logs.some((l) => l.action === 'CONTACT_NOTE_DELETED'));
      assert.ok(logs.some((l) => l.action === 'SMART_LIST_UPDATED'));
      assert.ok(logs.some((l) => l.action === 'SMART_LIST_DELETED'));
    } finally {
      server.close();
    }
  });
});
