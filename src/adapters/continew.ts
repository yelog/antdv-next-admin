import type { PageParams } from '../types/api.ts';
import type { User } from '../types/auth.ts';
import type { DictData } from '../types/dict.ts';

import { codes, defineBackendAdapter, record, roleFromCode } from './define.ts';

// ContiNew Admin v4.2.0, via the same-origin gateway described in docs/continew.md.
// Only grant the two reads covered by this example. Never translate arbitrary codes or '*'.
const reads = [
  ['system:user:list', 'system.user.view', 'system.user'],
  ['system:notice:list', 'system.notice.view', 'system.notice'],
] as const;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function userRow(value: unknown): User {
  const row = record(value, 'ContiNew 用户');
  if (
    !text(row.id).trim() ||
    !text(row.username).trim() ||
    (row.status !== 1 && row.status !== 2)
  ) {
    throw new Error('请检查 ContiNew 用户的字符串 id、username 和 status');
  }
  return {
    id: text(row.id),
    username: text(row.username),
    realName: text(row.nickname),
    email: text(row.email),
    phone: text(row.phone),
    avatar: text(row.avatar),
    gender: row.gender === 1 ? 'male' : row.gender === 2 ? 'female' : undefined,
    status: row.status === 1 ? 'active' : 'inactive',
    createdAt: text(row.createTime),
    updatedAt: text(row.updateTime),
    roles: [],
    permissions: [],
  };
}

function currentUser(value: unknown): User {
  const info = record(value, 'ContiNew 当前用户');
  if (info.pwdExpired === true) throw new Error('请先在 ContiNew 更新已过期的密码');
  const permissions = codes(info.permissions, 'permissions');
  return {
    // UserInfo lacks the list's status and createTime fields.
    ...userRow({ ...info, status: info.status ?? 1, createTime: info.registrationDate }),
    roles: codes(info.roles, 'roles').map(roleFromCode),
    permissions: reads
      .filter(([upstream]) => permissions.includes(upstream))
      .map(([, code, resource]) => ({
        id: code,
        code,
        name: code,
        description: '',
        resource,
        action: 'view',
        type: 'menu',
      })),
  };
}

export function continewUserQuery(params: PageParams): Record<string, string> {
  const { current, pageSize, username, email, status } = params;
  if (![current, pageSize].every((n) => Number.isSafeInteger(n) && n > 0)) {
    throw new Error('ContiNew 页码和每页条数必须为正整数');
  }
  if (text(email).trim() || (status && status !== 'active' && status !== 'inactive')) {
    throw new Error('ContiNew 不支持该用户筛选条件');
  }
  const query: Record<string, string> = {
    page: String(current),
    size: String(pageSize),
    sort: 't1.id,desc',
  };
  const keyword = text(username).trim();
  if (keyword) query.description = keyword;
  if (status) query.status = status === 'active' ? '1' : '2';
  return query;
}

function noticeTypes(value: unknown): DictData[] {
  if (!Array.isArray(value)) throw new Error('ContiNew 公告类型应为数组');
  return value.map((item, index) => {
    const row = record(item, 'ContiNew 公告类型');
    if (!text(row.label).trim() || !(text(row.value).trim() || Number.isSafeInteger(row.value))) {
      throw new Error('请检查 ContiNew 公告类型的 label 和 value');
    }
    return {
      id: 'notice_type:' + row.value,
      typeCode: 'notice_type',
      label: text(row.label),
      value: String(row.value),
      sort: index,
      status: 'enabled',
      createTime: '',
      updateTime: '',
    };
  });
}

export const continewAdapter = defineBackendAdapter({
  name: 'continew',
  response: { successCode: 0, messageField: 'msg' },
  auth: {
    userInfo: '/auth/user/info',
    tokenField: 'accessToken',
    refreshViaCookie: true,
    loginBody: ({ username, password }) => ({ authType: 'ACCOUNT', username, password }),
    mapUser: currentUser,
  },
  pagination: { page: 'page', pageSize: 'size' },
  users: {
    path: '/system/user',
    query: continewUserQuery,
    mapRow: userRow,
    supportsEmail: false,
  },
  dict: { path: '/system/common/dict/notice_type', mapData: noticeTypes },
});
