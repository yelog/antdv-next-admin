import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadEnv } from 'vite';

import { selectBackend } from '../src/adapters/registry.ts';
import { includeMocks } from '../src/views/examples/generator/features.ts';

const help = `npm run doctor -- [--mode development|starter|production|demo] [--sample file.json] [--probe]
默认只检查本地配置。--sample 离线检查脱敏响应。--probe 对已配置的当前用户接口发送一次匿名 GET。`;

function apiURL(base, target, path) {
  const relative = base.startsWith('/') && !base.startsWith('//');
  const parse = (value, label) => {
    const url = URL.canParse(value) && new URL(value);
    if (
      !url ||
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error('请检查 ' + label + '，使用 HTTP(S) 地址且不要包含凭据、查询或片段');
    }
    return url;
  };
  if (target) {
    const proxy = parse(target, 'DEV_API_PROXY_TARGET');
    if (proxy.pathname !== '/' || !relative || !/^\/api(?:\/|$)/.test(base)) {
      throw new Error('开发代理只转发 /api，DEV_API_PROXY_TARGET 只填协议、主机和端口');
    }
  }
  if (relative && /[?#\\]/.test(base)) throw new Error('请检查 VITE_API_BASE_URL 的相对路径');
  if (relative && !target) return null;
  return parse(
    (relative ? target.replace(/\/$/, '') : '') + base.replace(/\/$/, '') + path,
    'VITE_API_BASE_URL',
  );
}

function checkResponse(adapter, key, body) {
  const result = adapter.normalize(body);
  if (result?.code !== 200 || result.success === false)
    throw new Error('请检查业务成功码和 success 字段');
  switch (key) {
    case 'login':
      adapter.readToken(result.data);
      break;
    case 'user': {
      const user = adapter.readUser(result.data);
      if (!user.permissions.length) console.warn('提示：权限为空，请核对菜单所需的 .view 编码');
      break;
    }
    case 'dict':
      adapter.readDict(result.data);
      break;
    case 'users':
      adapter.readUsers(result.data, { current: 1, pageSize: 10 });
      break;
  }
}

function inspectSamples(adapter, file) {
  let samples;
  try {
    samples = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error('无法读取 --sample，请提供有效的本地 JSON 文件');
  }
  const keys = ['login', 'user', 'dict', 'users'];
  if (
    !samples ||
    typeof samples !== 'object' ||
    !Object.keys(samples).length ||
    Object.keys(samples).some((k) => !keys.includes(k))
  ) {
    throw new Error('请提供含 login、user、dict、users 中至少一项的脱敏响应集');
  }
  for (const [key, body] of Object.entries(samples)) {
    try {
      checkResponse(adapter, key, body);
      console.log('✓ ' + key + ' 样本映射通过');
    } catch (error) {
      console.error(
        '✗ ' + key + ' 映射失败，请检查 src/adapters/' + adapter.name + ' 配置。' + error.message,
      );
      process.exitCode = 1;
    }
  }
}

async function probe(adapter, endpoint) {
  if (!endpoint) throw new Error('同源相对路径没有可直接访问的地址，请配置开发代理或完整 API 地址');
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      redirect: 'manual',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new Error('无法连接后端，请检查服务、端口和代理目标');
  }
  if (response.status === 401 || response.status === 403) {
    return console.log(
      '✓ 后端可达，匿名请求被拒绝（HTTP ' + response.status + '），登录和权限仍需在浏览器中验证',
    );
  }
  if (!response.ok)
    throw new Error('当前用户接口返回 HTTP ' + response.status + '，请检查路径和网关转发');
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error('接口未返回 JSON，请检查 /api 是否回退到了 index.html');
  }
  if (body?.code === 401 || body?.code === 403)
    return console.log('✓ 后端可达，匿名请求被拒绝，登录和权限仍需在浏览器中验证');
  checkResponse(adapter, 'user', body);
  console.log('✓ 当前用户接口返回可映射的数据，请核对是否应允许匿名访问');
}

async function main() {
  const { values } = parseArgs({
    options: {
      mode: { type: 'string', default: 'development' },
      sample: { type: 'string' },
      probe: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(help);
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 18)) throw new Error('请使用 Node.js 22.18+');
  const { mode } = values;
  if (!['development', 'production', 'demo', 'starter'].includes(mode)) throw new Error(help);
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'DEV_API_PROXY_TARGET']);
  const dev = mode === 'development' || mode === 'starter';
  const demo = mode !== 'starter' && env.VITE_DEMO_MODE === 'true';
  const mock = demo || (dev && env.VITE_USE_MOCK === 'true');
  if (!includeMocks && mock)
    throw new Error('该项目已移除 Mock，请关闭 VITE_USE_MOCK 和 VITE_DEMO_MODE');
  const base = env.VITE_API_BASE_URL;
  if (!base) throw new Error('缺少 VITE_API_BASE_URL');
  const adapter = selectBackend(env.VITE_BACKEND_ADAPTER, base);
  const target = dev ? env.DEV_API_PROXY_TARGET : undefined;
  const endpoint = apiURL(base, target, adapter.auth.userInfo);
  console.log(
    '✓ Node.js ' + process.versions.node + ' · ' + mode + ' · 配置的适配器 ' + adapter.name,
  );
  console.log(
    mock
      ? '提示：Mock 已启用，应用使用默认契约。接入真实 API 请关闭 Mock 并重启'
      : '✓ Mock 已关闭 · ' +
          (target ? '开发代理' : endpoint ? '直连 API' : '同源 API，需要网关转发'),
  );
  if (endpoint?.hostname === 'api.example.com')
    throw new Error('请将示例 API 地址改成部署环境地址');
  if (values.sample !== undefined) inspectSamples(adapter, values.sample);
  if (values.probe) {
    if (mock) throw new Error('请先关闭 Mock 再使用 --probe');
    await probe(adapter, endpoint);
  }
}

try {
  await main();
} catch (error) {
  console.error('✗ ' + error.message);
  process.exitCode = 1;
}
