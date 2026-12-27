import type { ApiResponse } from '@/types/api';
import type { LoginParams, LoginResult, User } from '@/types/auth';

import { backend } from '@/adapters';
import { request } from '@/utils/request';

function tokenResponse(response: ApiResponse<unknown>): ApiResponse<LoginResult> {
  return { ...response, data: backend.readToken(response.data) };
}

export async function login(data: LoginParams): Promise<ApiResponse<LoginResult>> {
  const { auth } = backend;
  const body = auth.loginBody ? auth.loginBody(data) : data;
  return tokenResponse(await request.post(auth.login, body, { skipAuth: true }));
}

export function logout(): Promise<ApiResponse<null>> {
  return request.post(backend.auth.logout, undefined, {
    skipAuthRefresh: true,
    skipRedirect: true,
  });
}

export async function getUserInfo(): Promise<ApiResponse<User>> {
  const result = await request.get<ApiResponse<unknown>>(backend.auth.userInfo);
  return { ...result, data: backend.readUser(result.data) };
}

export async function refreshToken(token?: string): Promise<ApiResponse<LoginResult>> {
  const { refresh, refreshViaCookie } = backend.auth;
  if (!refresh || (!refreshViaCookie && !token)) throw new Error('No refresh token available');
  const result = await request.post<ApiResponse<unknown>>(
    refresh,
    refreshViaCookie ? undefined : { refreshToken: token },
    { skipAuth: true, skipAuthRefresh: true, skipErrorMessage: true, skipRedirect: true },
  );
  return tokenResponse(result);
}
