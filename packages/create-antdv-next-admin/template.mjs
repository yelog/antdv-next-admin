import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const checkout = resolve(import.meta.dirname, '../..');
const presets = join(import.meta.dirname, 'templates');

// npm omits lockfiles and can rename .gitignore. Store template inputs as data so the
// published CLI needs neither a checkout nor a second download at generation time.
function read(root, path) {
  return readFileSync(join(root, path), path.endsWith('.png') ? 'base64' : 'utf8');
}

function select(paths) {
  return Object.fromEntries(paths.map((path) => [path, read(checkout, path)]));
}

function tree(root, directory = '') {
  const files = {};
  function visit(folder) {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const path = folder ? folder + '/' + entry.name : entry.name;
      if (entry.isDirectory()) visit(path);
      if (!entry.isFile() || !/\.(ts|vue|css|png|json)$/.test(path)) continue;
      if (path === 'src/assets/images/avatar.png') continue;
      files[path] = read(root, path);
    }
  }
  visit(directory);
  return files;
}

export function loadTemplate() {
  return {
    manifest: JSON.parse(read(checkout, 'package.json')),
    lock: JSON.parse(read(checkout, 'package-lock.json')),
    common: select([
      '.editorconfig',
      '.gitignore',
      '.oxfmtrc.json',
      '.oxlintrc.json',
      'LICENSE',
      'index.html',
      'public/logo.png',
      'tsconfig.json',
      'tsconfig.node.json',
      'src/vite-env.d.ts',
    ]),
    minimal: tree(join(presets, 'minimal')),
    starter: tree(join(presets, 'starter')),
    src: tree(checkout, 'src'),
    business: select([
      'vite.config.ts',
      'vitest.config.ts',
      'scripts/generate-page.mjs',
      'scripts/doctor.mjs',
      'docs/ai-workflows.md',
      'docs/continew.md',
      'docs/examples/continew-check.json',
      'docs/examples/continew-notices.json',
      'docs/examples/custom-responses.json',
      'tests/unit/backend-adapter.spec.ts',
      'tests/unit/continew-adapter.spec.ts',
      'docs/page-generator.md',
      'docs/integration.md',
      'docs/examples/continew-users.ts',
      'tests/unit/crud-form-session.spec.ts',
      'tests/unit/pro-table-request.spec.ts',
      'tests/unit/pro-table-search.spec.ts',
      'tests/unit/pro-form-rules.spec.ts',
      'tests/unit/table-views.spec.ts',
      'tests/unit/continew-users.spec.ts',
    ]),
    mock: { ...tree(checkout, 'mock'), ...tree(checkout, 'server') },
    skills: select([
      '.agents/skills/antdv-next-admin/SKILL.md',
      '.agents/skills/antdv-next-admin/references/change-page.md',
      '.agents/skills/antdv-next-admin/references/complex-form.md',
      '.agents/skills/antdv-next-admin/references/troubleshooting.md',
      '.agents/skills/antdv-next-admin/references/verify.md',
      '.agents/skills/antdv-next-admin/references/trial.md',
    ]),
  };
}
