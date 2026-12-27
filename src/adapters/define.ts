import type { PageParams, PageResult } from '../types/api.ts';
import type { LoginParams, LoginResult, Role, User } from '../types/auth.ts';
import type { DictData } from '../types/dict.ts';

export interface BackendOptions {
  name?: string;
  response?: { successCode?: number; messageField?: string; dataField?: string };
  auth?: {
    login?: string;
    userInfo?: string;
    logout?: string;
    refresh?: string | false;
    refreshViaCookie?: boolean;
    tokenField?: string;
    loginBody?: (params: LoginParams) => unknown;
    mapToken?: (data: unknown) => LoginResult;
    mapUser?: (data: unknown) => User;
  };
  pagination?: { page?: string; pageSize?: string; list?: string; total?: string; base?: 0 | 1 };
  users?: {
    path?: string;
    query?: (params: PageParams) => Record<string, unknown>;
    mapRow?: (row: unknown) => User;
    supportsEmail?: boolean;
  };
  dict?: { path?: string; mapData?: (data: unknown) => DictData[] };
}

export function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(label + ' 应为对象');
  }
  return value as Record<string, unknown>;
}

export function codes(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item.trim())) {
    throw new Error(field + ' 应为非空编码组成的字符串数组');
  }
  return [...new Set<string>(value)];
}

export function roleFromCode(code: string): Role {
  return {
    id: code,
    code,
    name: code,
    description: '',
    permissions: [],
    createdAt: '',
    updatedAt: '',
  };
}

export function defineBackendAdapter(options: BackendOptions = {}) {
  const response = {
    successCode: 200,
    messageField: 'message',
    dataField: 'data',
    ...options.response,
  };
  const auth = {
    login: '/auth/login',
    userInfo: '/auth/info',
    logout: '/auth/logout',
    refresh: '/auth/refresh',
    refreshViaCookie: false,
    tokenField: 'token',
    ...options.auth,
  };
  const pagination = {
    page: 'current',
    pageSize: 'pageSize',
    list: 'list',
    total: 'total',
    base: 1,
    ...options.pagination,
  };
  const users = { path: '/users', supportsEmail: true, ...options.users };
  const dict = { path: '/dict/data/all', ...options.dict };

  // Keep root-level lists and the original 200 envelope intact, including optional fields.
  function normalize(body: unknown): unknown {
    if (!body || typeof body !== 'object' || !options.response) return body;
    if (!('code' in body) && !('success' in body && body.success === false)) return body;
    const raw = record(body, '响应');
    const ok = raw.code === response.successCode && raw.success !== false;
    return {
      ...raw,
      code: ok ? 200 : raw.code,
      success: ok,
      message: raw[response.messageField] ?? raw.message ?? '',
      data: raw[response.dataField],
    };
  }

  function readToken(data: unknown): LoginResult {
    const value = record(auth.mapToken ? auth.mapToken(data) : data, '登录数据');
    const field = auth.mapToken ? 'token' : auth.tokenField;
    const token = value[field];
    if (typeof token !== 'string' || !token.trim()) throw new Error('登录数据缺少 ' + field);
    const { refreshToken, expiresIn } = value;
    if (refreshToken != null && typeof refreshToken !== 'string')
      throw new Error('refreshToken 应为字符串');
    if (expiresIn != null && (typeof expiresIn !== 'number' || !Number.isFinite(expiresIn)))
      throw new Error('expiresIn 应为秒数');
    return {
      token,
      ...(refreshToken && !auth.refreshViaCookie ? { refreshToken } : {}),
      ...(expiresIn != null ? { expiresIn } : {}),
    };
  }

  function readUser(data: unknown): User {
    const mapped = auth.mapUser ? auth.mapUser(data) : data;
    const user = record(mapped, '用户信息');
    if (!user.id || !user.username) throw new Error('用户信息缺少 id 或 username');
    for (const key of ['roles', 'permissions']) {
      const items = user[key];
      if (
        !Array.isArray(items) ||
        !items.every((item) => typeof item?.code === 'string' && item.code.trim())
      ) {
        throw new Error('请检查 ' + key + ' 的权限或角色编码映射');
      }
    }
    return mapped as User;
  }

  function readDict(data: unknown): DictData[] {
    const items = dict.mapData ? dict.mapData(data) : data;
    if (
      !Array.isArray(items) ||
      items.some(
        (item) =>
          !item?.typeCode ||
          item.value == null ||
          !item.label ||
          !['enabled', 'disabled'].includes(item.status),
      )
    ) {
      throw new Error('字典应为含 typeCode、label、value 和 status 的数组');
    }
    return items;
  }

  function pageQuery({ current, pageSize, ...filters }: PageParams): Record<string, unknown> {
    return {
      ...filters,
      [pagination.page]: current - 1 + pagination.base,
      [pagination.pageSize]: pageSize,
    };
  }

  function readPage<T>(
    data: unknown,
    params: PageParams,
    mapRow?: (row: unknown) => T,
  ): PageResult<T> {
    const value = record(data, '分页数据');
    const rows = value[pagination.list];
    const total = value[pagination.total];
    if (!Array.isArray(rows)) throw new Error(pagination.list + ' 应为数组');
    if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0)
      throw new Error(pagination.total + ' 应为非负整数');
    return {
      current: params.current,
      pageSize: params.pageSize,
      list: mapRow ? rows.map(mapRow) : rows,
      total,
    };
  }

  function readUsers(data: unknown, params: PageParams): PageResult<User> {
    const page = readPage<User>(data, params, users.mapRow);
    if (page.list.some((row) => row?.id == null || !row.username))
      throw new Error('用户列表缺少 id 或 username');
    return page;
  }

  return {
    name: options.name ?? 'default',
    response,
    auth,
    pagination,
    users,
    dict,
    normalize,
    readToken,
    readUser,
    readDict,
    pageQuery,
    readPage,
    readUsers,
  };
}

export type BackendAdapter = ReturnType<typeof defineBackendAdapter>;
