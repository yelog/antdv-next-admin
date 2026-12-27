import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

const run = promisify(execFile);
const doctor = (env, ...args) =>
  run(process.execPath, ['--experimental-strip-types', 'scripts/doctor.mjs', ...args], {
    env: {
      ...process.env,
      VITE_USE_MOCK: 'false',
      VITE_DEMO_MODE: 'false',
      VITE_BACKEND_ADAPTER: 'custom',
      VITE_API_BASE_URL: '/api',
      DEV_API_PROXY_TARGET: '',
      ...env,
    },
  });

test('doctor checks synthetic samples with the selected adapter, without revealing raw data', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'admin-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'responses.json');
  const sample = (data) => ({ code: 0, data });
  writeFileSync(
    file,
    JSON.stringify({
      login: sample({ accessToken: 'never-print-this' }),
      user: sample({ id: '7', username: 'reader', roles: [], permissions: [null] }),
      users: sample({ records: [], total: -1 }),
    }),
  );
  await assert.rejects(doctor({}, '--sample', file), (error) => {
    assert.match(error.stdout, /login/);
    assert.match(error.stderr, /permissions/);
    assert.match(error.stderr, /total/);
    assert.doesNotMatch(error.stdout + error.stderr, /never-print-this/);
    return error.code === 1;
  });
  await Promise.all(
    [
      ['custom', 'custom-responses'],
      ['continew', 'continew-check'],
    ].map(async ([name, fixture]) => {
      const { stdout } = await doctor(
        { VITE_BACKEND_ADAPTER: name },
        '--sample',
        'docs/examples/' + fixture + '.json',
      );
      assert.equal(stdout.match(/样本映射通过/g)?.length, 4);
    }),
  );
});

test('doctor only connects for --probe, reports anonymous access and rejects HTML or redirects', async (t) => {
  const requests = [];
  let status = 401;
  const server = createServer((req, res) => {
    requests.push([req.method, req.url, req.headers.authorization, req.headers.cookie]);
    if (status === 302) res.setHeader('Location', '/redirected');
    res.writeHead(status).end('<html>never-print-this</html>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const env = { DEV_API_PROXY_TARGET: 'http://127.0.0.1:' + server.address().port };
  await doctor(env);
  await assert.rejects(doctor({ ...env, VITE_USE_MOCK: 'true' }, '--probe'), /Mock/);
  await assert.rejects(
    doctor({ DEV_API_PROXY_TARGET: env.DEV_API_PROXY_TARGET + '/api' }, '--probe'),
    /DEV_API_PROXY_TARGET/,
  );
  assert.equal(requests.length, 0);
  assert.match((await doctor(env, '--probe')).stdout, /401/);
  status = 302;
  await assert.rejects(doctor(env, '--probe'), /302/);
  status = 200;
  await assert.rejects(doctor(env, '--probe'), /JSON/);
  assert.deepEqual(requests, Array(3).fill(['GET', '/api/auth/info', undefined, undefined]));
});
