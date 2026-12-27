import { continewAdapter } from './continew.ts';
import { customAdapter } from './custom.ts';
import { type BackendAdapter, defineBackendAdapter } from './define.ts';

const adapters = {
  default: defineBackendAdapter(),
  custom: customAdapter,
  continew: continewAdapter,
};

export function selectBackend(name = 'default', baseURL = '/api'): BackendAdapter {
  if (!Object.hasOwn(adapters, name))
    throw new Error('未知 VITE_BACKEND_ADAPTER，请检查 src/adapters/registry.ts');
  const adapter = adapters[name as keyof typeof adapters];
  if (adapter.auth.refreshViaCookie && !/^\/(?![\\/])/.test(baseURL)) {
    throw new Error('Cookie 刷新需要同源网关，请将 VITE_API_BASE_URL 设置为 /api');
  }
  return adapter;
}
