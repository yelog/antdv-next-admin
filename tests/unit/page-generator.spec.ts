import type { BusinessMock } from '../../mock/business';

import { create } from 'axios';
import AxiosMockAdapter from 'axios-mock-adapter';
import { describe, expect, it } from 'vitest';

import sample from '@/views/examples/generator/asset-alias.json';
import { inferContract, validateContract } from '@/views/examples/generator/contract';
import { generateFiles } from '@/views/examples/generator/generate';

import {
  createBusinessMock,
  devBusinessRoutes,
  registerBrowserBusiness,
} from '../../mock/business';

function generatedMock(): BusinessMock {
  const source = generateFiles(sample)['mock/modules/asset-alias.ts'];
  return JSON.parse(source.slice('export default '.length, source.lastIndexOf(';')));
}

describe('reviewable business page generator', () => {
  it('uses a single module to register a lazy view, the read permission and four locales', () => {
    const files = generateFiles(sample);
    expect(Object.keys(files)).toHaveLength(6);
    const meta = files['src/views/system/asset-alias/module.ts'];
    for (const label of Object.values(sample.title)) expect(meta).toContain(label);
    expect(meta).toContain('system.assetAlias.view');
    expect(meta).toContain("import('./index.vue')");
    const view = files['src/views/system/asset-alias/index.vue'];
    for (const action of ['create', 'edit', 'delete'])
      expect(view).toContain('system.assetAlias.' + action);
    expect(view).toContain("$t('common.save')");
    expect(view).toContain('pageSize: 2');
    expect(files['src/api/asset-alias.ts']).toContain('q: params.name');
    expect(files['src/api/asset-alias.ts']).toContain('total: result.data.count');
  });

  it('infers only a read-only module from a GET response even if a POST path exists', () => {
    const response = { data: { records: [{ uuid: 'x', valid: true }], rowsTotal: 2 } };
    const spec = inferContract(
      {
        openapi: '3.0.3',
        paths: {
          '/api/checks': {
            get: {
              responses: { '200': { content: { 'application/json': { example: response } } } },
            },
            post: {},
          },
        },
      },
      '/checks',
      'checks',
    );
    expect(spec).toMatchObject({ list: 'records', total: 'rowsTotal', key: 'uuid', writes: false });
    const files = generateFiles(spec);
    expect(files['src/api/checks.ts']).not.toMatch(/request\.(post|put|delete)/);
    expect(files['src/views/system/checks/index.vue']).not.toContain('ProFormModal');
    expect(files['src/views/system/checks/index.vue']).toContain(':search="false"');
  });

  it('reads simple local schemas without dereferencing remote URLs', () => {
    const items = { $ref: '#/components/schemas/Item' };
    const schema = {
      properties: {
        data: { properties: { total: { type: 'integer' }, list: { type: 'array', items } } },
      },
    };
    const document = {
      openapi: '3.1.0',
      components: {
        schemas: {
          Item: { properties: { id: { type: 'number' }, state: { enum: ['active', 'inactive'] } } },
        },
      },
      paths: {
        '/widgets': {
          get: { responses: { '200': { content: { 'application/json': { schema } } } } },
        },
      },
    };
    const read = () => inferContract(document, '/widgets', 'widgets');
    expect(read().rows).toEqual([{ id: 1, state: 'active' }]);
    items.$ref = 'https://example.invalid/schema';
    expect(read).toThrow('ref');
  });

  it('rejects unsafe paths, ambiguous parameters, missing translations and inconsistent rows', () => {
    for (const change of [
      { slug: '../escape' },
      { slug: 'user' },
      { endpoint: '/api/users' },
      { endpoint: '/users' },
      { permission: "system.users')" },
      { page: 'limit' },
      { pageSize: 0 },
      { key: 'absent' },
      { title: { ...sample.title, 'ko-KR': '' } },
      { rows: [sample.rows[0], sample.rows[0]] },
      { rows: [{ ...sample.rows[0], state: 'unknown' }] },
    ])
      expect(() => validateContract({ ...sample, ...change })).toThrow();
    const spec = structuredClone(sample);
    spec.fields[1].filter = 'page';
    expect(() => generateFiles(spec)).toThrow('fields');
    spec.fields[1].filter = 'q';
    spec.fields[1].name = "a' + name";
    expect(() => generateFiles(spec)).toThrow('fields');
  });

  it('filters before pagination, enforces the enum and keeps independent instances', () => {
    const spec = generatedMock();
    const api = createBusinessMock(spec);
    expect(api.list({ page: 2, limit: 2, state: 'active' }).data).toEqual({
      items: [sample.rows[2]],
      count: 3,
    });
    expect(api.list({ q: 'zero-match' }).data).toEqual({ items: [], count: 0 });
    expect(api.list({ page: 0 }).success).toBe(false);
    expect(api.save({ name: 'bad', state: 'other' }).success).toBe(false);
    expect(api.save({ name: 'epsilon', state: 'active', id: 'a02' }).data).toEqual({
      id: '1',
      name: 'epsilon',
      state: 'active',
    });
    expect(api.save({ name: 'epsilon', state: 'inactive' }, '1').success).toBe(true);
    expect(api.list({ q: 'EPS', state: 'inactive' }).data).toMatchObject({ count: 1 });
    expect(createBusinessMock(spec).list({ q: 'EPS' }).data).toMatchObject({ count: 0 });
    expect(api.remove('1').success).toBe(true);
    expect(api.list({ q: 'EPS' }).data).toMatchObject({ count: 0 });
    expect(devBusinessRoutes(spec)).toHaveLength(4);
    const readOnly = { ...spec, edit: [] };
    expect(devBusinessRoutes(readOnly)).toHaveLength(1);
    expect(createBusinessMock(readOnly).remove('a01').success).toBe(false);
  });

  it('uses the reviewed mapping for both query strings and Axios params in the static Demo', async () => {
    const client = create({ baseURL: '/api' });
    const mock = new AxiosMockAdapter(client, { onNoMatch: 'throwException' });
    registerBrowserBusiness(mock, generatedMock());
    const page = await client.get('/asset-aliases?page=2&limit=2&state=active');
    expect(page.data.data).toEqual({ items: [sample.rows[2]], count: 3 });
    const result = await client.post('/asset-aliases', { name: 'epsilon', state: 'active' });
    const url = '/asset-aliases/' + result.data.data.id;
    const update = await client.put(url, { name: 'epsilon', state: 'inactive' });
    expect(update.data.data.state).toBe('inactive');
    expect((await client.get('/asset-aliases', { params: { q: 'eps' } })).data.data.count).toBe(1);
    await client.delete(url);
    expect((await client.get('/asset-aliases', { params: { q: 'eps' } })).data.data.count).toBe(0);
  });
});
