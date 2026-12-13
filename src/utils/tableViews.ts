import dayjs from 'dayjs';

import { LOG_FILTER_VALUES } from '@/utils/logFilterIntent';

export const TABLE_VIEW_PATHS = {
  users: '/organization/user',
  operationLogs: '/system/log',
} as const;

export type TableViewKey = keyof typeof TABLE_VIEW_PATHS;

interface ColumnPreference {
  key: string;
  checked: boolean;
  fixed?: 'left' | 'right';
  width?: number;
}

export interface TableLayout {
  columns: ColumnPreference[];
  density: 'small' | 'medium' | 'large';
  showIndexColumn: boolean;
}

export interface TableView {
  id: string;
  name: string;
  filters: Record<string, string>;
  layout: TableLayout;
}

interface Preferences {
  layout?: TableLayout;
  views: TableView[];
}

interface TableViewDestination {
  id: string;
  name: string;
  path: string;
  query: { view: string };
}

const PREFIX = 'pro-table:v1:';

function storageKey(userId: string, key: TableViewKey): string {
  return `${PREFIX}${encodeURIComponent(userId)}:${key}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

// Only these fields can leave the current page. Never copy raw request or route parameters.
export function shareableFilters(
  key: TableViewKey,
  params: Record<string, unknown>,
): Record<string, string> {
  const result: Record<string, string> = {};
  const allowed: Record<string, readonly string[]> =
    key === 'users' ? { status: ['active', 'inactive'] } : LOG_FILTER_VALUES;
  for (const [field, values] of Object.entries(allowed)) {
    const value = params[field];
    if (typeof value === 'string' && values.includes(value)) result[field] = value;
  }
  const date = params.date;
  if (
    key === 'operationLogs' &&
    typeof date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    dayjs(date).format('YYYY-MM-DD') === date
  ) {
    result.date = date;
  }
  return result;
}

function readLayout(input: unknown): TableLayout | undefined {
  if (!isRecord(input) || !Array.isArray(input.columns)) return;
  const { density, showIndexColumn } = input;
  if (density !== 'small' && density !== 'medium' && density !== 'large') return;
  if (typeof showIndexColumn !== 'boolean') return;
  const columns: ColumnPreference[] = [];
  for (const item of input.columns) {
    if (!isRecord(item) || typeof item.key !== 'string' || typeof item.checked !== 'boolean')
      continue;
    const column: ColumnPreference = { key: item.key, checked: item.checked };
    if (item.fixed === 'left' || item.fixed === 'right') column.fixed = item.fixed;
    if (typeof item.width === 'number' && Number.isFinite(item.width) && item.width >= 40) {
      column.width = item.width;
    }
    columns.push(column);
  }
  return { columns, density, showIndexColumn };
}

// Rebuild from the live column definitions, including any new columns and current permissions.
export function restoreViewColumns<
  T extends {
    key: string;
    checked: boolean;
    fixed?: 'left' | 'right';
    column: { width?: number | string };
  },
>(defaults: T[], layout: TableLayout): T[] {
  const remaining = new Map(defaults.map((state) => [state.key, state]));
  const columns: T[] = [];
  for (const { key, checked, fixed, width } of layout.columns) {
    const state = remaining.get(key);
    if (!state) continue;
    remaining.delete(key);
    columns.push({
      ...state,
      checked,
      fixed,
      column: { ...state.column, width: width ?? state.column.width },
    });
  }
  columns.push(...remaining.values());
  return columns.some((item) => item.checked) ? columns : defaults;
}

function readPreferences(input: unknown, key: TableViewKey): Preferences {
  const views: TableView[] = [];
  if (!isRecord(input)) return { views };
  if (Array.isArray(input.views)) {
    for (const item of input.views) {
      if (
        !isRecord(item) ||
        typeof item.id !== 'string' ||
        !item.id ||
        typeof item.name !== 'string' ||
        !item.name.trim() ||
        !isRecord(item.filters)
      )
        continue;
      const layout = readLayout(item.layout);
      if (!layout) continue;
      const filters = shareableFilters(key, item.filters);
      if (key === 'operationLogs' && item.filters.date === 'today') filters.date = 'today';
      views.push({ id: item.id, name: item.name.trim(), filters, layout });
    }
  }
  return { layout: readLayout(input.layout), views };
}

export function loadTablePreferences(userId: string, key: TableViewKey): Preferences {
  if (!userId) return { views: [] };
  try {
    return readPreferences(
      JSON.parse(localStorage.getItem(storageKey(userId, key)) ?? 'null'),
      key,
    );
  } catch {
    return { views: [] };
  }
}

export function saveTablePreferences(
  userId: string,
  key: TableViewKey,
  changes: Partial<Preferences>,
): boolean {
  if (!userId) return false;
  try {
    const next = readPreferences({ ...loadTablePreferences(userId, key), ...changes }, key);
    localStorage.setItem(storageKey(userId, key), JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function listTableViews(userId: string): TableViewDestination[] {
  return (Object.keys(TABLE_VIEW_PATHS) as TableViewKey[]).flatMap((key) =>
    loadTablePreferences(userId, key).views.map(({ id, name }) => ({
      id,
      name,
      path: TABLE_VIEW_PATHS[key],
      query: { view: id },
    })),
  );
}
