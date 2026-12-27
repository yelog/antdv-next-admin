import type { User } from '../types/auth.ts';

import { codes, defineBackendAdapter, record, roleFromCode } from './define.ts';

function userRow(value: unknown): User {
  const row = record(value, '用户');
  const validId = typeof row.id === 'string' ? row.id.trim() : Number.isSafeInteger(row.id);
  if (!validId || typeof row.username !== 'string' || !row.username.trim())
    throw new Error('用户缺少 id 或 username');
  const text = (key: string) => (typeof row[key] === 'string' ? row[key] : '');
  return {
    id: String(row.id),
    username: row.username,
    realName: text('realName'),
    email: text('email'),
    avatar: text('avatar'),
    phone: text('phone'),
    status: row.status === 'inactive' ? 'inactive' : 'active',
    createdAt: text('createdAt'),
    updatedAt: text('updatedAt'),
    roles: [],
    permissions: [],
  };
}

// Copy the field names from your own API. Keep role codes separate from permission codes.
export const customAdapter = defineBackendAdapter({
  name: 'custom',
  response: { successCode: 0, messageField: 'msg', dataField: 'data' },
  auth: {
    login: '/auth/login',
    userInfo: '/auth/info',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
    tokenField: 'accessToken',
    mapUser(data) {
      const raw = record(data, '用户信息');
      return {
        ...userRow(raw),
        roles: codes(raw.roles, 'roles').map(roleFromCode),
        permissions: codes(raw.permissions, 'permissions').map((code) => ({
          id: code,
          code,
          name: code,
          description: '',
          resource: '',
          action: '',
          type: 'api',
        })),
      };
    },
  },
  pagination: { page: 'page', pageSize: 'size', list: 'records', total: 'total' },
  users: { path: '/users', mapRow: userRow },
  dict: { path: '/dict/data/all' },
});
