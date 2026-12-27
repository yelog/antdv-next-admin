import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const generator = 'src/views/examples/generator';
const script = 'scripts/generate-page.mjs';
const orders = [
  '--openapi',
  generator + '/orders-openapi.json',
  '--path',
  '/orders',
  '--name',
  'order',
];

function sandbox(context) {
  const dir = mkdtempSync(join(tmpdir(), 'antdv-page-'));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const path of ['package.json', script, generator])
    cpSync(path, join(dir, path), { recursive: true });
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'junction');
  const run = (...args) =>
    spawnSync(process.execPath, ['--experimental-strip-types', script, ...args], {
      cwd: dir,
      encoding: 'utf8',
    });
  return { dir, run };
}

test('the CLI previews a complete page, creates only new files and checks conflicts before writing', (context) => {
  const { dir, run } = sandbox(context);
  const input = generator + '/asset-alias.json';
  const command = (...args) => run(input, ...args);
  const preview = command();
  assert.equal(preview.status, 0, preview.stderr);
  const files = preview.stdout
    .split('\n')
    .filter((line) => line.startsWith('+ '))
    .map((line) => join(dir, line.slice(2)));
  assert.equal(files.length, 6);
  assert.ok(files.every((file) => !existsSync(file)));

  const created = command('--write');
  assert.equal(created.status, 0, created.stderr);
  assert.ok(files.every((file) => existsSync(file)));
  assert.match(readFileSync(files[0], 'utf8'), /<ProTable/);
  writeFileSync(files.at(-1), 'manually changed');
  rmSync(files[0]);
  const conflict = command('--write');
  assert.notEqual(conflict.status, 0);
  assert.match(conflict.stderr, /first change at line 1/);
  assert.equal(readFileSync(files.at(-1), 'utf8'), 'manually changed');
  assert.ok(!existsSync(files[0]));

  const contract = JSON.parse(readFileSync(join(dir, input), 'utf8'));
  writeFileSync(join(dir, input), JSON.stringify({ ...contract, slug: 'another-page' }));
  const duplicate = command('--write');
  assert.notEqual(duplicate.status, 0);
  assert.match(duplicate.stderr, /Duplicate endpoint/);
  assert.ok(!existsSync(join(dir, 'src/views/system/another-page')));
});

test('OpenAPI produces a read-only contract and the same preview as the saved JSON', (context) => {
  const { dir, run } = sandbox(context);
  const result = run(...orders, '--print-config');
  assert.equal(result.status, 0, result.stderr);
  const spec = JSON.parse(result.stdout);
  assert.equal(spec.slug, 'order');
  assert.equal(spec.permission, 'system.order');
  assert.equal(spec.endpoint, '/orders');
  assert.equal(spec.writes, false);
  assert.equal(spec.key, 'id');
  assert.equal(spec.list, 'records');
  assert.equal(spec.pageSize, 20);
  assert.equal(spec.rows[0].customer_name, 'Mina');
  assert.equal(spec.fields.find((field) => field.name === 'status').filter, 'status');
  assert.deepEqual(spec.skipped, ['lines']);
  assert.doesNotMatch(result.stdout, /S01/);
  const preview = run(...orders, '--dry-run');
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /^\/system\/order system\.order\.view GET$/m);
  assert.equal(preview.stdout.match(/^\+ /gm)?.length, 6);
  assert.doesNotMatch(preview.stdout, /request\.(post|put|delete)\(/);
  writeFileSync(join(dir, 'order.json'), result.stdout);
  assert.equal(run('order.json').stdout, preview.stdout);
  assert.ok(!existsSync(join(dir, 'src/views/system/order')));
  assert.ok(!existsSync(join(dir, 'mock')));
  const written = run(...orders, '--write');
  assert.equal(written.status, 0, written.stderr);
  assert.ok(existsSync(join(dir, 'mock/modules/order.ts')));
  const conflict = run(...orders, '--write');
  assert.notEqual(conflict.status, 0);
  assert.match(conflict.stderr, /Conflict: no files written/);
});

test('OpenAPI uses the selected schema and respects projects without mocks', (context) => {
  const { dir, run } = sandbox(context);
  writeFileSync(join(dir, generator, 'features.ts'), 'export const includeMocks = false;\n');
  const document = JSON.parse(readFileSync(join(dir, orders[1]), 'utf8'));
  document.paths['/returns'] = document.paths['/api/orders'];
  writeFileSync(join(dir, orders[1]), JSON.stringify(document));
  const args = ['--openapi', orders[1], '--path', '/api/returns', '--name', 'returns'];
  const preview = run(...args);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Preview only/);
  assert.match(preview.stdout, /result\.rows/);
  assert.match(preview.stdout, /received/);
  assert.doesNotMatch(preview.stdout, /SO-101|mock\/business/);
  assert.ok(!existsSync(join(dir, 'src/api/returns.ts')));
  const written = run(...args, '--write');
  assert.equal(written.status, 0, written.stderr);
  assert.equal(written.stdout.match(/^\+ /gm)?.length, 4);
  assert.match(readFileSync(join(dir, 'src/api/returns.ts'), 'utf8'), /'\/returns'/);
  assert.ok(!existsSync(join(dir, 'mock')));
});

test('invalid OpenAPI options fail before writing and custom row IDs can be selected explicitly', (context) => {
  const { dir, run } = sandbox(context);
  for (const [args, reason] of [
    [[...orders, '--dry-run'], /Choose one/],
    [[...orders, '--print-config'], /Choose one/],
    [[...orders, '--name', 'second'], /Specify each option once/],
    [[...orders, 'contract.json'], /--openapi/],
    [orders.slice(0, -2), /--name/],
    [[...orders.slice(0, -1), '../escape'], /route/],
    [['--openapi', orders[1], '--path', '/missing', '--name', 'order'], /\/orders, \/returns/],
    [['--openapi', generator + '/asset-alias.json', ...orders.slice(2)], /OpenAPI 3/],
  ]) {
    const result = run(...args, '--write');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, reason);
  }
  const document = JSON.parse(readFileSync(join(dir, orders[1]), 'utf8'));
  const media = document.paths['/api/orders'].get.responses[200].content['application/json'];
  media.example = { rows: [{ sku: 'a' }, { sku: 'b' }], total: 2 };
  writeFileSync(join(dir, orders[1]), JSON.stringify(document));
  const invalid = run(...orders, '--write');
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /--key/);
  const valid = run(...orders, '--key', 'sku', '--print-config');
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(JSON.parse(valid.stdout).key, 'sku');
  assert.ok(!existsSync(join(dir, 'src/views/system')));
  assert.ok(!existsSync(join(dir, 'mock')));
});
