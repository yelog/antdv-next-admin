import { describe, expect, it, vi } from 'vitest';

import { readContiNewUsers } from '../../docs/examples/continew-users';

describe('ContiNew v4.2 read-only example', () => {
  it('forwards a paged search and keeps the upstream filtered total and string IDs', async () => {
    const row = { id: '987654321987654321', username: 'y', nickname: 'Y', status: 2, gender: 0 };
    const get = vi.fn(async () =>
      Response.json({ code: 0, success: true, data: { total: 12, list: [row] } }),
    );
    const query = new URLSearchParams('current=2&pageSize=10&status=inactive&username=a%26b');
    const response = await readContiNewUsers(query, get);
    expect(get).toHaveBeenCalledWith(
      '/system/user?page=2&size=10&sort=t1.id%2Cdesc&description=a%26b&status=2',
    );
    expect(await response.json()).toMatchObject({
      code: 200,
      success: true,
      data: {
        current: 2,
        pageSize: 10,
        total: 12,
        list: [{ id: row.id, realName: 'Y', status: 'inactive' }],
      },
    });
  });

  it('preserves an empty page', async () => {
    const query = new URLSearchParams();
    const page = await readContiNewUsers(query, async () =>
      Response.json({ code: 0, success: true, data: { list: [], total: 0 } }),
    );
    expect(await page.json()).toMatchObject({ data: { list: [], total: 0 } });
  });

  it.each([
    [403, Response.json({ success: false, code: 403 })],
    [401, Response.json({}, { status: 401 })],
    [502, Response.json({ code: 0, success: true, data: {} })],
  ] as const)('reports %i instead of a successful empty page', async (expected, upstream) => {
    const response = await readContiNewUsers(new URLSearchParams(), async () => upstream);
    expect(response.status).toBe(expected);
  });

  it('rejects unsupported filters instead of dropping them', async () => {
    const get = vi.fn();
    const query = new URLSearchParams({ email: 'user@example.com' });
    expect((await readContiNewUsers(query, get)).status).toBe(400);
    expect(get).not.toHaveBeenCalled();
  });
});
