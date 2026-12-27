import type { BusinessMock } from '../../mock/business';
import type { Contract } from '@/views/examples/generator/contract';

import { describe, expect, it } from 'vitest';

import sample from '@/views/examples/generator/asset-alias.json';
import {
  excludeField,
  fieldType,
  getOpenApiPaths,
  inferContract,
  isKeyCandidate,
  validateContract,
} from '@/views/examples/generator/contract';
import { generateFiles } from '@/views/examples/generator/generate';

import { createBusinessMock } from '../../mock/business';

function fromRows(rows: unknown[]): Contract {
  return inferContract({ data: { records: rows, total: rows.length } }, '/orders', 'orders');
}

function openApi(schema: unknown, example?: unknown) {
  return {
    openapi: '3.1.0',
    paths: {
      '/api/orders': {
        parameters: [{ $ref: '#/components/parameters/Page' }],
        get: {
          parameters: [
            { in: 'query', name: 'limit', schema: { type: 'integer', default: 25 } },
            { in: 'query', name: 'status', schema: { type: 'integer' } },
          ],
          responses: { '200': { $ref: '#/components/responses/Orders' } },
        },
        post: {},
      },
      '/clients': { get: {} },
      '/orders/{id}': { get: {} },
      '/api/submit': { post: {} },
      '/api/../invalid': { get: {} },
    },
    components: {
      parameters: { Page: { in: 'query', name: 'pageNo', schema: { minimum: 0 } } },
      responses: { Orders: { content: { 'application/json': { example, schema } } } },
    },
  };
}

describe('business page input contract', () => {
  it('accepts existing downloads without needing field type metadata', () => {
    validateContract(sample);
    expect(fieldType(sample, sample.fields[0])).toBe('string');
  });

  it('recognizes common response locations and page conventions', () => {
    const items = [{ id: 'a' }];
    const spring = inferContract(
      { content: items, number: 2, size: 50, totalElements: 101 },
      '/orders',
      'orders',
    );
    expect(spring).toMatchObject({
      root: 'root',
      list: 'content',
      total: 'totalElements',
      base: 0,
      page: 'page',
      size: 'size',
      pageSize: 50,
    });
    const spec = inferContract(
      { data: { rows: items, pageNum: 0, pageSize: 20, totalCount: 12 } },
      '/orders',
      'orders',
    );
    expect(spec).toMatchObject({
      root: 'data',
      list: 'rows',
      total: 'totalCount',
      base: 0,
      page: 'pageNum',
      size: 'pageSize',
      pageSize: 20,
    });
    expect(inferContract({ data: items, total: 1 }, '/orders', 'orders')).toMatchObject({
      root: 'root',
      list: 'data',
      total: 'total',
    });
    expect(() => inferContract({ code: 200, items, page: 1 }, '/orders', 'orders')).toThrow(
      'pagination',
    );
    expect(() => validateContract({ ...spring, total: 'code' })).toThrow('mapping');
  });

  it('keeps explicit nulls, omits missing leaves, and avoids collisions and unsupported values', () => {
    const spec = fromRows([
      {
        id: 1,
        buyer: { name: 'A', info: { date: '2026-02-10' }, contacts: [] },
        cost: null,
        mixed: false,
        tags: ['old'],
      },
      { id: 2, buyer: null, buyer_name: 'B', cost: 10, mixed: 3, photoUrl: '/photo.png' },
      { id: 3, createdAt: '2026-02-12 09:15:00' },
    ]);
    validateContract(spec);
    expect(spec.skipped).toEqual(['buyer.contacts', 'mixed', 'tags']);
    expect(spec.rows[0]).toEqual({
      id: 1,
      buyer_name_2: 'A',
      buyer_info_date: '2026-02-10',
      cost: null,
    });
    expect(spec.rows[1]).toEqual({ id: 2, buyer_name: 'B', cost: 10, photoUrl: '/photo.png' });
    expect(spec.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'cost',
          type: 'number',
          nullable: true,
          optional: true,
          kind: 'money',
        }),
        expect.objectContaining({ path: 'buyer.info.date', optional: true, kind: 'date' }),
        expect.objectContaining({ name: 'photoUrl', kind: 'image' }),
        expect.objectContaining({ name: 'createdAt', kind: 'dateTime' }),
      ]),
    );
    const buyer = spec.fields.find((f) => f.path === 'buyer.name')!;
    const reduced = excludeField(spec, buyer);
    expect(reduced.rows[0]).not.toHaveProperty('buyer_name_2');
    expect(reduced.fields).not.toContain(buyer);
    expect(spec.rows[0]).toHaveProperty('buyer_name_2');
    validateContract(reduced);
    expect(() => excludeField(spec, spec.fields[0])).toThrow('key');
    spec.writes = true;
    buyer.edit = true;
    expect(() => validateContract(spec)).toThrow('fields');
  });

  it('suggests query and display metadata from local OpenAPI schemas even with an explicit example', () => {
    const schema = {
      properties: {
        count: { type: 'number' },
        items: {
          type: 'array',
          items: {
            required: ['id', 'status'],
            properties: {
              id: { type: 'integer' },
              status: { type: 'integer', enum: [0, 1], description: '订单状态' },
              signed: { type: ['string', 'null'], format: 'date-time' },
              comment: { type: 'string', nullable: true },
            },
          },
        },
      },
    };
    const doc = openApi(schema, {
      count: 1,
      items: [{ id: 1, status: 0, signed: null, comment: 'ok' }],
    });
    expect(getOpenApiPaths(doc)).toEqual(['/orders', '/clients']);
    expect(getOpenApiPaths({ data: {} })).toEqual([]);
    const spec = inferContract(doc, '/orders', 'orders');
    validateContract(spec);
    expect(spec).toMatchObject({
      page: 'pageNo',
      base: 0,
      size: 'limit',
      pageSize: 25,
      writes: false,
    });
    expect(spec.fields[1]).toMatchObject({
      type: 'number',
      filter: 'status',
      options: ['0', '1'],
      description: '订单状态',
      label: { 'zh-CN': '订单状态' },
    });
    expect(spec.fields[2]).toMatchObject({
      type: 'string',
      kind: 'dateTime',
      nullable: true,
      optional: true,
    });
    expect(spec.fields[3]).toMatchObject({ nullable: true });
    const generated = inferContract(openApi(schema), '/orders', 'orders');
    validateContract(generated);
    expect(generated.rows[0]).toMatchObject({ id: 1, status: 0 });
  });

  it('retains omitted schema fields without inventing sample values or expanding child arrays', () => {
    const ref = { $ref: '#/components/schemas/Node' };
    const doc = openApi(
      { properties: { total: { type: 'integer' }, rows: { type: 'array', items: ref } } },
      { total: 1, rows: [{ id: 'a' }] },
    );
    const node = {
      required: ['id'],
      properties: {
        id: { type: 'string' },
        customer: { properties: { name: { type: 'string' } } },
        children: { type: 'array', items: ref },
      },
    };
    const spec = inferContract(
      { ...doc, components: { ...doc.components, schemas: { Node: node } } },
      '/orders',
      'orders',
    );
    validateContract(spec);
    expect(spec.rows).toEqual([{ id: 'a' }]);
    expect(spec.fields[1]).toMatchObject({ path: 'customer.name', optional: true });
    expect(spec.skipped).toEqual(['children']);
  });

  it('requires an explicit stable key when the sample cannot provide one', () => {
    for (const rows of [
      [{ id: 1 }, { id: 1 }],
      [{ id: null }],
      [{ id: '' }],
      [{ id: 'x' }, {}],
      [{ id: true }],
      [{ id: Number.MAX_SAFE_INTEGER + 1 }],
      [{ buyer: { id: 1 } }],
    ]) {
      const spec = fromRows(rows);
      expect(spec.key).toBe('');
      expect(isKeyCandidate(spec, spec.fields[0])).toBe(false);
      expect(() => validateContract(spec)).toThrow('key');
    }
    const spec = fromRows([{ code: 'foo' }, { code: 'bar' }]);
    expect(spec.key).toBe('');
    spec.key = 'code';
    validateContract(spec);
  });

  it('keeps arrays out of samples and offers only bounded, read-only counts on request', () => {
    const input = {
      total: 3,
      rows: [
        {
          id: 1,
          lines: [{ private: 'ignored' }],
          lines_count: 99,
          buyer: { tags: ['A', 'B'] },
          large: Array(10001),
        },
        { id: 2, lines: [], buyer: { tags: [] } },
        { id: 3, lines: null },
      ],
    };
    const defaultSpec = inferContract(input, '/orders', 'orders');
    expect(defaultSpec.fields.some((f) => f.count)).toBe(false);
    const spec = inferContract(input, '/orders', 'orders', true);
    validateContract(spec);
    expect(spec.skipped).toEqual(['lines', 'buyer.tags', 'large']);
    expect(spec.fields.filter((f) => f.count).map((f) => f.path)).toEqual([
      'lines.length',
      'buyer.tags.length',
    ]);
    expect(spec.rows).toEqual([
      { id: 1, lines_count: 99, lines_count_2: 1, buyer_tags_count: 2 },
      { id: 2, lines_count_2: 0, buyer_tags_count: 0 },
      { id: 3 },
    ]);
    expect(JSON.stringify(spec)).not.toContain('ignored');
    const count = spec.fields.find((f) => f.count)!;
    const replace = (patch: Partial<typeof count>) =>
      validateContract({
        ...spec,
        fields: spec.fields.map((f) => (f === count ? { ...f, ...patch } : f)),
      });
    for (const invalid of [
      { filter: 'size' },
      { edit: true },
      { path: 'lines.total' },
      { path: 'buyer.tags.other.length' },
      { options: ['1'] },
      { kind: 'money' as const },
    ])
      expect(() => replace(invalid)).toThrow();
    for (const size of [-1, 0.5, 10001]) {
      spec.rows[0][count.name] = size;
      expect(() => validateContract(spec)).toThrow('row');
    }
  });

  it('round-trips only array lengths through generated mocks and the API adapter', () => {
    const rows = [
      { id: 1, lines: ['private-value'], buyer: { tags: [1, 2] } },
      { id: 2, lines: [], buyer: { tags: [] } },
    ];
    const spec = inferContract({ rows, total: 2 }, '/orders', 'orders', true);
    const files = generateFiles(spec);
    const api = files['src/api/orders.ts'];
    expect(api).toContain('lines_count: item.lines?.length');
    expect(api).toContain('buyer_tags_count: item.buyer?.tags?.length');
    const source = files['mock/modules/orders.ts'];
    expect(source).not.toContain('private-value');
    const mock: BusinessMock = JSON.parse(
      source.slice('export default '.length, source.lastIndexOf(';')),
    );
    expect(createBusinessMock(mock).list({})).toEqual({
      total: 2,
      rows: [
        { id: 1, lines: [null], buyer: { tags: [null, null] } },
        { id: 2, lines: [], buyer: { tags: [] } },
      ],
    });
  });

  it('checks nested paths, dictionary and enum types, and rejects conflicting wire shapes', () => {
    const spec = fromRows([{ id: 1, customer: { name: 'A', status: 1 }, valid: true }]);
    const status = spec.fields[2];
    status.dict = 'order_status';
    validateContract(spec);
    status.options = ['1'];
    expect(() => validateContract(spec)).toThrow('fields');
    delete status.dict;
    validateContract(spec);
    status.options = ['1', 'abc'];
    expect(() => validateContract(spec)).toThrow('fields');
    status.options = [];
    for (const path of [
      'id.name',
      'customer.name',
      'customer.name.status',
      'customer..status',
      'customer.__proto__',
      'prototype.test',
      'constructor.name',
      'foo[0].status',
      'foo/status',
    ]) {
      status.path = path;
      expect(() => validateContract(spec)).toThrow();
    }
  });

  it('rejects unsafe property segments and nonlocal references before generation', () => {
    expect(() =>
      fromRows([JSON.parse('{"id":1,"owner":{"__proto__":{"polluted":true}}}')]),
    ).toThrow('path');
    for (const ref of [
      'https://example.invalid/schema',
      '#/components/schemas/__proto__',
      'file:///schema',
    ]) {
      const doc = openApi({ $ref: ref });
      expect(() => inferContract(doc, '/orders', 'orders')).toThrow('ref');
    }
  });
});
