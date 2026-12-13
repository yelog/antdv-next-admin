import type { PageParams, PageResult, ApiResponse } from '@/types/api';
import type { User } from '@/types/auth';

export type ImportUser = Pick<User, 'username' | 'realName' | 'email'>;
export interface ImportRow extends ImportUser {
  line: number;
  error?: 'invalid' | 'duplicate' | 'rejected';
  saved?: boolean;
}

export function previewUsers(rows: string[][], labels: ImportUser): ImportRow[] {
  const header = rows[0]?.map((cell) => cell.trim().toLowerCase()) ?? [];
  const find = (label: string, ...aliases: string[]) =>
    header.findIndex((value) => value === label.toLowerCase() || aliases.includes(value));
  const name = find(labels.username, 'username', 'user name', 'user_name');
  const real = find(labels.realName, 'realname', 'real name', 'name', 'real_name');
  const mail = find(labels.email, 'email', 'e-mail');
  if ([name, real, mail].includes(-1)) throw new Error('Missing CSV header');
  const names = new Set<string>();
  const emails = new Set<string>();
  return rows.slice(1).map((cells, index): ImportRow => {
    const username = cells[name]?.trim() ?? '';
    const realName = cells[real]?.trim() ?? '';
    const email = cells[mail]?.trim() ?? '';
    const row = { line: index + 2, username, realName, email };
    if (
      cells.length !== header.length ||
      username.length < 3 ||
      username.length > 20 ||
      !realName ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return { ...row, error: 'invalid' };
    }
    if (names.has(username.toLowerCase()) || emails.has(email.toLowerCase())) {
      return { ...row, error: 'duplicate' };
    }
    names.add(username.toLowerCase());
    emails.add(email.toLowerCase());
    return row;
  });
}

// Keep each request within the page size already supported by the list API.
export async function readExportPages(
  read: (params: PageParams) => Promise<ApiResponse<PageResult<User>>>,
  filters: Record<string, unknown>,
  total: number,
  pageSize: number,
): Promise<User[]> {
  if (
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    !Number.isSafeInteger(total) ||
    total < 1
  ) {
    throw new Error('Invalid pagination');
  }
  const ids = new Set<string>();
  const rows: User[] = [];
  for (let current = 1; rows.length < total; current++) {
    // Stop on the first inconsistent page without starting additional requests.
    // oxlint-disable-next-line no-await-in-loop
    const { data, success } = await read({ ...filters, current, pageSize });
    if (
      !success ||
      data.total !== total ||
      data.list.length !== Math.min(pageSize, total - rows.length)
    ) {
      throw new Error('Result set changed');
    }
    for (const user of data.list) {
      if (ids.has(user.id)) throw new Error('Duplicate row');
      ids.add(user.id);
      rows.push(user);
    }
  }
  return rows;
}
