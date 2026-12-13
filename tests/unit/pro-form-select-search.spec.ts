import { describe, expect, it, vi } from 'vitest';

import {
  createRemoteOptionsController,
  getSelectBindings,
  localFilterOption,
  localFilterTreeNode,
  toTreeSelectData,
} from '@/components/Pro/ProForm/selectSearch';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

describe('ProForm select search helpers', () => {
  it('keeps Select search options and moves legacy filters under showSearch', () => {
    const filterOption = vi.fn();
    const item = {
      name: 'role',
      label: 'Role',
      type: 'select' as const,
      props: { filterOption, showSearch: { searchIcon: 'icon' }, mode: 'multiple' },
    };
    expect(getSelectBindings(item)).toEqual({
      mode: 'multiple',
      showSearch: { filterOption, searchIcon: 'icon' },
    });
    expect(getSelectBindings({ ...item, props: {}, searchable: false })).toEqual({
      showSearch: false,
    });
  });

  it('uses remote results without filtering twice and preserves nested search listeners', () => {
    const onSearch = vi.fn();
    const load = vi.fn();
    const bindings = getSelectBindings(
      {
        name: 'department',
        label: 'Department',
        type: 'treeSelect',
        props: { showSearch: { onSearch, filterTreeNode: true } },
      },
      load,
    );
    const search = bindings.showSearch as {
      onSearch: (value: string) => void;
      filterTreeNode: boolean;
    };
    expect(search.filterTreeNode).toBe(false);
    search.onSearch('Design');
    expect(load).toHaveBeenCalledExactlyOnceWith('Design');
    expect(onSearch).toHaveBeenCalledExactlyOnceWith('Design');
  });

  it('filters select options by label or value', () => {
    expect(localFilterOption('adm', { label: 'Admin', value: '1' })).toBe(true);
    expect(localFilterOption('1', { label: 'Admin', value: '1' })).toBe(true);
    expect(localFilterOption('guest', { label: 'Admin', value: '1' })).toBe(false);
  });

  it('filters tree nodes by label, title, or value', () => {
    expect(localFilterTreeNode('研发', { title: '研发部', value: 'rd' })).toBe(true);
    expect(localFilterTreeNode('rd', { title: '研发部', value: 'rd' })).toBe(true);
    expect(localFilterTreeNode('sales', { title: '研发部', value: 'rd' })).toBe(false);
  });

  it('maps ProForm option labels to TreeSelect node titles recursively', () => {
    expect(
      toTreeSelectData([
        {
          label: 'Product & Technology',
          value: 'product-tech',
          children: [{ label: 'Platform Engineering', value: 'platform-engineering' }],
        },
      ]),
    ).toEqual([
      {
        title: 'Product & Technology',
        value: 'product-tech',
        children: [{ title: 'Platform Engineering', value: 'platform-engineering' }],
      },
    ]);
  });

  it('marks stale remote search results so older requests cannot overwrite newer options', async () => {
    const controller = createRemoteOptionsController();
    const slow = deferred<Array<{ label: string; value: string }>>();
    const fast = deferred<Array<{ label: string; value: string }>>();

    const slowResult = controller.search('a', () => slow.promise);
    const fastResult = controller.search('ad', () => fast.promise);

    fast.resolve([{ label: 'Admin', value: 'admin' }]);
    slow.resolve([{ label: 'Auditor', value: 'auditor' }]);

    await expect(fastResult).resolves.toEqual({
      status: 'success',
      options: [{ label: 'Admin', value: 'admin' }],
    });
    await expect(slowResult).resolves.toEqual({
      status: 'stale',
      options: null,
    });
  });

  it('clears remote options when keyword becomes empty', async () => {
    const controller = createRemoteOptionsController();

    await expect(controller.search('  ', async () => [])).resolves.toEqual({
      status: 'cleared',
      options: null,
    });
  });
});
