import type AxiosMockAdapter from 'axios-mock-adapter';
import type { MockOptions, MockRequest } from 'vite-plugin-mock-dev-server';

type RecordData = Record<string, string | boolean | number>;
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
}

function reply(data: unknown, code = 200) {
  return { code, success: code === 200, message: code === 200 ? 'OK' : 'Invalid request', data };
}

export function createBusinessMock(spec: BusinessMock) {
  const rows = spec.rows.map((row) => ({ ...row }));
  let nextId = 0;
  const find = (id: string) => rows.findIndex((row) => String(row[spec.key]) === id);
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
          (spec.exact.includes(field)
            ? String(row[field]) === value
            : String(row[field]).toLowerCase().includes(value.toLowerCase()))
        );
      }),
    );
    return reply({
      [spec.list]: filtered.slice(start, start + size),
      [spec.total]: filtered.length,
    });
  }
  function save(payload: RecordData, id?: string) {
    if (
      !spec.edit.length ||
      !payload ||
      spec.edit.some(
        (k) =>
          typeof payload[k] !== typeof spec.rows[0][k] ||
          String(payload[k]).trim() === '' ||
          (spec.options?.[k] && !spec.options[k].includes(String(payload[k]))),
      )
    )
      return reply(null, 400);
    const data = Object.fromEntries(spec.edit.map((key) => [key, payload[key]]));
    if (id !== undefined) {
      const index = find(id);
      if (index < 0) return reply(null, 404);
      return reply(Object.assign(rows[index], data));
    }
    do {
      nextId++;
    } while (find(String(nextId)) !== -1);
    const row = {
      ...data,
      [spec.key]: typeof spec.rows[0][spec.key] === 'number' ? nextId : String(nextId),
    };
    rows.unshift(row);
    return reply(row);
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
