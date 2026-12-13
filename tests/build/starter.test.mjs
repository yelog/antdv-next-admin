import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, resolveConfig } from 'vite';

test('Starter keeps the user workflow and omits demo modules and links', async () => {
  const result = await build({
    mode: 'starter',
    logLevel: 'error',
    build: { write: false, reportCompressedSize: false },
  });
  const chunks = [result]
    .flat()
    .flatMap((output) => output.output)
    .filter((item) => item.type === 'chunk');
  const modules = chunks.flatMap((chunk) =>
    Object.keys(chunk.modules).map((id) => id.replaceAll('\\', '/')),
  );
  for (const page of ['login', 'dashboard', 'system/user', 'system/permission']) {
    assert.ok(
      modules.some((id) => id.endsWith(`/src/views/${page}/index.vue`)),
      page,
    );
  }
  assert.deepEqual(
    modules.filter((id) =>
      /\/src\/(views\/(examples|about)\/|mock\/browser\.ts|components\/Layout\/AICollabPanel\.vue)/.test(
        id,
      ),
    ),
    [],
  );
  for (const chunk of chunks) {
    assert.doesNotMatch(
      chunk.code,
      /异地登录|\/examples\/|github\.com\/yelog\/antdv-next-admin|antdv-next-admin-doc\.yelog\.org/,
      chunk.fileName,
    );
  }
});

test('development mock, API proxy and preview are mutually exclusive', async (context) => {
  const previous = { ...process.env };
  context.after(() => {
    for (const key of ['VITE_USE_MOCK', 'VITE_DEMO_MODE', 'DEV_API_PROXY_TARGET']) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });

  const target = 'http://127.0.0.1:8080';
  process.env.DEV_API_PROXY_TARGET = target;
  process.env.VITE_DEMO_MODE = 'false';
  const hasMock = (config) => config.plugins.some((p) => p.name === 'vite-plugin-mock-dev-server');
  const config = (mode, preview = false) =>
    resolveConfig({ mode, logLevel: 'error' }, 'serve', 'development', 'development', preview);

  const modes = ['development', 'starter'];
  process.env.VITE_USE_MOCK = 'true';
  for (const mock of await Promise.all(modes.map((mode) => config(mode)))) {
    assert.ok(hasMock(mock));
    assert.equal(mock.server.proxy?.['/api'], undefined);
  }
  for (const preview of await Promise.all(modes.map((mode) => config(mode, true)))) {
    assert.equal(hasMock(preview), false);
    assert.equal(preview.server.proxy?.['/api'], undefined);
  }
  process.env.VITE_USE_MOCK = 'false';
  for (const real of await Promise.all(modes.map((mode) => config(mode)))) {
    assert.equal(hasMock(real), false);
    assert.equal(real.server.proxy['/api'].target, target);
    assert.equal(real.env.DEV_API_PROXY_TARGET, undefined);
  }
});
