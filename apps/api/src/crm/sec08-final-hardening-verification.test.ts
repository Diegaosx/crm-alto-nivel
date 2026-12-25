import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveApiPort } from '../config/env';
import { CORS_ALLOWED_METHODS, isOriginAllowed } from '../security/cors-policy';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

function collectFilesRecursive(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

describe('SEC-08: Final Hardening Verification (Docker Non-Root, No Source Maps, CI Gate & Full Audit)', () => {
  it('Monorepo root integrity: valid workspaces package.json and zero stray root files', () => {
    const rootPkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')
    ) as {
      name: string;
      workspaces?: string[];
      scripts?: Record<string, string>;
    };

    assert.equal(rootPkg.name, 'kore-base');
    assert.deepEqual(rootPkg.workspaces, ['packages/*', 'apps/*']);
    assert.ok(rootPkg.scripts?.['build:admin']);
    assert.ok(rootPkg.scripts?.['build:api']);
    assert.ok(rootPkg.scripts?.['build:web']);
    assert.ok(rootPkg.scripts?.lint);
    assert.ok(rootPkg.scripts?.test);
    assert.ok(rootPkg.scripts?.build);

    const forbiddenRootFiles = [
      '404.html',
      'index.html',
      'api.ts',
      'web-server.js',
      'postgres-schema.sql',
      'ghl-security-hardening-roadmap.json',
      'CHECKLIST-HARDENING-SEGURANCA.md',
    ];
    for (const fileName of forbiddenRootFiles) {
      assert.equal(
        fs.existsSync(path.join(REPO_ROOT, fileName)),
        false,
        `Stray root file must not exist: ${fileName}`
      );
    }
  });

  it('Med-16 & Low-18: Dockerfile runs as non-root USER node, strips *.map, preserves schema SQL, and aligns API_PORT/PORT healthcheck', () => {
    const dockerfile = fs.readFileSync(path.join(REPO_ROOT, 'Dockerfile'), 'utf8');

    assert.ok(/\bUSER\s+node\b/.test(dockerfile), 'Dockerfile runner must switch to USER node');
    assert.ok(
      dockerfile.includes('--chown=node:node') && dockerfile.includes('chown -R node:node /app'),
      'Dockerfile must grant node:node ownership on /app and /app/.data'
    );
    assert.ok(dockerfile.includes('/app/.data'), 'Dockerfile must pre-create writable /app/.data');
    assert.ok(
      dockerfile.includes("name '*.map' -delete"),
      'Dockerfile must strip *.map source maps from production image'
    );
    assert.ok(
      dockerfile.includes('postgres-schema.sql'),
      'Dockerfile must copy postgres-schema.sql into runner stage'
    );
    assert.ok(
      dockerfile.includes('${API_PORT:-${PORT:-8080}}/healthz'),
      'HEALTHCHECK must align API_PORT and PORT precedence with env.ts'
    );

    assert.equal(resolveApiPort({ API_PORT: '9001', PORT: '8080' }, true), 9001);
    assert.equal(resolveApiPort({ PORT: '8080' }, true), 8080);
    assert.equal(resolveApiPort({}, true), 8080);
    assert.equal(resolveApiPort({}, false), 3001);
  });

  it('Med-16: API, Web, and Admin build scripts disable production source maps by default', () => {
    const apiBuildScript = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/api/scripts/build-server.mjs'),
      'utf8'
    );
    const webBuildScript = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/web/scripts/build-web.mjs'),
      'utf8'
    );
    const adminViteConfig = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/admin/vite.config.ts'),
      'utf8'
    );

    assert.ok(
      apiBuildScript.includes("process.env.BUILD_SOURCEMAPS === 'true'") &&
        !apiBuildScript.includes('sourcemap: true'),
      'apps/api build script must disable sourcemaps by default'
    );
    assert.ok(
      webBuildScript.includes("process.env.BUILD_SOURCEMAPS === 'true'") &&
        !webBuildScript.includes('sourcemap: true'),
      'apps/web build script must disable sourcemaps by default'
    );
    assert.ok(
      adminViteConfig.includes('sourcemap: false'),
      'apps/admin Vite build must disable sourcemaps in production'
    );
  });

  it('High-12: .github/workflows/docker-publish.yml enforces verify CI gate (lint, test, build) before build-and-push', () => {
    const workflow = fs.readFileSync(
      path.join(REPO_ROOT, '.github/workflows/docker-publish.yml'),
      'utf8'
    );

    assert.ok(/^\s*verify:\s*$/m.test(workflow), 'Workflow must define verify job');
    assert.ok(workflow.includes('run: npm ci'), 'verify job must run npm ci');
    assert.ok(workflow.includes('run: npm run lint'), 'verify job must run npm run lint');
    assert.ok(workflow.includes('run: npm test'), 'verify job must run npm test');
    assert.ok(workflow.includes('run: npm run build'), 'verify job must run npm run build');
    assert.ok(
      /needs:\s*(\[\s*verify\s*\]|verify)/.test(workflow),
      'build-and-push must depend on verify job via needs'
    );
    assert.ok(workflow.includes('ghcr.io'), 'Workflow must preserve GHCR registry publish');
  });

  it('Final Hardening Audit: all SEC-01..SEC-08 test suites exist, are registered, and security headers + CORS remain intact', () => {
    const apiPkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'apps/api/package.json'), 'utf8')
    ) as { scripts: { test: string } };

    const expectedSuites = [
      'src/crm/sec01-monorepo-async-safety.test.ts',
      'src/crm/sec02-auth-impersonation-apikeys.test.ts',
      'src/crm/sec03-isolation-rbac-storage.test.ts',
      'src/crm/sec04-payments-ssrf-xss-crypto.test.ts',
      'src/crm/sec05-rate-limiting-abuse.test.ts',
      'src/crm/sec06-persistence-reliability.test.ts',
      'src/crm/sec07-frontend-booking-cors.test.ts',
      'src/crm/sec08-final-hardening-verification.test.ts',
    ];

    for (const suiteRel of expectedSuites) {
      assert.ok(
        fs.existsSync(path.join(REPO_ROOT, 'apps/api', suiteRel)),
        `Hardening test suite must exist on disk: ${suiteRel}`
      );
      assert.ok(
        apiPkg.scripts.test.includes(suiteRel),
        `Hardening test suite must be registered in apps/api/package.json: ${suiteRel}`
      );
    }

    const serverSource = fs.readFileSync(path.join(REPO_ROOT, 'apps/api/src/server.ts'), 'utf8');
    assert.ok(serverSource.includes('Content-Security-Policy'));
    assert.ok(serverSource.includes('X-Content-Type-Options'));
    assert.ok(serverSource.includes('X-Frame-Options'));
    assert.ok(CORS_ALLOWED_METHODS.includes('PUT'));
    assert.equal(isOriginAllowed('https://evil.example.com', ['https://crm.hubagy.com']), false);

    // Ensure no stale .map files remain in existing admin dist if built
    const adminDistMaps = collectFilesRecursive(path.join(REPO_ROOT, 'apps/admin/dist')).filter(
      (f) => f.endsWith('.map')
    );
    assert.equal(adminDistMaps.length, 0, 'apps/admin/dist must not contain *.map files');
  });
});
