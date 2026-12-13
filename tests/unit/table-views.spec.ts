import type { TableLayout, TableView } from '@/utils/tableViews';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, effectScope, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useTableViews } from '@/components/Pro/ProTable/composables/useTableViews';
import {
  listTableViews,
  loadTablePreferences,
  restoreViewColumns,
  saveTablePreferences,
  shareableFilters,
} from '@/utils/tableViews';

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { id: 'alice' } }) }));
vi.mock('@/locales', () => ({ $t: (key: string) => key }));

const layout: TableLayout = {
  density: 'large',
  showIndexColumn: false,
  columns: [
    { key: 'restricted', checked: true },
    { key: 'status', checked: true, width: 174, fixed: 'left' },
    { key: 'role', checked: false },
  ],
};
const view: TableView = { id: 'one', name: 'Enabled', filters: { status: 'active' }, layout };
const entries = new Map<string, string>();

beforeEach(() => {
  entries.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('table views', () => {
  it('persists only allowlisted filters and keeps account, page and version isolated', () => {
    const filters = {
      status: 'active',
      username: 'personal',
      email: 'private@example.com',
      action: 'create',
    };
    expect(saveTablePreferences('alice', 'users', { layout, views: [{ ...view, filters }] })).toBe(
      true,
    );
    expect([...entries.values()][0]).not.toMatch(/personal|private|create/);
    expect(loadTablePreferences('alice', 'users')).toEqual({ layout, views: [view] });
    expect(loadTablePreferences('alice', 'operationLogs')).toEqual({ views: [] });
    expect(listTableViews('bob')).toEqual([]);
    expect(listTableViews('alice')).toEqual([
      { id: 'one', name: 'Enabled', path: '/organization/user', query: { view: 'one' } },
    ]);
    const [storageKey, value] = [...entries][0];
    entries.delete(storageKey);
    entries.set(storageKey.replace(':v1:', ':v0:'), value);
    expect(listTableViews('alice')).toEqual([]);
  });

  it('resets the layout without removing named views and deletes without restoring a layout', () => {
    saveTablePreferences('alice', 'users', { layout, views: [view] });
    saveTablePreferences('alice', 'users', { layout: undefined });
    expect(loadTablePreferences('alice', 'users')).toEqual({ views: [view] });
    saveTablePreferences('alice', 'users', { views: [] });
    expect(listTableViews('alice')).toEqual([]);
  });

  it('restores column order and preferences against current definitions and adds new columns', () => {
    const defaults = [
      { key: 'role', checked: true, column: { width: 140, title: 'Role' } },
      { key: 'status', checked: true, column: { width: 80, title: 'Status' } },
      { key: 'created', checked: true, column: { width: 120, title: 'Created' } },
    ];
    const restored = restoreViewColumns(defaults, layout);
    expect(restored.map((item) => item.key)).toEqual(['status', 'role', 'created']);
    expect(restored[0]).toMatchObject({ fixed: 'left', column: { width: 174, title: 'Status' } });
    expect(restored[1].checked).toBe(false);
    expect(defaults[0].checked).toBe(true);
    expect(restoreViewColumns(defaults.slice(0, 1), layout)[0].checked).toBe(true);
  });

  it('rejects unrecognized fields, non-scalar values, invalid dates and per-page enum mismatches', () => {
    const filters = {
      status: 'fail',
      module: 'userManagement',
      action: 'delete',
      date: '2024-02-29',
    };
    expect(
      shareableFilters('operationLogs', { ...filters, email: 'private', pageSize: 50, view: 'x' }),
    ).toEqual(filters);
    expect(shareableFilters('users', filters)).toEqual({});
    expect(
      shareableFilters('operationLogs', {
        action: ['delete'],
        status: 'active',
        module: 'other',
        date: '2026-02-29',
      }),
    ).toEqual({});
    expect(shareableFilters('operationLogs', { date: 'today' })).toEqual({});
  });

  it('ignores damaged storage and reports failed writes without throwing', () => {
    expect(saveTablePreferences('', 'users', { views: [view] })).toBe(false);
    saveTablePreferences('alice', 'users', { views: [view] });
    const key = [...entries.keys()][0];
    entries.set(key, '{');
    expect(listTableViews('alice')).toEqual([]);
    entries.set(
      key,
      JSON.stringify({ views: [null, {}, { ...view, layout: { density: 'wrong' } }] }),
    );
    expect(listTableViews('alice')).toEqual([]);
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('Storage quota');
      },
    });
    expect(saveTablePreferences('alice', 'users', { views: [view] })).toBe(false);
  });

  it('applies same-page deep links, resolves today on every open, and ignores other cached tables', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: ['/system/log', '/organization/user'].map((path) => ({ path, component: {} })),
    });
    const app = createApp({});
    app.use(router);
    await router.push('/system/log?date=2026-01-01&status=fail&username=private');
    const apply = vi.fn();
    const warn = vi.fn();
    const scope = effectScope();
    const views = app.runWithContext(() =>
      scope.run(() => useTableViews('operationLogs', apply, warn)),
    );
    if (!views) throw new Error('No table views');
    try {
      expect(views.restoreRoute()).toBe(true);
      expect(apply).toHaveBeenCalledWith({ status: 'fail', date: '2026-01-01' });
      saveTablePreferences('alice', 'operationLogs', {
        views: [{ ...view, filters: { status: 'fail', date: 'today' } }],
      });
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 6, 14, 12));
      await router.push('/system/log?view=one');
      await nextTick();
      expect(apply).toHaveBeenLastCalledWith({ status: 'fail', date: '2026-07-14' }, layout);
      vi.setSystemTime(new Date(2026, 6, 15, 12));
      views.openView('one');
      expect(apply).toHaveBeenLastCalledWith({ status: 'fail', date: '2026-07-15' }, layout);
      await router.push('/organization/user?view=one');
      await nextTick();
      expect(apply).toHaveBeenCalledTimes(3);
      expect(warn).not.toHaveBeenCalled();
      await router.push('/system/log?view=missing');
      await nextTick();
      expect(warn).toHaveBeenCalledWith('tableViews.missing');
      expect(apply).toHaveBeenLastCalledWith({});
    } finally {
      scope.stop();
    }
  });
});
