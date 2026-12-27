import type { ApiResponse, PageParams, PageResult } from "@/types/api";
import type { Role } from "@/types/auth";

import { backend } from "@/adapters";
import { request } from "@/utils/request";

/**
 * Get role list
 */
export async function getRoleList(
  params: PageParams,
  options: { skipRedirect?: boolean } = {},
): Promise<ApiResponse<PageResult<Role>>> {
  const result = await request.get<ApiResponse<unknown>>("/roles", {
    ...options,
    params: backend.pageQuery(params),
  });
  return { ...result, data: backend.readPage<Role>(result.data, params) };
}

/**
 * Get role by ID
 */
export function getRoleById(id: string): Promise<ApiResponse<Role>> {
  return request.get(`/roles/${id}`);
}

/**
 * Create role
 */
export function createRole(data: Partial<Role>): Promise<ApiResponse<Role>> {
  return request.post("/roles", data);
}

/**
 * Update role
 */
export function updateRole(
  id: string,
  data: Partial<Role>,
): Promise<ApiResponse<Role>> {
  return request.put(`/roles/${id}`, data);
}

/**
 * Delete role
 */
export function deleteRole(id: string): Promise<ApiResponse<null>> {
  return request.delete(`/roles/${id}`);
}
