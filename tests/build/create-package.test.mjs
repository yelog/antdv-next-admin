import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

const run = promisify(execFile);
const packageRoot = resolve('packages/create-antdv-next-admin');

test('npm create resolves the packed CLI and forwards template options outside the checkout', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'antdv-npm-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // Isolate npm from the launching package manager, global installs and user configuration.
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    HOME: dir,
    npm_config_prefix: join(dir, 'prefix'),
    npm_config_cache: join(dir, 'pack-cache'),
    npm_config_pack_destination: dir,
    npm_config_update_notifier: 'false',
    npm_config_fetch_retries: '0',
    npm_config_audit: 'false',
    npm_config_yes: 'true',
  };
  const npm = (cwd, ...args) =>
    run('npm', args, { cwd, env, shell: process.platform === 'win32', timeout: 30000 });
  const { stdout } = await npm(packageRoot, 'pack', '--json');
  const [{ name, version, filename, integrity, files }] = JSON.parse(stdout);
  assert.equal(name, 'create-antdv-next-admin');
  assert.deepEqual(files.map(({ path }) => path).sort(), [
    'LICENSE',
    'README.md',
    'bin.mjs',
    'cli.mjs',
    'dist/template.json',
    'package.json',
    'project.mjs',
  ]);
  const tarball = readFileSync(join(dir, filename));
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
  assert.equal(manifest.bin[name], 'bin.mjs');
  assert.equal(version, manifest.version);
  assert.deepEqual(Object.keys(manifest.dependencies ?? {}), []);
  let downloads = 0;
  const registry = createServer((req, res) => {
    if (req.url === '/' + name) {
      const dist = { tarball: env.npm_config_registry + filename, integrity };
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          name,
          'dist-tags': { latest: version },
          versions: { [version]: { ...manifest, dist } },
        }),
      );
    } else if (req.url === '/' + filename) {
      downloads++;
      res.end(tarball);
    } else {
      res.writeHead(404).end();
    }
  });
  registry.listen(0, '127.0.0.1');
  await once(registry, 'listening');
  t.after(() => registry.close());
  env.npm_config_cache = join(dir, 'create-cache');
  env.npm_config_registry = 'http://127.0.0.1:' + registry.address().port + '/';

  await npm(
    dir,
    'create',
    'antdv-next-admin@latest',
    'my-admin',
    '--',
    '--template',
    'starter',
    '--i18n',
    '--no-mock',
  );
  assert.ok(downloads > 0);
  const project = join(dir, 'my-admin');
  const read = (path) => readFileSync(join(project, path), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(pkg.name, 'my-admin');
  assert.deepEqual(lock.packages[''].dependencies, pkg.dependencies);
  assert.deepEqual(lock.packages[''].devDependencies, pkg.devDependencies);
  assert.ok(lock.packages['node_modules/vue']);
  assert.ok(!lock.packages['node_modules/vite-plugin-mock-dev-server']);
  assert.ok(!existsSync(join(project, 'mock')));
  assert.match(read('.env.development'), /VITE_USE_MOCK=false/);
  assert.match(read('.gitignore'), /node_modules/);
  assert.ok(read('.agents/skills/antdv-next-admin/SKILL.md'));
  assert.ok(read('src/locales/en-US.ts'));
  assert.deepEqual(readFileSync(join(project, 'public/logo.png')), readFileSync('public/logo.png'));

  await npm(dir, 'create', 'antdv-next-admin', 'tiny', '--', '--template', 'minimal');
  assert.ok(existsSync(join(dir, 'tiny/src/views/home/index.vue')));
  assert.ok(!existsSync(join(dir, 'tiny/src/views/system')));
});
