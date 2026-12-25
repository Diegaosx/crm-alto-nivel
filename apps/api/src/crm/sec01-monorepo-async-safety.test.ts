import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express, { NextFunction, Request, Response } from 'express';
import { asyncHandler } from '../utils/async-handler';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const FORBIDDEN_ROOT_DUPLICATES = [
  '404.html',
  'index.html',
  'web-server.js',
  'postgres-schema.sql',
  'crm_multi_tenant_store.json',
  'CHECKLIST-CRM-GHL.md',
  'crm-ghl-roadmap.json',
];

test('SEC-01 [REL-01]: root monorepo package.json is intact and free of stray duplicates', () => {
  const rootPkgPath = path.join(REPO_ROOT, 'package.json');
  assert.equal(fs.existsSync(rootPkgPath), true, 'root package.json must exist');

  const pkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8')) as {
    name?: string;
    workspaces?: string[];
    scripts?: Record<string, string>;
  };

  assert.equal(pkg.name, 'kore-base', 'root package.json must remain the kore-base monorepo root');
  assert.ok(
    Array.isArray(pkg.workspaces) &&
      pkg.workspaces.includes('packages/*') &&
      pkg.workspaces.includes('apps/*'),
    'root package.json must declare packages/* and apps/* workspaces'
  );

  for (const requiredScript of ['build', 'build:admin', 'build:api', 'build:web', 'lint', 'test']) {
    assert.ok(
      typeof pkg.scripts?.[requiredScript] === 'string' && pkg.scripts[requiredScript].length > 0,
      `root package.json must define script "${requiredScript}"`
    );
  }

  for (const stray of FORBIDDEN_ROOT_DUPLICATES) {
    assert.equal(
      fs.existsSync(path.join(REPO_ROOT, stray)),
      false,
      `stray root duplicate "${stray}" must not exist at repository root`
    );
  }
});

test('SEC-01 [REL-05]: asyncHandler forwards rejected promises and sync throws to next(err)', async () => {
  const expectedReject = new Error('async boom');
  let capturedReject: unknown = null;

  const rejectingMiddleware = asyncHandler(async () => {
    throw expectedReject;
  });

  await new Promise<void>((resolve) => {
    rejectingMiddleware(
      {} as Request,
      {} as Response,
      ((err?: unknown) => {
        capturedReject = err;
        resolve();
      }) as NextFunction
    );
  });
  assert.equal(capturedReject, expectedReject);

  const expectedSyncThrow = new Error('sync boom');
  let capturedSync: unknown = null;
  const throwingMiddleware = asyncHandler(() => {
    throw expectedSyncThrow;
  });

  await new Promise<void>((resolve) => {
    throwingMiddleware(
      {} as Request,
      {} as Response,
      ((err?: unknown) => {
        capturedSync = err;
        resolve();
      }) as NextFunction
    );
  });
  assert.equal(capturedSync, expectedSyncThrow);

  let calledNext = false;
  const okMiddleware = asyncHandler(async () => {
    return 'ok';
  });
  okMiddleware(
    {} as Request,
    {} as Response,
    (() => {
      calledNext = true;
    }) as NextFunction
  );
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(calledNext, false);
});

test('SEC-01 [REL-05]: Express 4 app with asyncHandler routes rejections to 4-arg error middleware without unhandledRejection', async () => {
  const app = express();
  app.get(
    '/boom',
    asyncHandler(async () => {
      await Promise.resolve();
      throw new Error('simulated upstream failure');
    })
  );
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({
      error: 'Internal server error',
      handled: true,
      detail: err instanceof Error ? err.message : String(err),
    });
  });

  let unhandledCount = 0;
  const onUnhandled = () => {
    unhandledCount += 1;
  };
  process.on('unhandledRejection', onUnhandled);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/boom`);
    assert.equal(response.status, 500);
    const body = (await response.json()) as { handled?: boolean; error?: string };
    assert.equal(body.handled, true);
    assert.equal(body.error, 'Internal server error');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(unhandledCount, 0, 'must not trigger process unhandledRejection');
  } finally {
    process.off('unhandledRejection', onUnhandled);
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});

test('SEC-01 [REL-05 & REL-18]: zero unwrapped async Express 4 route handlers remain in API routes or Web SSR server', () => {
  const routesDir = path.join(REPO_ROOT, 'apps', 'api', 'src', 'routes');
  const routeFiles = fs
    .readdirSync(routesDir)
    .filter((file) => file.endsWith('.ts'))
    .map((file) => path.join(routesDir, file));

  const filesToInspect = [
    ...routeFiles,
    path.join(REPO_ROOT, 'apps', 'api', 'src', 'server.ts'),
    path.join(REPO_ROOT, 'apps', 'web', 'src', 'server.ts'),
  ];

  // Matches any `async (` passed directly as a callback argument after a comma or opening paren
  // WITHOUT being immediately wrapped by `asyncHandler(` or `asyncHandler<...>(`,
  // excluding `renderCachedPage(..., async () =>` helper callbacks.
  const routeAsyncLines: string[] = [];
  for (const filePath of filesToInspect) {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (!/\basync\s*\(/.test(line)) return;
      if (line.includes('asyncHandler')) return;
      if (line.includes('renderCachedPage')) return;
      if (line.includes('function ')) return;
      routeAsyncLines.push(`${path.relative(REPO_ROOT, filePath)}:${idx + 1}: ${line.trim()}`);
    });
  }

  assert.deepEqual(
    routeAsyncLines,
    [],
    `Found unwrapped async Express handlers:\n${routeAsyncLines.join('\n')}`
  );
});

test('SEC-01 [REL-18]: apps/web/src/server.ts and apps/api/src/server.ts enforce error middleware, graceful shutdown, and unhandledRejection guards', () => {
  const webServerSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'apps', 'web', 'src', 'server.ts'),
    'utf8'
  );
  assert.match(webServerSrc, /function asyncHandler\(/, 'web server must define asyncHandler');
  assert.match(
    webServerSrc,
    /app\.use\(\(err:\s*unknown,\s*req:\s*Request,\s*res:\s*Response,\s*_next:\s*NextFunction\)/,
    'web server must mount a 4-argument Express error middleware'
  );
  assert.match(webServerSrc, /process\.on\('SIGINT'/, 'web server must handle SIGINT shutdown');
  assert.match(webServerSrc, /process\.on\('SIGTERM'/, 'web server must handle SIGTERM shutdown');
  assert.match(
    webServerSrc,
    /process\.on\('unhandledRejection'/,
    'web server must register unhandledRejection guard'
  );

  const apiServerSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'apps', 'api', 'src', 'server.ts'),
    'utf8'
  );
  assert.match(
    apiServerSrc,
    /from '\.\/utils\/async-handler'/,
    'api server must import shared asyncHandler utility'
  );
  assert.match(
    apiServerSrc,
    /process\.on\('unhandledRejection'/,
    'api server must register unhandledRejection guard'
  );
});
