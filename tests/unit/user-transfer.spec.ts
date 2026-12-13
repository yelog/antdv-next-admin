import type { PageParams } from '@/types/api';

import { describe, expect, it, vi } from 'vitest';

import { parseCSVText } from '@/utils/export';
import { previewUsers, readExportPages } from '@/views/system/user/transfer';

import { mockUsers } from '../../mock/data/users.data';

describe('user CSV preview', () => {
  const labels = { username: '用户名', realName: '真实姓名', email: '邮箱' };
  it('recognizes headers in different orders and preserves quoted fields', () => {
    const result = parseCSVText(
      '\uFEFFemail,姓名别称,真实姓名,用户名\r\ns@e.cn,other,"Smith, ""Sue""",smith\r\n',
    );
    expect(previewUsers(result, labels)).toEqual([
      { line: 2, username: 'smith', realName: 'Smith, "Sue"', email: 's@e.cn' },
    ]);
    expect(parseCSVText('"a\nb",c')).toEqual([['a\nb', 'c']]);
    expect(() => parseCSVText('"open,c')).toThrow('Unclosed');
    expect(() => previewUsers([['username', 'email']], labels)).toThrow('header');
  });
  it('reserves usernames and emails only after validation', () => {
    const rows = previewUsers(
      [
        ['用户名', '真实姓名', '邮箱'],
        ['user', 'Test', 'invalid'],
        ['user', 'Test', 'User@example.com'],
        ['USER', 'Duplicate', 'other@example.com'],
        ['another', 'Duplicate', 'user@example.com'],
        ['other', 'Bad', 'a@b.com', 'unexpected'],
      ],
      labels,
    );
    expect(rows.map((x) => x.error)).toEqual([
      'invalid',
      undefined,
      'duplicate',
      'duplicate',
      'invalid',
    ]);
  });
});

describe('filtered multi-page export', () => {
  function response(ids: string[], total = 3) {
    return {
      code: 200,
      message: 'ok',
      success: true,
      data: { list: ids.map((id) => ({ ...mockUsers[0], id })), total, current: 1, pageSize: 2 },
    };
  }
  it('restarts from page one and reuses the last applied filters on every page', async () => {
    const read = vi.fn(async ({ current }: PageParams) =>
      response(current === 1 ? ['a', 'b'] : ['c']),
    );
    const result = await readExportPages(read, { username: 'user', current: 7 }, 3, 2);
    expect(result.map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(read.mock.calls).toEqual([
      [{ username: 'user', current: 1, pageSize: 2 }],
      [{ username: 'user', current: 2, pageSize: 2 }],
    ]);
  });
  it('aborts on a changed count, partial page, failed response or duplicate primary key', async () => {
    for (const first of [
      response(['a', 'b'], 4),
      response(['a']),
      { ...response(['a', 'b']), success: false },
    ]) {
      const read = vi.fn(async () => first);
      await expect(readExportPages(read, {}, 3, 2)).rejects.toThrow('changed');
      expect(read).toHaveBeenCalledOnce();
    }
    await expect(
      readExportPages(
        async ({ current }) => response(current === 1 ? ['a', 'b'] : ['b']),
        {},
        3,
        2,
      ),
    ).rejects.toThrow('Duplicate');
  });
});
