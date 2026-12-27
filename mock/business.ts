import type AxiosMockAdapter from 'axios-mock-adapter';
import type { MockOptions, MockRequest } from 'vite-plugin-mock-dev-server';

import { set } from 'lodash-es';

type RecordData = Record<string, string | boolean | number | null | undefined>;
export interface BusinessMock {
  endpoint: string;
  key: string;
  page: string;
  size: string;
  base: number;
  list: string;
  total: string;
  search: Record<string, string>;
  exact: string[];
  edit: string[];
  options?: Record<string, string[]>;
  rows: RecordData[];
  root?: string;
  paths?: Record<string, string>;
  counts?: string[];
  types?: Record<string, string>;
  nullable?: string[];
  optional?: string[];
}

function reply(data: unknown, code = 200) {
  return { code, success: code === 200, message: code === 200 ? 'OK' : 'Invalid request', data };
}

export function createBusinessMock(spec: BusinessMock) {
  const rows = spec.rows.map((row) => ({ ...row }));
  let nextId = 0;
  const find = (id: string) => rows.findIndex((row) => String(row[spec.key]) === id);
  // The table and filters use flat keys, but both endpoints return the original wire shape.
  function toWire(row: RecordData): Record<string, unknown> {
    const result = {};
    for (const [key, value] of Object.entries(row)) {
      if (value === undefined) continue;
      const path = spec.paths?.[key] ?? key;
      if (spec.counts?.includes(key)) {
        // Only lengths are stored. Recreate the wire array without retaining any sample items.
        if (
          typeof value === 'number' &&
          Number.isSafeInteger(value) &&
          value >= 0 &&
          value <= 10_000
        )
          set(result, path.replace(/\.length$/, ''), new Array<null>(value).fill(null));
      } else set(result, path, value);
    }
    return result;
  }
  function list(query: Record<string, unknown>) {
    const page = Number(query[spec.page] ?? spec.base);
    const size = Number(query[spec.size] ?? 10);
    const start = (page - spec.base) * size;
    if (!Number.isSafeInteger(page) || !Number.isSafeInteger(size) || start < 0 || size < 1)
      return reply(null, 400);
    const filtered = rows.filter((row) =>
      Object.entries(spec.search).every(([field, param]) => {
        const value = String(query[param] ?? '').trim();
        return (
          !value ||
          (row[field] != null &&
            (spec.exact.includes(field)
              ? String(row[field]) === value
              : String(row[field]).toLowerCase().includes(value.toLowerCase())))
        );
      }),
    );
    const result = {
      [spec.list]: filtered.slice(start, start + size).map(toWire),
      [spec.total]: filtered.length,
    };
    return spec.root === 'root' ? result : reply(result);
  }
  function save(payload: RecordData, id?: string) {
    if (!spec.edit.length || !payload) return reply(null, 400);
    for (const key of spec.edit) {
      const value = payload[key];
      if (value === null && spec.nullable?.includes(key)) continue;
      if (value === undefined && spec.optional?.includes(key)) continue;
      if (
        typeof value !== (spec.types?.[key] ?? typeof spec.rows[0][key]) ||
        !String(value).trim() ||
        (spec.options?.[key] && !spec.options[key].includes(String(value)))
      )
        return reply(null, 400);
    }
    const data = Object.fromEntries(spec.edit.map((key) => [key, payload[key]]));
    if (id !== undefined) {
      const index = find(id);
      if (index < 0) return reply(null, 404);
      return reply(toWire(Object.assign(rows[index], data)));
    }
    do {
      nextId++;
    } while (find(String(nextId)) !== -1);
    const row = {
      ...data,
      [spec.key]: typeof spec.rows[0][spec.key] === 'number' ? nextId : String(nextId),
    };
    rows.unshift(row);
    return reply(toWire(row));
  }
  function remove(id: string) {
    const index = find(id);
    if (index < 0 || !spec.edit.length) return reply(null, 404);
    rows.splice(index, 1);
    return reply(null);
  }
  return { list, save, remove };
}

export function devBusinessRoutes(spec: BusinessMock): MockOptions {
  const api = createBusinessMock(spec);
  const url = '/api' + spec.endpoint;
  const routes: MockOptions = [
    { url, method: 'GET', body: (req: MockRequest) => api.list(req.query) },
  ];
  if (spec.edit.length)
    routes.push(
      { url, method: 'POST', body: (req: MockRequest) => api.save(req.body) },
      {
        url: url + '/:id',
        method: 'PUT',
        body: (req: MockRequest) => api.save(req.body, req.params.id),
      },
      {
        url: url + '/:id',
        method: 'DELETE',
        body: (req: MockRequest) => api.remove(req.params.id),
      },
    );
  return routes;
}

export function registerBrowserBusiness(mock: AxiosMockAdapter, spec: BusinessMock): void {
  const api = createBusinessMock(spec);
  const root = new RegExp('^(?:/api)?' + spec.endpoint + '(?:[?].*)?$');
  const detail = new RegExp('^(?:/api)?' + spec.endpoint + '/[^/?#]+$');
  const id = (url = '') => decodeURIComponent(url.slice(url.lastIndexOf('/') + 1));
  mock.onGet(root).reply((config) => {
    const query = new URL(config.url ?? '', 'http://localhost').searchParams;
    return [200, api.list({ ...Object.fromEntries(query), ...config.params })];
  });
  if (spec.edit.length) {
    mock.onPost(root).reply((config) => [200, api.save(JSON.parse(config.data))]);
    mock.onPut(detail).reply((config) => [200, api.save(JSON.parse(config.data), id(config.url))]);
    mock.onDelete(detail).reply((config) => [200, api.remove(id(config.url))]);
  }
}
