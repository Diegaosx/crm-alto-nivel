import assert from 'node:assert/strict';
import http from 'node:http';
import { beforeEach, describe, it } from 'node:test';
import express, { NextFunction, Request, Response } from 'express';
import {
  APPOINTMENT_STATUSES,
  CALENDAR_PROVIDERS,
  CALENDAR_SETTINGS_TABS,
  CALENDAR_TYPES,
  CRM_S05_TRANSLATIONS,
  OPPORTUNITY_BULK_OPERATIONS,
  OPPORTUNITY_CARD_FIELDS,
  OPPORTUNITY_DROP_ZONES,
  OPPORTUNITY_STATUSES,
  UserRole,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmS05Store } from '../db/crm-s05-store';
import { crmStore } from '../db/crm-store';
import { createCrmS05Router, createPublicBookingRouter } from '../routes/crm-s05';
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

  app.use('/api/public/booking', createPublicBookingRouter());
  app.use('/api/v1', createCrmS05Router(requireAuth));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

function makeToken(userId: string, email: string, role: UserRole) {
  return signJwt({ sub: userId, email, role }, env.JWT_SECRET, 3600);
}

describe('S05-OPPORTUNITIES-CALENDARS — Pipelines, Kanban, Forecast, Calendars, Services, Rentals & Public Booking', () => {
  beforeEach(() => {
    crmStore.resetForTest(true);
    crmS05Store.resetForTest(true);
  });

  it('enforces exact contract constants and i18n parity across pt-BR, es and en', () => {
    assert.equal(OPPORTUNITY_STATUSES.length, 4);
    assert.deepEqual(OPPORTUNITY_DROP_ZONES, ['lost', 'abandoned', 'won', 'delete']);
    assert.equal(OPPORTUNITY_BULK_OPERATIONS.length, 5);
    assert.equal(OPPORTUNITY_CARD_FIELDS.length, 7);

    assert.equal(CALENDAR_TYPES.length, 5);
    assert.deepEqual(CALENDAR_SETTINGS_TABS, ['meetings', 'services', 'rentals', 'connections']);
    assert.equal(APPOINTMENT_STATUSES.length, 5);
    assert.equal(CALENDAR_PROVIDERS.length, 6);

    const ptOppKeys = Object.keys(CRM_S05_TRANSLATIONS['pt-BR'].opportunities).sort();
    assert.deepEqual(Object.keys(CRM_S05_TRANSLATIONS.es.opportunities).sort(), ptOppKeys);
    assert.deepEqual(Object.keys(CRM_S05_TRANSLATIONS.en.opportunities).sort(), ptOppKeys);

    const ptCalKeys = Object.keys(CRM_S05_TRANSLATIONS['pt-BR'].calendars).sort();
    assert.deepEqual(Object.keys(CRM_S05_TRANSLATIONS.es.calendars).sort(), ptCalKeys);
    assert.deepEqual(Object.keys(CRM_S05_TRANSLATIONS.en.calendars).sort(), ptCalKeys);
  });

  it('supports Pipelines CRUD/Clone, Opportunities CRUD/Move, Weighted Forecast, Bulk Actions & CSV safety', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agency = crmStore.createAgency({ name: 'Opp Agency', ownerUserId: 'usr_s05_opp' });
      const loc = crmStore.createLocation({
        agencyId: agency.id,
        ownerUserId: 'usr_s05_opp',
        friendlyName: 'Opp Loc',
      });
      const token = makeToken('usr_s05_opp', 'opp@example.com', UserRole.CLIENT);
      const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      // 1. Seeded pipelines
      const pRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/pipelines`, { headers: h });
      assert.equal(pRes.status, 200);
      const pData = (await pRes.json()) as {
        pipelines: Array<{ id: string; name: string; stages: Array<{ id: string }> }>;
      };
      assert.equal(pData.pipelines.length, 3);
      const defaultPipeline = pData.pipelines[0];

      // 2. Clone & Delete pipeline
      const cloneRes = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/pipelines/${defaultPipeline.id}/clone`,
        { method: 'POST', headers: h }
      );
      assert.equal(cloneRes.status, 201);
      const cloneData = (await cloneRes.json()) as { pipeline: { id: string } };
      const delPipeRes = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/pipelines/${cloneData.pipeline.id}`,
        { method: 'DELETE', headers: h }
      );
      assert.equal(delPipeRes.status, 200);

      // 3. Create opportunity with formula-injection payload for CSV check
      const createOppRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/opportunities`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({
          pipelineId: defaultPipeline.id,
          stageId: defaultPipeline.stages[0].id,
          title: '=SUM(1+1) Enterprise Deal',
          contactName: 'Alice',
          valueCents: 1000000,
          source: 'Referral',
        }),
      });
      assert.equal(createOppRes.status, 201);
      const createdOpp = ((await createOppRes.json()) as { opportunity: { id: string } })
        .opportunity;

      // 4. Move stage & status
      const moveRes = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/opportunities/${createdOpp.id}/move`,
        {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            stageId: defaultPipeline.stages[1].id,
            status: 'open',
          }),
        }
      );
      assert.equal(moveRes.status, 200);
      const movedOpp = (
        (await moveRes.json()) as { opportunity: { stageId: string; status: string } }
      ).opportunity;
      assert.equal(movedOpp.stageId, defaultPipeline.stages[1].id);

      // 5. Forecast
      const fcRes = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/opportunities/forecast?pipelineId=${defaultPipeline.id}&quotaCents=2000000`,
        { headers: h }
      );
      assert.equal(fcRes.status, 200);
      const fcData = (await fcRes.json()) as {
        forecast: { openCount: number; weightedValueCents: number; byStage: unknown[] };
      };
      assert(fcData.forecast.openCount >= 1);
      assert(fcData.forecast.weightedValueCents > 0);
      assert.equal(fcData.forecast.byStage.length, defaultPipeline.stages.length);

      // 6. Bulk Action
      const bulkRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/opportunities/bulk`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({
          operation: 'add_tag',
          opportunityIds: [createdOpp.id],
          payload: { tag: 'vip' },
        }),
      });
      assert.equal(bulkRes.status, 201);
      const bulkHistRes = await fetch(
        `${baseUrl}/api/v1/locations/${loc.id}/opportunities/bulk-actions`,
        { headers: h }
      );
      assert.equal(bulkHistRes.status, 200);
      const bulkHist = (await bulkHistRes.json()) as { bulkActions: unknown[] };
      assert(bulkHist.bulkActions.length >= 1);

      // 7. CSV Export formula-injection neutralization
      const csvRes = await fetch(`${baseUrl}/api/v1/locations/${loc.id}/opportunities-export`, {
        headers: h,
      });
      assert.equal(csvRes.status, 200);
      const csv = await csvRes.text();
      assert(csv.includes("'=SUM(1+1)"));
    } finally {
      server.close();
    }
  });

  it('supports Calendars, Appointments, Services, Rentals, Connections, tenant isolation & Public Booking Widget', async () => {
    const { server, baseUrl } = await startTestApp();
    try {
      const agencyA = crmStore.createAgency({ name: 'Cal Agency A', ownerUserId: 'usr_s05_a' });
      const locA = crmStore.createLocation({
        agencyId: agencyA.id,
        ownerUserId: 'usr_s05_a',
        friendlyName: 'Cal Loc A',
      });
      const agencyB = crmStore.createAgency({ name: 'Cal Agency B', ownerUserId: 'usr_s05_b' });
      const locB = crmStore.createLocation({
        agencyId: agencyB.id,
        ownerUserId: 'usr_s05_b',
        friendlyName: 'Cal Loc B',
      });

      const tokenA = makeToken('usr_s05_a', 'a@example.com', UserRole.CLIENT);
      const tokenB = makeToken('usr_s05_b', 'b@example.com', UserRole.CLIENT);
      const hA = { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' };
      const hB = { Authorization: `Bearer ${tokenB}`, 'Content-Type': 'application/json' };

      // Tenant isolation check
      const crossRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/calendars`, {
        headers: hB,
      });
      assert.equal(crossRes.status, 403);

      // Calendars & Groups
      const calRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/calendars`, {
        headers: hA,
      });
      assert.equal(calRes.status, 200);
      const calData = (await calRes.json()) as {
        calendars: Array<{ id: string; slug: string }>;
      };
      assert.equal(calData.calendars.length, 3);
      const targetCal = calData.calendars[0];

      // Create Service & Rental
      const svcRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/calendar-services`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Strategy Session', durationMinutes: 60, priceCents: 20000 }),
      });
      assert.equal(svcRes.status, 201);

      const rntRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/calendar-rentals`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({ name: 'Conference Suite', quantityAvailable: 2, pricePerDayCents: 30000 }),
      });
      assert.equal(rntRes.status, 201);

      // Connections (6 providers)
      const connListRes = await fetch(
        `${baseUrl}/api/v1/locations/${locA.id}/calendar-connections`,
        { headers: hA }
      );
      assert.equal(connListRes.status, 200);
      const connData = (await connListRes.json()) as { connections: unknown[] };
      assert.equal(connData.connections.length, 6);

      const connUpRes = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/calendar-connections`, {
        method: 'POST',
        headers: hA,
        body: JSON.stringify({
          provider: 'google_calendar',
          connected: true,
          syncMode: 'smart_sync',
          accountEmail: 'a@example.com',
        }),
      });
      assert.equal(connUpRes.status, 200);
      const connUpdated = (
        (await connUpRes.json()) as { connection: { connected: boolean; syncMode: string } }
      ).connection;
      assert.equal(connUpdated.connected, true);
      assert.equal(connUpdated.syncMode, 'smart_sync');

      // Public Booking Widget GET & POST
      const futureDate = '2027-01-12'; // Tuesday
      const pubGet = await fetch(
        `${baseUrl}/api/public/booking/${encodeURIComponent(targetCal.slug)}?date=${futureDate}`
      );
      assert.equal(pubGet.status, 200);
      const pubPayload = (await pubGet.json()) as { slots: string[] };
      assert(pubPayload.slots.length > 0);

      const pubBook = await fetch(
        `${baseUrl}/api/public/booking/${encodeURIComponent(targetCal.slug)}/book`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: futureDate,
            slot: pubPayload.slots[0],
            name: 'Public Lead',
            email: 'lead@example.com',
            phone: '+15550001111',
          }),
        }
      );
      assert.equal(pubBook.status, 201);

      // Verify booking belongs only to locA, not locB
      const apptA = await fetch(`${baseUrl}/api/v1/locations/${locA.id}/appointments`, {
        headers: hA,
      });
      const apptAData = (await apptA.json()) as {
        appointments: Array<{ contactEmail: string }>;
      };
      assert(apptAData.appointments.some((a) => a.contactEmail === 'lead@example.com'));

      const apptB = await fetch(`${baseUrl}/api/v1/locations/${locB.id}/appointments`, {
        headers: hB,
      });
      const apptBData = (await apptB.json()) as {
        appointments: Array<{ contactEmail: string }>;
      };
      assert(!apptBData.appointments.some((a) => a.contactEmail === 'lead@example.com'));
    } finally {
      server.close();
    }
  });
});
