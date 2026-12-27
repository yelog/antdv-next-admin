import type { BusinessMock } from '../../mock/business';
import type { Contract } from '@/views/examples/generator/contract';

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

function generatedMock(contract: Contract = sample): BusinessMock {
  const source = generateFiles(contract)['mock/modules/' + contract.slug + '.ts'];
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

  it('maps nested root pages through the generated API and both Mock adapters', async () => {
    const records = [
      {
        id: 1,
        owner: { name: 'Mina', team: { code: 'alpha' } },
        amount: null,
        status: 0,
        active: false,
      },
      { id: 2, amount: 24, active: true },
    ];
    const spec = inferContract({ content: records, totalElements: 2 }, '/orders', 'orders');
    const field = (name: string) => spec.fields.find((f) => f.name === name)!;
    field('owner_name').filter = 'customer';
    field('amount').edit = true;
    field('status').options = ['0', '1'];
    field('status').edit = true;
    field('active').edit = true;
    spec.writes = true;
    const files = generateFiles(spec);
    const api = files['src/api/orders.ts'];
    expect(api).toContain('amount: number | null');
    expect(api).toContain('status?: number');
    expect(api).toContain('owner_team_code: item.owner?.team?.code');
    expect(api).toContain('data: result.content.map(mapRow)');
    expect(api).toContain('total: result.totalElements');
    expect(api).toContain('page: (params.current ?? 1) - 1');
    expect(api).toContain('customer: params.owner_name');
    expect(files['src/views/system/orders/index.vue']).toContain("valueType: 'money'");
    expect(files['src/views/system/orders/index.vue']).toContain('"value": 0');
    expect(files['tests/unit/orders-generated.spec.ts']).toContain('await saveRow(payload, id)');
    const config = generatedMock(spec);
    const mock = createBusinessMock(config);
    expect(mock.list({ page: 1, size: 1 })).toEqual({ content: [records[1]], totalElements: 2 });
    const routes = devBusinessRoutes(config);
    expect(routes).toHaveLength(4);
    const client = create({ baseURL: '/api' });
    registerBrowserBusiness(new AxiosMockAdapter(client, { onNoMatch: 'throwException' }), config);
    const result = await client.get('/orders?customer=min');
    expect(result.data).toEqual({ content: [records[0]], totalElements: 1 });
    const updated = await client.put('/orders/1', { amount: 0, active: false });
    expect(updated.data.data).toEqual({ id: 1, owner: records[0].owner, amount: 0, active: false });
    expect(mock.save({ amount: null, status: 0, active: false }).success).toBe(true);
    expect(mock.save({ amount: 1, status: 1, active: true }).success).toBe(true);
    expect(mock.save({ amount: 1, status: 2, active: true }).success).toBe(false);
    expect(mock.save({ amount: '10', active: true }).success).toBe(false);
    expect(mock.save({ active: true }).success).toBe(false);
  });

  it('generates column renderers, select options and date controls without exposing sample rows in no-mock mode', () => {
    const spec = inferContract(
      {
        data: {
          items: [
            {
              id: 'private-value',
              day: '2026-05-11',
              status: 'active',
              photo: 'test.png',
              createdAt: '2026-05-11T12:30:01Z',
            },
          ],
          count: 1,
        },
      },
      '/assets',
      'assets',
    );
    for (const f of spec.fields) {
      if (f.name === 'status') f.dict = 'user_status';
      if (f.name !== 'id') f.filter = f.name;
    }
    const files = generateFiles(spec, { mock: false });
    expect(Object.keys(files)).toHaveLength(4);
    expect(Object.keys(files).some((name) => name.startsWith('mock/'))).toBe(false);
    expect(Object.values(files).join('')).not.toMatch(/private-value|mock\/business|mock\/modules/);
    const view = files['src/views/system/assets/index.vue'];
    for (const kind of ['date', 'dateTime', 'image', 'tag'])
      expect(view).toContain(`valueType: '${kind}'`);
    expect(view).toContain("dict.getDictOptions('user_status')");
    expect(view).toContain("type: 'datePicker'");
    expect(view).toContain('options: statusOptions.value');
    expect(files['tests/unit/assets-generated.spec.ts']).toContain(
      "toHaveBeenLastCalledWith('/assets'",
    );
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
