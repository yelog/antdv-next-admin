import type { TableLayout, TableViewKey } from '@/utils/tableViews';

import dayjs from 'dayjs';
import { watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { $t } from '@/locales';
import { useAuthStore } from '@/stores/auth';
import {
  loadTablePreferences,
  saveTablePreferences,
  shareableFilters,
  TABLE_VIEW_PATHS,
} from '@/utils/tableViews';

interface TableViewController {
  userId: string;
  preferences: () => ReturnType<typeof loadTablePreferences>;
  rememberLayout: (layout?: TableLayout) => void;
  restoreRoute: () => boolean;
  openView: (id: string) => void;
  clearRoute: () => void;
}

export function useTableViews(
  key: TableViewKey,
  apply: (filters: Record<string, string>, layout?: TableLayout) => void,
  warn: (message: string) => void,
): TableViewController {
  const route = useRoute();
  const router = useRouter();
  const userId = useAuthStore().user?.id ?? '';
  const path = TABLE_VIEW_PATHS[key];
  let linked = false;

  function preferences() {
    return loadTablePreferences(userId, key);
  }

  function rememberLayout(layout?: TableLayout): void {
    if (!saveTablePreferences(userId, key, { layout })) warn($t('tableViews.storageError'));
  }

  function restoreRoute(): boolean {
    if (route.path !== path) return false;
    const { view } = route.query;
    if (view) {
      linked = true;
      const saved = preferences().views.find((item) => item.id === view);
      if (saved) {
        const filters = { ...saved.filters };
        if (filters.date === 'today') filters.date = dayjs().format('YYYY-MM-DD');
        rememberLayout(saved.layout);
        apply(filters, saved.layout);
      } else {
        warn($t('tableViews.missing'));
        apply({});
      }
      return true;
    }
    const filters = shareableFilters(key, route.query);
    if (!Object.keys(filters).length) return false;
    linked = true;
    apply(filters);
    return true;
  }

  function openView(id: string): void {
    if (route.query.view === id) {
      restoreRoute();
      return;
    }
    void router.push({ path, query: { view: id } });
  }

  function clearRoute(): void {
    if (route.path !== path) return;
    linked = false;
    const query = { ...route.query };
    const fields = ['view', ...Object.keys(shareableFilters(key, query))];
    if (!fields.some((field) => field in query)) return;
    fields.forEach((field) => delete query[field]);
    void router.replace({ path, query, hash: route.hash });
  }

  // A cached table must not read another page's query or lose its in-memory search on tab switch.
  watch(
    () => route.fullPath,
    (_next, previous) => {
      if (route.path !== path || restoreRoute()) return;
      if (linked && previous.startsWith(path + '?')) {
        linked = false;
        apply({});
      }
    },
  );
  return { userId, preferences, rememberLayout, restoreRoute, openView, clearRoute };
}
