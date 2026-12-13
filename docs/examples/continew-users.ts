import type { ApiResponse, PageResult } from '../../src/types/api';
import type { User } from '../../src/types/auth';

// ContiNew Admin v4.2.0. The gateway supplies an authenticated, tenant-scoped GET.
type Get = (path: string) => Promise<Response>;

interface UserRow {
  id: string;
  username: string;
  nickname: string;
  email?: string;
  phone?: string;
  avatar?: string;
  gender?: number;
  status: 1 | 2;
  createTime: string;
  updateTime?: string;
}

function toUser(row: UserRow): User {
  if (
    !row ||
    typeof row.id !== 'string' ||
    !row.id ||
    typeof row.username !== 'string' ||
    (row.status !== 1 && row.status !== 2)
  ) {
    throw new Error('Invalid upstream user');
  }
  return {
    id: row.id,
    username: row.username,
    realName: row.nickname ?? '',
    email: row.email ?? '',
    phone: row.phone ?? '',
    avatar: row.avatar ?? '',
    gender: row.gender === 1 ? 'male' : row.gender === 2 ? 'female' : undefined,
    status: row.status === 1 ? 'active' : 'inactive',
    createdAt: row.createTime ?? '',
    updatedAt: row.updateTime ?? '',
    // The read-only list does not supply this application's full role/permission models.
    roles: [],
    permissions: [],
  };
}

function failure(code: number, message: string): Response {
  return Response.json({ code, success: false, message, data: null }, { status: code });
}

export async function readContiNewUsers(query: URLSearchParams, get: Get): Promise<Response> {
  const current = Number(query.get('current') ?? 1);
  const pageSize = Number(query.get('pageSize') ?? 10);
  const status = query.get('status');
  if (![current, pageSize].every((n) => Number.isSafeInteger(n) && n > 0)) {
    return failure(400, 'Invalid pagination');
  }
  if (query.get('email')?.trim() || (status && status !== 'active' && status !== 'inactive')) {
    return failure(400, 'Unsupported user filter');
  }

  const params = new URLSearchParams({
    page: String(current),
    size: String(pageSize),
    sort: 't1.id,desc',
  });
  const keyword = query.get('username')?.trim();
  if (keyword) params.set('description', keyword);
  if (status) params.set('status', status === 'active' ? '1' : '2');

  try {
    const upstream = await get('/system/user?' + params);
    if (!upstream.ok) return failure(upstream.status, 'User list request failed');
    const result = await upstream.json();
    if (result.code === 401 || result.code === 403) {
      return failure(result.code, 'User list access denied');
    }
    const page = result.data;
    if (
      result.success !== true ||
      result.code !== 0 ||
      !Array.isArray(page?.list) ||
      !Number.isSafeInteger(page.total) ||
      page.total < 0
    ) {
      return failure(502, 'Unexpected user list response');
    }
    const response: ApiResponse<PageResult<User>> = {
      code: 200,
      success: true,
      message: 'OK',
      data: { list: page.list.map(toUser), total: page.total, current, pageSize },
    };
    return Response.json(response);
  } catch {
    return failure(502, 'User list unavailable');
  }
}
