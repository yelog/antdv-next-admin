import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

function sandbox(context) {
  const dir = mkdtempSync(join(tmpdir(), 'antdv-init-'));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const create = (dir, ...args) =>
  spawnSync(process.execPath, ['scripts/create-project.mjs', dir, ...args], { encoding: 'utf8' });

function project(context, name, ...args) {
  const dir = join(sandbox(context), name);
  const result = create(dir, ...args);
  assert.equal(result.status, 0, result.stderr);
  const has = (file) => existsSync(join(dir, file));
  const read = (file) => readFileSync(join(dir, file), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(pkg.name, name);
  assert.ok(pkg.private);
  assert.deepEqual(lock.packages[''].dependencies, pkg.dependencies);
  assert.deepEqual(lock.packages[''].devDependencies, pkg.devDependencies);
  for (const id of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
    assert.ok(lock.packages['node_modules/' + id], id);
  }
  for (const ignored of ['node_modules', '.npmrc', '.env.local', '.git', '.github', 'dist'])
    assert.ok(!has(ignored), ignored);
  return { dir, pkg, has, read, lock };
}

test('minimal is a standalone layout with no admin or example dependencies', (context) => {
  const { pkg, has, lock } = project(context, 'plain', '-t', 'minimal');
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['antdv-next', 'vue', 'vue-router']);
  assert.ok(has('src/views/home/index.vue'));
  assert.ok(!has('src/views/system') && !has('src/views/examples') && !has('mock'));
  assert.ok(!pkg.scripts['generate:page'] && !pkg.scripts.doctor && !has('src/adapters'));
  assert.ok(!lock.packages['node_modules/echarts']);
});

test('starter drops heavyweight examples and can run the generated API tests independently', (context) => {
  const { dir, has, read, pkg, lock } = project(context, 'my-app');
  assert.deepEqual(readdirSync(join(dir, 'src/views/examples')), ['generator']);
  assert.ok(has('src/views/system/user/index.vue') && has('mock/business.ts'));
  assert.ok(has('.agents/skills/antdv-next-admin/SKILL.md'));
  for (const item of ['change-page', 'complex-form', 'troubleshooting', 'verify'])
    assert.ok(has('.agents/skills/antdv-next-admin/references/' + item + '.md'));
  assert.ok(pkg.scripts.doctor && has('docs/ai-workflows.md') && has('docs/continew.md'));
  assert.ok(!has('src/views/about') && !has('src/mock') && !has('src/locales/en-US.ts'));
  assert.match(read('src/router/examples.ts'), /import.meta.env.DEV/);
  assert.match(read('src/components/JsonInput/index.vue'), /a-textarea/);
  for (const id of ['echarts', '@tiptap/vue-3', '@milkdown/core', 'vue-codemirror']) {
    assert.ok(!pkg.dependencies[id] && !lock.packages['node_modules/' + id]);
  }
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'junction');
  const generated = spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      'scripts/generate-page.mjs',
      'src/views/examples/generator/asset-alias.json',
      '--write',
    ],
    { cwd: dir, encoding: 'utf8' },
  );
  assert.equal(generated.status, 0, generated.stderr);
  assert.ok(has('mock/modules/asset-alias.ts'));
  const run = spawnSync(
    process.execPath,
    ['node_modules/vitest/vitest.mjs', 'run', 'tests/unit/asset-alias-generated.spec.ts'],
    { cwd: dir, encoding: 'utf8' },
  );
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('features change source files and dependencies, including generator output', (context) => {
  const { dir, has, read, pkg } = project(
    context,
    'custom',
    '--no-mock',
    '--no-skills',
    '--i18n',
    '--charts',
    '--editors',
  );
  assert.ok(has('src/locales/ko-KR.ts') && has('src/components/Editor/index.vue'));
  assert.ok(has('src/components/Pro/ProChart/index.vue') && pkg.dependencies.echarts);
  assert.ok(!has('mock') && !has('src/mock') && !has('server') && !has('.agents'));
  assert.ok(!pkg.devDependencies['vite-plugin-mock-dev-server']);
  assert.doesNotMatch(read('vite.config.ts'), /mockDevServerPlugin/);
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'junction');
  const diagnose = spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      'scripts/doctor.mjs',
      '--sample',
      'docs/examples/continew-check.json',
    ],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, VITE_BACKEND_ADAPTER: 'continew' } },
  );
  assert.equal(diagnose.status, 0, diagnose.stderr);
  assert.match(diagnose.stdout, /Mock 已关闭/);
  const result = spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      'scripts/generate-page.mjs',
      '--openapi',
      'docs/examples/continew-notices.json',
      '--path',
      '/system/notice',
      '--name',
      'notice',
      '--write',
    ],
    { cwd: dir, encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.match(/^\+ /gm)?.length, 4);
  assert.ok(!has('mock'));
  assert.doesNotMatch(read('tests/unit/notice-generated.spec.ts'), /mock\/business/);
});

test('full retains the optional demo and examples', (context) => {
  const { has, pkg } = project(context, 'demo', '--template', 'full');
  assert.ok(has('src/mock/browser.ts') && has('src/views/about/index.vue'));
  assert.ok(has('.env.demo') && pkg.scripts['build:demo']);
  assert.ok(has('src/views/examples/code-editor/index.vue'));
});

test('invalid combinations and occupied or linked targets leave no partial project', (context) => {
  const dir = sandbox(context);
  for (const args of [
    ['-t', 'other'],
    ['--unknown'],
    ['-t', 'full', '--no-charts'],
    ['-t', 'minimal', '--mock'],
  ]) {
    assert.notEqual(create(dir, ...args).status, 0);
    assert.deepEqual(readdirSync(dir), []);
  }
  const link = join(sandbox(context), 'target');
  symlinkSync(dir, link, 'junction');
  assert.notEqual(create(link).status, 0);
  assert.deepEqual(readdirSync(dir), []);
  writeFileSync(join(dir, '.env.local'), 'keep');
  assert.notEqual(create(dir).status, 0);
  assert.deepEqual(readdirSync(dir), ['.env.local']);
  assert.equal(readFileSync(join(dir, '.env.local'), 'utf8'), 'keep');
});
