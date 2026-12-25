import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { isValidAdminSpaRoute } from '@kore-base/shared';
import { CORS_ALLOWED_METHODS, isOriginAllowed } from '../security/cors-policy';
import { createPublicBookingRouter } from '../routes/crm-s05';
import { crmS05Store } from '../db/crm-s05-store';
import {
  apiFetch,
  getAuthToken,
  isAbortError,
  setAuthHandlers,
  setAuthToken,
} from '../../../admin/src/api';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('SEC-07: Frontend 401 Single-Flight, Public Booking Widget, Error Handling, Iframe & CORS', () => {
  it('Low-02: isOriginAllowed enforces explicit ALLOWED_ORIGINS without trusting Host fallback and allows PUT', () => {
    const allowed = ['https://crm.hubagy.com/', 'http://localhost:5173'];

    assert.equal(isOriginAllowed('https://crm.hubagy.com', allowed), true);
    assert.equal(isOriginAllowed('https://crm.hubagy.com/', allowed), true);
    assert.equal(isOriginAllowed('http://localhost:5173', allowed), true);
    assert.equal(isOriginAllowed('https://evil.example.com', allowed), false);
    assert.equal(isOriginAllowed('https://crm.hubagy.com.evil.com', allowed), false);
    assert.equal(isOriginAllowed('', allowed), false);

    assert.ok(CORS_ALLOWED_METHODS.includes('PUT'), 'Access-Control-Allow-Methods must allow PUT');
    assert.ok(CORS_ALLOWED_METHODS.includes('OPTIONS'));

    const serverSource = fs.readFileSync(path.join(REPO_ROOT, 'apps/api/src/server.ts'), 'utf8');
    assert.ok(
      serverSource.includes("from './security/cors-policy'"),
      'server.ts must use centralized cors-policy helper'
    );
    assert.ok(
      !serverSource.includes("req.get('host') || ''") &&
        !serverSource.includes('isOriginAllowed(origin, req.get'),
      'server.ts must not trust dynamic Host header in CORS origin checks'
    );
  });

  it('High-11: apiFetch executes single-flight 401 refresh via navigator.locks and retries once with refreshed Bearer token', async () => {
    const originalFetch = globalThis.fetch;
    const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

    let refreshCount = 0;
    let lockCalls = 0;
    let expiredCalls = 0;
    const refreshedTokens: string[] = [];
    const seenAuthHeaders: string[] = [];

    // Install mock navigator.locks to assert cross-tab lock usage
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        locks: {
          async request<T>(name: string, callback: () => Promise<T>): Promise<T> {
            assert.equal(name, 'kore-auth-refresh');
            lockCalls += 1;
            return callback();
          },
        },
      },
    });

    setAuthToken('expired-token');
    setAuthHandlers({
      onTokenRefreshed: (tok) => refreshedTokens.push(tok),
      onAuthExpired: () => {
        expiredCalls += 1;
      },
    });

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/api/auth/refresh')) {
        refreshCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 25));
        return new Response(JSON.stringify({ token: 'fresh-token-123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const headers = new Headers(init?.headers);
      const auth = headers.get('Authorization') || '';
      seenAuthHeaders.push(auth);
      if (auth === 'Bearer fresh-token-123') {
        return new Response(JSON.stringify({ ok: true, url }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: 'Token expired' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const [r1, r2, r3] = await Promise.all([
        apiFetch('/api/v1/locations', { headers: { Authorization: 'Bearer expired-token' } }),
        apiFetch('/api/v1/agencies', { headers: { Authorization: 'Bearer expired-token' } }),
        apiFetch('/api/v1/notifications', { headers: { Authorization: 'Bearer expired-token' } }),
      ]);

      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 200);
      assert.equal(refreshCount, 1, 'Concurrent 401 responses must trigger only 1 refresh request');
      assert.equal(lockCalls, 1, 'navigator.locks.request must serialize the refresh call');
      assert.equal(getAuthToken(), 'fresh-token-123');
      assert.deepEqual(refreshedTokens, ['fresh-token-123']);
      assert.equal(expiredCalls, 0);
      assert.equal(
        seenAuthHeaders.filter((h) => h === 'Bearer fresh-token-123').length,
        3,
        'All 3 callers must retry once with the refreshed Bearer token'
      );

      // Verify refresh failure triggers clean logout handler and does not loop
      globalThis.fetch = (async (input: string | URL | Request) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url.endsWith('/api/auth/refresh')) {
          return new Response(JSON.stringify({ error: 'Refresh revoked' }), { status: 401 });
        }
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
      }) as typeof fetch;

      const failRes = await apiFetch('/api/v1/locations', {
        headers: { Authorization: 'Bearer stale-token' },
      });
      assert.equal(failRes.status, 401);
      assert.equal(expiredCalls, 1, 'Failed refresh must call onAuthExpired');
      assert.equal(getAuthToken(), null);

      // Verify /api/auth/* and /api/public/* bypass 401 refresh interception
      let publicRefreshAttempted = false;
      globalThis.fetch = (async (input: string | URL | Request) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url.endsWith('/api/auth/refresh')) {
          publicRefreshAttempted = true;
        }
        return new Response(JSON.stringify({ error: 'Invalid credentials' }), { status: 401 });
      }) as typeof fetch;

      await apiFetch('/api/auth/login', { method: 'POST' });
      await apiFetch('/api/public/booking/demo');
      assert.equal(publicRefreshAttempted, false, 'Auth and public routes must never trigger refresh');

      assert.equal(isAbortError(new DOMException('Aborted', 'AbortError')), true);
      assert.equal(isAbortError(new Error('Other error')), false);
    } finally {
      globalThis.fetch = originalFetch;
      setAuthHandlers({});
      setAuthToken(null);
      if (originalNavigatorDescriptor) {
        Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
      }
    }
  });

  it('Med-14: /widget/booking/:slug is a valid SPA route and works publicly end-to-end without auth', async () => {
    assert.equal(isValidAdminSpaRoute('/widget/booking/consultoria-demo'), true);
    assert.equal(isValidAdminSpaRoute('/widget/booking/sales_call.v1'), true);
    assert.equal(isValidAdminSpaRoute('/widget/booking/'), false);
    assert.equal(isValidAdminSpaRoute('/widget/booking/a/b'), false);
    assert.equal(isValidAdminSpaRoute('/widget/booking/../admin'), false);

    const appSource = fs.readFileSync(path.join(REPO_ROOT, 'apps/admin/src/App.tsx'), 'utf8');
    assert.ok(
      appSource.includes('PublicBookingWidgetView') &&
        appSource.includes('detectPublicBookingSlug') &&
        appSource.includes('widget\\/booking\\/'),
      'App.tsx must route /widget/booking/:slug directly to PublicBookingWidgetView'
    );

    const calendars = crmS05Store.listCalendars('loc-acme');
    assert.ok(calendars.length > 0, 'Expected at least one seeded calendar');
    const cal = calendars[0];

    const app = express();
    app.use(express.json());
    app.use('/api/public/booking', createPublicBookingRouter());

    const server = await new Promise<import('node:http').Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const targetDate = '2027-06-15';
      const getRes = await fetch(
        `${baseUrl}/api/public/booking/${encodeURIComponent(cal.slug)}?date=${targetDate}`
      );
      assert.equal(getRes.status, 200);
      const getBody = (await getRes.json()) as {
        calendar: { slug: string; name: string };
        date: string;
        slots: string[];
      };
      assert.equal(getBody.calendar.slug, cal.slug);
      assert.equal(getBody.date, targetDate);
      assert.ok(Array.isArray(getBody.slots) && getBody.slots.length > 0);

      const chosenSlot = getBody.slots[0];
      const bookRes = await fetch(
        `${baseUrl}/api/public/booking/${encodeURIComponent(cal.slug)}/book`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: targetDate,
            slot: chosenSlot,
            name: 'Cliente Publico SEC07',
            email: 'cliente.sec07@example.com',
            phone: '+5511999990000',
            notes: 'Public widget booking test',
          }),
        }
      );
      assert.equal(bookRes.status, 201);
      const bookBody = (await bookRes.json()) as {
        appointment: { id: string; startTime: string; title: string };
      };
      assert.ok(bookBody.appointment.id);
      assert.ok(bookBody.appointment.startTime.startsWith(targetDate));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('Low-17: SitesModuleView validates SSO iframe URL scheme and allowed origin before rendering iframe', () => {
    const sitesSource = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/admin/src/components/sites/SitesModuleView.tsx'),
      'utf8'
    );
    assert.ok(
      sitesSource.includes('export function isSafeTurboEmbedUrl('),
      'SitesModuleView must define isSafeTurboEmbedUrl validator'
    );
    assert.ok(
      sitesSource.includes("parsed.protocol !== 'https:' && parsed.protocol !== 'http:'"),
      'isSafeTurboEmbedUrl must restrict URLs to http/https schemes'
    );
    assert.ok(
      sitesSource.includes('isSafeTurboEmbedUrl(ssoModal.redirectUrl)') &&
        sitesSource.includes('sandbox="allow-scripts allow-same-origin allow-forms"') &&
        sitesSource.includes('Embed URL blocked by security policy'),
      'SitesModuleView must validate redirectUrl before rendering iframe and show a security fallback alert'
    );
  });

  it('Med-15: All 8 hardened admin views eliminate silent .catch(() => undefined) and use AbortController + alert/retry states', () => {
    const views = [
      'apps/admin/src/components/agency/AgencySettingsModuleView.tsx',
      'apps/admin/src/components/shell/GhlShellLayout.tsx',
      'apps/admin/src/components/conversations/ConversationsModuleView.tsx',
      'apps/admin/src/components/media/MediaStorageModuleView.tsx',
      'apps/admin/src/components/memberships/MembershipsModuleView.tsx',
      'apps/admin/src/components/automation/WorkflowCanvasBuilder.tsx',
      'apps/admin/src/components/ai/AiStudioView.tsx',
      'apps/admin/src/components/WorkspaceView.tsx',
    ];

    for (const relPath of views) {
      const src = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
      assert.ok(
        !src.includes('.catch(() => undefined)'),
        `${relPath} must not contain silent .catch(() => undefined)`
      );
      assert.ok(
        src.includes('new AbortController()'),
        `${relPath} must use AbortController for async fetch cleanup`
      );
      assert.ok(
        src.includes('isAbortError('),
        `${relPath} must ignore AbortError via isAbortError`
      );
      assert.ok(
        src.includes('role="alert"'),
        `${relPath} must render explicit error state with role="alert"`
      );
    }
  });
});
