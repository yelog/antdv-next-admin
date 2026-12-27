import type { ApiResponse, PageResult } from '../../src/types/api';
import type { User } from '../../src/types/auth';

import { continewAdapter, continewUserQuery } from '../../src/adapters/continew.ts';

// ContiNew Admin v4.2.0. The gateway supplies an authenticated, tenant-scoped GET.
type Get = (path: string) => Promise<Response>;

function failure(code: number, message: string): Response {
  return Response.json({ code, success: false, message, data: null }, { status: code });
}

export async function readContiNewUsers(query: URLSearchParams, get: Get): Promise<Response> {
  const params = {
    current: Number(query.get('current') ?? 1),
    pageSize: Number(query.get('pageSize') ?? 10),
    username: query.get('username'),
    email: query.get('email'),
    status: query.get('status'),
  };
  let search: URLSearchParams;
  try {
    search = new URLSearchParams(continewUserQuery(params));
  } catch {
    return failure(400, 'Invalid pagination or unsupported user filter');
  }

  try {
    const upstream = await get(continewAdapter.users.path + '?' + search);
    if (!upstream.ok) return failure(upstream.status, 'User list request failed');
    const result = await upstream.json();
    if (result.code === 401 || result.code === 403) {
      return failure(result.code, 'User list access denied');
    }
    if (result.success !== true || result.code !== continewAdapter.response.successCode) {
      return failure(502, 'Unexpected user list response');
    }
    const response: ApiResponse<PageResult<User>> = {
      code: 200,
      success: true,
      message: 'OK',
      data: continewAdapter.readUsers(result.data, params),
    };
    return Response.json(response);
  } catch {
    return failure(502, 'User list unavailable');
  }
}
