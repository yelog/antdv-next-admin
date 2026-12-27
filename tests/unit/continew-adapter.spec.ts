import type { InternalAxiosRequestConfig } from 'axios';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { continewAdapter as adapter } from '@/adapters/continew';
import { selectBackend } from '@/adapters/registry';
import { logout } from '@/api/auth';
import { getAllDictData } from '@/api/dict';
import { getUserList } from '@/api/user';
import { useAuthStore } from '@/stores/auth';
import { service } from '@/utils/request';
import { inferContract, validateContract } from '@/views/examples/generator/contract';

import sample from '../../docs/examples/continew-check.json';
import notices from '../../docs/examples/continew-notices.json';

vi.mock('@/adapters', async () => ({
  backend: (await import('@/adapters/continew')).continewAdapter,
}));
vi.mock('antdv-next', () => ({ message: { error: vi.fn() } }));
vi.mock('@/router', () => ({ default: { push: vi.fn() }, resetRouter: vi.fn() }));

const transport = service.defaults.adapter;
afterEach(() => {
  service.defaults.adapter = transport;
  vi.unstubAllGlobals();
});

describe('ContiNew v4.2 same-origin gateway', () => {
  it('logs in, refreshes without a request body on 401, retries the read and logs out', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
    setActivePinia(createPinia());
    const calls: InternalAxiosRequestConfig[] = [];
    const replies = [
      sample.login,
      sample.user,
      sample.dict,
      { code: 401, msg: 'Expired', success: false },
      { ...sample.login, data: { ...sample.login.data, accessToken: 'sample-renewed' } },
      sample.users,
      { code: 0, data: null, success: true },
    ];
    service.defaults.adapter = async (config) => {
      calls.push(config);
      return { config, data: replies.shift(), status: 200, statusText: 'OK', headers: {} };
    };

    const store = useAuthStore();
    await store.login('reader', 'example');
    expect(store.userRoles).toEqual(['reader']);
    expect(store.userPermissions).toEqual(['system.user.view', 'system.notice.view']);
    expect(store.refreshTokenValue).toBeNull();
    const dict = await getAllDictData();
    expect(dict.data[0]).toMatchObject({ typeCode: 'notice_type', value: '1', status: 'enabled' });
    const page = await getUserList({
      current: 1,
      pageSize: 10,
      username: ' reader ',
      status: 'active',
    });
    expect(page.data).toMatchObject({
      current: 1,
      pageSize: 10,
      total: 1,
      list: [{ id: '501', realName: '只读用户', status: 'active', roles: [], permissions: [] }],
    });
    await logout();
    expect(calls.map(({ method, url }) => method + ' ' + url)).toEqual([
      'post /auth/login',
      'get /auth/user/info',
      'get /system/common/dict/notice_type',
      'get /system/user',
      'post /auth/refresh',
      'get /system/user',
      'post /auth/logout',
    ]);
    expect(JSON.parse(calls[0].data)).toEqual({
      authType: 'ACCOUNT',
      username: 'reader',
      password: 'example',
    });
    expect(calls[3].params).toEqual({
      page: '1',
      size: '10',
      description: 'reader',
      sort: 't1.id,desc',
      status: '1',
    });
    expect(calls[4].data).toBeUndefined();
    expect(calls[4].headers.has('Authorization')).toBe(false);
    expect(calls[5].headers.get('Authorization')).toBe('Bearer sample-renewed');
  });

  it('restricts cookie refresh to a local path and ignores body refresh tokens', () => {
    expect(selectBackend('continew', '/api')).toBe(adapter);
    expect(() => selectBackend('continew', '//gateway.invalid')).toThrow(/同源/);
    expect(() => selectBackend('continew', 'https://gateway.invalid')).toThrow(/同源/);
    expect(adapter.readToken({ ...sample.login.data, refreshToken: 'unused' })).toEqual({
      token: 'sample-only',
      expiresIn: 900,
    });
  });

  it('maps only explicit reads and rejects unsupported upstream values', () => {
    const user = {
      ...sample.user.data,
      roles: ['admin'],
      permissions: ['*', 'system:user:create'],
    };
    expect(adapter.readUser(user).permissions).toEqual([]);
    expect(() => adapter.readUser({ ...user, permissions: [{}] })).toThrow(/permissions/);
    expect(() => adapter.readUser({ ...user, pwdExpired: true })).toThrow(/过期/);
    expect(() => adapter.readDict([{ label: '通知', value: {} }])).toThrow(/value/);
    expect(() =>
      adapter.readUsers(
        { list: [{ id: 12, username: 'reader', status: 1 }], total: 1 },
        { current: 1, pageSize: 10 },
      ),
    ).toThrow(/id/);
    expect(adapter.users.supportsEmail).toBe(false);
    expect(() => adapter.users.query?.({ current: 1, pageSize: 10, email: 'example' })).toThrow(
      /筛选/,
    );
  });

  it('generates a read-only notice contract matching the mapped permission', () => {
    const spec = inferContract(notices, '/system/notice', 'notice');
    validateContract(spec);
    expect(spec).toMatchObject({
      key: 'id',
      page: 'page',
      size: 'size',
      list: 'list',
      total: 'total',
      base: 1,
      writes: false,
    });
    expect(spec.fields.filter((field) => field.filter).map((field) => field.filter)).toEqual([
      'title',
      'type',
    ]);
    const permissions = adapter.readUser(sample.user.data).permissions.map((item) => item.code);
    expect(permissions).toContain(spec.permission + '.view');
  });
});
