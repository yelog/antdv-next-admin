import { existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';

const generator = 'src/views/examples/generator/';
const optional = {
  editors: /^(@codemirror\/|@uiw\/|@milkdown\/|@tiptap\/|vue-codemirror$)/,
  charts: /^(echarts|vue-echarts)$/,
  mock: /^(@faker-js\/faker|axios-mock-adapter|vite-plugin-mock-dev-server)$/,
};
const minimalPackages = [
  'vue',
  'vue-router',
  'antdv-next',
  '@antdv-next/auto-import-resolver',
  '@vitejs/plugin-vue',
  'unplugin-vue-components',
  'typescript',
  'vite',
  'vue-tsc',
  'oxlint',
  'oxfmt',
];

function manifest(name, config, pkg) {
  const minimal = config.template === 'minimal';
  const demo = config.template === 'full' && config.mock;
  const scripts = {
    dev: 'vite',
    build: 'vite build',
    preview: 'vite preview',
    'type-check': pkg.scripts['type-check'],
    lint: config.mock ? 'oxlint src mock' : 'oxlint src',
    format: config.mock ? 'oxfmt --write src mock' : 'oxfmt --write src',
  };
  if (!minimal) {
    scripts.doctor = pkg.scripts.doctor;
    scripts['generate:page'] = pkg.scripts['generate:page'];
    scripts['test:unit:run'] = pkg.scripts['test:unit:run'];
  }
  if (demo) scripts['build:demo'] = pkg.scripts['build:demo'];

  function select(packages) {
    return Object.fromEntries(
      Object.entries(packages).filter(([id]) => {
        if (minimal) return minimalPackages.includes(id);
        if (['@playwright/test', 'unplugin-auto-import'].includes(id)) return false;
        return !Object.entries(optional).some(
          ([feature, pattern]) => !config[feature] && pattern.test(id),
        );
      }),
    );
  }
  return {
    name,
    description: name,
    private: true,
    version: '0.1.0',
    type: 'module',
    scripts,
    dependencies: select(pkg.dependencies),
    devDependencies: select(pkg.devDependencies),
  };
}

// Preserve npm's tested dependency resolutions, including nested versions and native binaries.
// Walk the lockfile's node_modules paths like Node, without resolving anything over the network.
function projectLock({ name, version, dependencies, devDependencies }, lock) {
  const packages = { '': { name, version, dependencies, devDependencies } };
  const pending = [''];
  while (pending.length) {
    const parent = pending.pop();
    const node = packages[parent];
    const required = {
      ...node.dependencies,
      ...node.optionalDependencies,
      ...node.peerDependencies,
      ...(parent === '' && devDependencies),
    };
    for (const id of Object.keys(required)) {
      if (node.peerDependenciesMeta?.[id]?.optional && !node.dependencies?.[id]) continue;
      let path = 'node_modules/' + id;
      let prefix = parent;
      while (prefix) {
        const nested = prefix + '/node_modules/' + id;
        if (lock.packages[nested]) {
          path = nested;
          break;
        }
        prefix = prefix.slice(0, Math.max(0, prefix.lastIndexOf('/node_modules/')));
      }
      if (lock.packages[path] && !packages[path]) {
        packages[path] = lock.packages[path];
        pending.push(path);
      }
    }
  }
  return { name, version, lockfileVersion: lock.lockfileVersion, requires: true, packages };
}

function addFiles(files, entries) {
  for (const [path, source] of Object.entries(entries)) files.set(path, source);
}

function businessFiles(files, config, source) {
  const { mock, skills, i18n, charts, editors } = config;
  const full = config.template === 'full';
  const demo = full && mock;
  addFiles(files, source.business);
  for (const [path, contents] of Object.entries(source.src)) {
    if (!demo && path.startsWith('src/mock/')) continue;
    if (!full && (path.startsWith('src/views/about/') || path === 'src/stores/demoStateCache.ts'))
      continue;
    if (!full && path.startsWith('src/views/examples/') && !path.startsWith(generator)) continue;
    if (!i18n && /^src\/locales\/(en-US|ja-JP|ko-KR)\.ts$/.test(path)) continue;
    if (
      !charts &&
      (path.startsWith('src/components/Pro/ProChart/') ||
        path === 'src/views/dashboard/overview.ts')
    )
      continue;
    if (!editors && /^src\/components\/(Editor|Milkdown|Pro\/ProCodeEditor)\//.test(path)) continue;
    files.set(path, contents);
  }

  // A stale transformation must fail before the target directory is created.
  function edit(path, pattern, replacement = '') {
    const before = files.get(path).toString().replaceAll('\r\n', '\n');
    const after = before.replace(pattern, replacement);
    if (before === after) throw new Error('模板源文件已变更，请核对 ' + path);
    files.set(path, after);
  }
  for (const locale of i18n ? ['zh-CN', 'en-US', 'ja-JP', 'ko-KR'] : ['zh-CN']) {
    edit(
      'src/locales/' + locale + '.ts',
      "appName: 'Antdv Next Admin'",
      'appName: import.meta.env.VITE_APP_TITLE',
    );
  }
  files.set('.env.development', 'VITE_USE_MOCK=' + mock + '\n');
  files.set('.env.production', 'VITE_USE_MOCK=false\n');
  if (mock) {
    addFiles(files, source.mock);
  } else {
    edit('vite.config.ts', /import \{ mockDevServerPlugin \}.*\n/);
    edit('vite.config.ts', /      useMock &&[\s\S]*?\}\),\n/);
    edit('vite.config.ts', /const useMock = .*;/, 'const useMock = false;');
    files.set(generator + 'features.ts', 'export const includeMocks: boolean = false;\n');
  }
  if (demo) {
    files.set('.env.demo', 'VITE_USE_MOCK=false\nVITE_DEMO_MODE=true\n');
  } else {
    edit('src/main.ts', /import \{ service \}.*\n/);
    edit('src/main.ts', /  \/\/ Keep the mode checks[\s\S]*?\n  \}\n\n/);
    edit(
      'src/App.vue',
      /^import \{ (?:isStarter, usesMockData|demoNotifications|useNotificationStore) \}.*\n/gm,
    );
    edit('src/App.vue', /if \(usesMockData && !isStarter\) \{[\s\S]*?\n\}\n\n/);
    files.set(
      'src/constants/environment.ts',
      [
        'export const isStarter = ' + !full + ';',
        'export const isDemoBuild = false;',
        'export const usesMockData = ' +
          (mock ? "import.meta.env.DEV && import.meta.env.VITE_USE_MOCK === 'true'" : 'false') +
          ';',
        '',
      ].join('\n'),
    );
    files.delete('src/components/Layout/AICollabPanel.vue');
    const layout = 'src/components/Layout/AdminLayout.vue';
    edit(layout, /  defineAsyncComponent,\n/);
    edit(layout, /const AICollabPanel =[\s\S]*?;\n/, 'const AICollabPanel = null;\n');
  }
  if (!full) {
    files.set('src/router/examples.ts', source.starter['examples.ts']);
    edit('src/stores/index.ts', /export \{ useDemoStateCacheStore \}.*\n/);
    // The permission editor scans view files. Never import the development-only generator in production.
    edit(
      'src/views/system/permission/index.vue',
      /const viewModules = [\s\S]*?;\n/,
      "const viewModules = import.meta.glob(['/src/views/**/*.vue', '!/src/views/examples/**']);\n",
    );
  }
  if (!charts) files.set('src/views/dashboard/index.vue', source.starter['dashboard.vue']);
  if (!editors) {
    const json = 'src/components/JsonInput/index.vue';
    edit(
      json,
      /<ProCodeEditor[\s\S]*?\/>/,
      '<a-textarea v-model:value="rawJsonText" :rows="16" spellcheck="false" />',
    );
    edit(json, 'defineAsyncComponent, ');
    edit(json, /const ProCodeEditor = defineAsyncComponent\([\s\S]*?\);\n\n/);
  }
  if (!i18n) {
    files.set('src/locales/index.ts', source.starter['locales.ts']);
    files.delete('src/components/Layout/LanguageSwitch.vue');
    edit('src/settings.ts', 'showLanguageSwitch: true', 'showLanguageSwitch: false');
    edit('src/stores/settings.ts', /    const savedShowLanguageSwitch =[\s\S]*?;\n/);
    edit('src/stores/settings.ts', /    if \(savedShowLanguageSwitch[\s\S]*?\n    \}\n/);
    for (const file of ['src/views/login/index.vue', 'src/components/Layout/Header.vue']) {
      edit(file, /^.*LanguageSwitch (?:v-if|from).*\n/gm);
      edit(file, /^(?:import \{ useSettingsStore \}|const settingsStore =).*\n/gm);
    }
    const header = 'src/components/Layout/Header.vue';
    edit(header, /  GlobalOutlined,\n/);
    edit(header, ', setLocale, LOCALE_NATIVE_LABELS');
    edit(header, /    case 'lang-zh':[\s\S]*?(?=    case 'settings')/);
    edit(header, /  if \(settingsStore.showLanguageSwitch\) \{[\s\S]*?\n  \}\n\n/);
    const drawer = 'src/components/Layout/SettingsDrawer.vue';
    edit(drawer, /      <!-- Language Switch -->[\s\S]*?(?=      <!-- Actions -->)/);
    edit(drawer, /\nconst handleLanguageSwitchChange =[\s\S]*?\n\};\n/);
    edit('src/App.vue', /^import (?:enUS|jaJP|koKR) .*\n|^  '(?:en-US|ja-JP|ko-KR)': .*\n/gm);
  }
  if (skills) {
    const skill = '.agents/skills/antdv-next-admin/';
    addFiles(files, source.skills);
    files.set(
      'AGENTS.md',
      '# 业务开发\n\n先查看 [项目说明](README.md)、[AI 工作流](docs/ai-workflows.md) 和 [业务页面 Skill](' +
        skill +
        'SKILL.md)。以本项目已选模块和命令为准。\n',
    );
    files.set('CLAUDE.md', '@AGENTS.md\n');
  }
}

function guide(name, config) {
  const intro =
    '# ' +
    name +
    '\n\n推荐 Node.js 22.18+ LTS。运行 `npm ci`、`npm run dev`，打开 http://localhost:3000 。\n' +
    '运行 `npm run type-check`、`npm run lint`、`npm run build`，产物在 `dist/`。\n';
  if (config.template === 'minimal')
    return (
      intro +
      '\n在 `src/main.ts` 增加路由，首页为 `src/views/home/index.vue`。本模板没有登录与权限控制。\n'
    );
  return (
    intro +
    '\n## 测试\n\n模板 ' +
    config.template +
    '。已选功能 ' +
    (Object.keys(optional)
      .concat('skills', 'i18n')
      .filter((key) => config[key])
      .join('、') || '无附加功能') +
    '。\n\n' +
    (config.mock
      ? '开发 Mock 账号为 `admin / 123456` 和 `user / 123456`。接入真实 API 时在 `.env.development.local` 设置 `VITE_USE_MOCK=false`。'
      : '已移除 Mock。请先配置登录、当前用户和字典接口。') +
    '开发代理在 `.env.development.local` 设置 `DEV_API_PROXY_TARGET=http://127.0.0.1:8080`。生产默认访问同源 `/api`。[接口约定](docs/integration.md)\n\n' +
    '用 `npm run doctor` 检查后端配置。[ContiNew 网关示例](docs/continew.md) · [AI 开发流程](docs/ai-workflows.md)\n\n' +
    '登录后可访问 `/examples/generator`。也可以离线预览订单页。[业务页生成指南](docs/page-generator.md)\n\n' +
    '```bash\nnpm run generate:page -- --openapi src/views/examples/generator/orders-openapi.json --path /orders --name order --dry-run\n# 核对后将 --dry-run 替换为 --write 创建文件\nnpm run test:unit:run\n```\n'
  );
}

export function createProject(config, source, checkout) {
  const { target, template } = config;
  const name =
    basename(target)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'my-admin';
  if (checkout) {
    const fromTarget = relative(target, checkout);
    if (!isAbsolute(fromTarget) && !fromTarget.startsWith('..' + sep) && fromTarget !== '..') {
      throw new Error('不能写入模板所在目录或其父目录。');
    }
    const parent = relative(checkout, target).split(sep)[0];
    if (['src', 'mock', 'server', 'scripts', 'packages', 'node_modules', '.git'].includes(parent)) {
      throw new Error('请选择源码、工具和依赖目录之外的路径。');
    }
  }
  if (existsSync(target) && (!lstatSync(target).isDirectory() || readdirSync(target).length)) {
    throw new Error('目标目录不是空目录，未写入任何文件。');
  }
  const files = new Map(Object.entries(source.common));
  if (template === 'minimal') addFiles(files, source.minimal);
  else businessFiles(files, config, source);
  files.set('index.html', source.common['index.html'].replace('Antdv Next Admin', name));
  files.set('.env', 'VITE_APP_TITLE=' + name + '\nVITE_API_BASE_URL=/api\n');
  const pkg = manifest(name, config, source.manifest);
  files.set('package.json', JSON.stringify(pkg, null, 2) + '\n');
  files.set('package-lock.json', JSON.stringify(projectLock(pkg, source.lock), null, 2) + '\n');
  files.set('README.md', guide(name, config));
  for (const [path, data] of files) {
    const file = resolve(target, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data, { flag: 'wx', encoding: path.endsWith('.png') ? 'base64' : 'utf8' });
  }
  return files.size;
}
