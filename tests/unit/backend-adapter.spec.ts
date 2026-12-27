import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { customAdapter } from '@/adapters/custom';
import { defineBackendAdapter } from '@/adapters/define';
import { selectBackend } from '@/adapters/registry';
import { getUserList } from '@/api/user';
import { useAuthStore } from '@/stores/auth';
import { request, service } from '@/utils/request';

import sample from '../../docs/examples/custom-responses.json';

vi.mock('@/adapters', async () => ({ backend: (await import('@/adapters/custom')).customAdapter }));
vi.mock('antdv-next', () => ({ message: { error: vi.fn() } }));
vi.mock('@/router', () => ({ default: { push: vi.fn() }, resetRouter: vi.fn() }));

describe('backend contracts', () => {
  it('keeps default envelopes and root lists intact, and rejects unknown adapter names', () => {
    const standard = selectBackend();
    const body = { code: 200, data: { token: 'sample' } };
    expect(standard.normalize(body)).toBe(body);
    expect(standard.readToken(body.data)).toEqual(body.data);
    const root = { records: [], total: 0 };
    expect(customAdapter.normalize(root)).toBe(root);
    expect(() => selectBackend('toString')).toThrow(/VITE_BACKEND_ADAPTER/);
    expect(() => selectBackend('invalid')).toThrow(/VITE_BACKEND_ADAPTER/);
  });

  it('maps zero-based pagination and preserves filters and unusual envelope fields', () => {
    const adapter = defineBackendAdapter({
      response: { successCode: 20000, dataField: 'result', messageField: 'msg' },
      pagination: { page: 'index', pageSize: 'limit', list: 'items', total: 'count', base: 0 },
    });
    const params = { current: 2, pageSize: 10, q: 'A' };
    expect(adapter.pageQuery(params)).toEqual({ index: 1, limit: 10, q: 'A' });
    const result = { items: ['a'], count: 11 };
    expect(adapter.normalize({ code: 20000, msg: 'ok', result })).toMatchObject({
      code: 200,
      success: true,
      message: 'ok',
      data: result,
    });
    expect(adapter.readPage<string>(result, params)).toEqual({
      current: 2,
      pageSize: 10,
      list: ['a'],
      total: 11,
    });
    expect(() => adapter.readPage({ items: [], count: -1 }, params)).toThrow(/count/);
    expect(() => adapter.readPage({}, params)).toThrow(/items/);
    expect(() => adapter.readDict([{}])).toThrow(/typeCode/);
    expect(() => adapter.readToken({})).toThrow(/token/);
  });
});

describe('custom adapter through the actual request interceptors', () => {
  const original = service.defaults.adapter;
  beforeEach(() => {
    const cache = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => cache.get(key) ?? null,
      setItem: (key: string, value: string) => cache.set(key, value),
      removeItem: (key: string) => cache.delete(key),
    });
    setActivePinia(createPinia());
  });
  afterEach(() => {
    service.defaults.adapter = original;
    setActivePinia(undefined);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('logs in with string permissions and maps user pagination without rewriting generated page queries', async () => {
    const calls: Array<[string | undefined, unknown]> = [];
    const replies = [
      sample.login,
      sample.user,
      sample.users,
      { code: 0, data: { records: [], total: 0 } },
    ];
    service.defaults.adapter = async (config) => {
      calls.push([config.url, config.params]);
      return { config, data: replies.shift(), status: 200, statusText: 'OK', headers: {} };
    };
    const store = useAuthStore();
    await store.login('reader', 'example');
    expect(store.userRoles).toEqual(['viewer']);
    expect(store.hasPermission('system.order.view')).toBe(true);
    expect(store.hasPermission('system.order.create')).toBe(false);
    const list = await getUserList({ current: 1, pageSize: 5, username: 'reader' });
    expect(list).toMatchObject({
      success: true,
      data: { list: [{ id: '7', username: 'reader' }], total: 1 },
    });
    await expect(request.get('/orders', { params: { offset: 3 } })).resolves.toMatchObject({
      code: 200,
      success: true,
    });
    expect(calls.slice(2)).toEqual([
      ['/users', { page: 1, size: 5, username: 'reader' }],
      ['/orders', { offset: 3 }],
    ]);
  });

  it('clears a partial login if the current user cannot be mapped', async () => {
    service.defaults.adapter = async (config) => ({
      config,
      data:
        config.url === '/auth/login'
          ? sample.login
          : { code: 0, data: { ...sample.user.data, permissions: [{}] } },
      status: 200,
      statusText: 'OK',
      headers: {},
    });
    const store = useAuthStore();
    await expect(store.login('reader', 'example')).rejects.toThrow(/permissions/);
    expect(store.token).toBeNull();
    expect(store.user).toBeNull();
  });

  it('only restores the cached identity for the same backend', () => {
    const store = useAuthStore();
    store.setToken('sample-token', 'sample-refresh');
    store.setUserInfo(customAdapter.readUser(sample.user.data));
    const reload = () => {
      const restored = useAuthStore(createPinia());
      restored.initAuth();
      return restored;
    };
    expect(reload().userPermissions).toContain('system.order.view');
    vi.stubEnv('VITE_API_BASE_URL', '/other');
    expect(reload()).toMatchObject({ token: null, refreshTokenValue: null, user: null });
    vi.unstubAllEnvs();
    localStorage.setItem('auth_backend', 'mock');
    expect(reload().userPermissions).toEqual([]);
    localStorage.removeItem('auth_backend');
    expect(reload().token).toBeNull();
  });

  it.each([{ code: 200 }, { code: 0, success: false }, { code: 500 }, { success: false }])(
    'rejects incompatible responses %o',
    async (fields) => {
      service.defaults.adapter = async (config) => ({
        config,
        data: { ...fields, msg: 'rejected' },
        status: 200,
        statusText: 'OK',
        headers: {},
      });
      await expect(request.get('/orders')).rejects.toThrow('rejected');
    },
  );
});
