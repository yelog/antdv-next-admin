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

test('the CLI previews a complete page, creates only new files and checks conflicts before writing', (context) => {
  const dir = mkdtempSync(join(tmpdir(), 'antdv-page-'));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const generator = 'src/views/examples/generator';
  const script = 'scripts/generate-page.mjs';
  for (const path of ['package.json', script, generator])
    cpSync(path, join(dir, path), { recursive: true });
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'junction');
  const input = generator + '/asset-alias.json';
  const command = (...args) =>
    spawnSync(process.execPath, ['--experimental-strip-types', script, input, ...args], {
      cwd: dir,
      encoding: 'utf8',
    });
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
