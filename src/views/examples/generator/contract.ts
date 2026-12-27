import type { ApiExample } from './openapi.ts';

import { isObject, readOpenApi, validEndpoint, validKey } from './openapi.ts';

export { getOpenApiPaths } from './openapi.ts';

export type Cell = string | number | boolean | null;
export type DataRow = Record<string, Cell>;
export type Labels = Record<'zh-CN' | 'en-US' | 'ja-JP' | 'ko-KR', string>;
export type FieldType = 'string' | 'number' | 'boolean';
export type FieldKind = 'text' | 'date' | 'dateTime' | 'money' | 'image';
export interface Field {
  name: string;
  label: Labels;
  column: boolean;
  filter: string;
  edit: boolean;
  options: string[];
  path?: string;
  count?: true;
  type?: FieldType;
  nullable?: boolean;
  optional?: boolean;
  kind?: FieldKind;
  dict?: string;
  description?: string;
  format?: string;
}
export interface Contract {
  slug: string;
  endpoint: string;
  title: Labels;
  permission: string;
  key: string;
  page: string;
  size: string;
  pageSize: number;
  base: number;
  list: string;
  total: string;
  rows: DataRow[];
  fields: Field[];
  writes: boolean;
  root?: 'data' | 'root';
  skipped?: string[];
}

export const locales: (keyof Labels)[] = ['zh-CN', 'en-US', 'ja-JP', 'ko-KR'];

function labels(value: string): Labels {
  return { 'zh-CN': value, 'en-US': value, 'ja-JP': value, 'ko-KR': value };
}

function isScalar(value: unknown): value is NonNullable<Cell> {
  return (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function scalarType(value: unknown): FieldType {
  if (typeof value === 'number') return 'number';
  return typeof value === 'boolean' ? 'boolean' : 'string';
}

// Contracts downloaded before field metadata was added still derive types from their samples.
export function fieldType(spec: Contract, field: Field): FieldType {
  return field.type ?? scalarType(spec.rows.find((row) => row[field.name] != null)?.[field.name]);
}

export function isKeyCandidate(spec: Contract, field: Field): boolean {
  if ((field.path && field.path !== field.name) || field.nullable || field.optional) return false;
  const type = fieldType(spec, field);
  if (type === 'boolean' || !spec.rows.length) return false;
  const ids = new Set<string>();
  for (const row of spec.rows) {
    const id = row[field.name];
    if (!isScalar(id) || typeof id !== type || !String(id).trim() || ids.has(String(id)))
      return false;
    if (typeof id === 'number' && !Number.isSafeInteger(id)) return false;
    ids.add(String(id));
  }
  return true;
}

export function excludeField(spec: Contract, field: Field): Contract {
  if (spec.key === field.name) throw new Error('key');
  return {
    ...spec,
    fields: spec.fields.filter((current) => current.name !== field.name),
    rows: spec.rows.map((row) => {
      const copy = { ...row };
      delete copy[field.name];
      return copy;
    }),
  };
}

const pageKeys = [
  'current',
  'page',
  'pageNum',
  'pageNo',
  'pageNumber',
  'pageIndex',
  'page_num',
  'page_no',
];
const sizeKeys = ['pageSize', 'size', 'limit', 'perPage', 'page_size', 'per_page'];
const listKeys = ['list', 'items', 'records', 'rows', 'content', 'results', 'data'];
const MAX_ARRAY_COUNT = 10_000;
const totalKeys = [
  'total',
  'totalCount',
  'totalElements',
  'count',
  'rowsTotal',
  'totalRows',
  'recordsTotal',
  'total_count',
  'total_elements',
];

function pagination({ response, query }: ApiExample) {
  for (const root of ['data', 'root'] as const) {
    const data = root === 'data' ? response.data : response;
    if (!isObject(data)) continue;
    const keys = Object.keys(data).filter(validKey);
    const list = [...listKeys, ...keys].find((key) => Array.isArray(data[key]));
    const total = [
      ...totalKeys,
      ...keys.filter((key) => /total|count/i.test(key) && !/page/i.test(key)),
    ].find((key) => Number.isSafeInteger(data[key]) && Number(data[key]) >= 0);
    if (!list || !total) continue;
    const records = data[list];
    if (!Array.isArray(records) || !records.length || !records.every(isObject))
      throw new Error('row');
    const findPage = (names: string[]) =>
      names.find((key) => query.has(key)) ?? names.find((key) => typeof data[key] === 'number');
    const spring = list === 'content' && total === 'totalElements';
    const page = findPage(pageKeys) ?? (spring ? 'page' : 'current');
    const size = findPage(sizeKeys) ?? (spring ? 'size' : 'pageSize');
    const current = query.get(page);
    const perPage = query.get(size);
    const first =
      current?.minimum ?? current?.default ?? (spring ? 0 : (current?.example ?? data[page] ?? 1));
    const limit = perPage?.default ?? perPage?.example ?? data[size];
    const pageSize =
      typeof limit === 'number' && Number.isSafeInteger(limit) && limit >= 1 && limit <= 1000
        ? limit
        : 10;
    return { root, list, total, records, page, size, base: first === 0 ? 0 : 1, pageSize };
  }
  throw new Error('pagination');
}

function displayKind(name: string, type: FieldType, value: unknown, format?: string): FieldKind {
  if (type === 'number' && /(amount|price|cost|fee|balance|money|salary|revenue)$/i.test(name))
    return 'money';
  if (type !== 'string') return 'text';
  const text = typeof value === 'string' ? value : '';
  if (format === 'date' || /^\d{4}-\d\d-\d\d$/.test(text)) return 'date';
  if (format === 'date-time' || /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(text)) return 'dateTime';
  if (
    /(avatar|image|photo|picture|thumbnail|logo|cover|icon)(_?url)?$/i.test(name) ||
    /\.(png|jpe?g|gif|webp|avif)(\?|#|$)/i.test(text)
  )
    return 'image';
  return 'text';
}

export function inferContract(
  input: unknown,
  endpoint: string,
  slug: string,
  includeCounts = false,
): Contract {
  if (!isObject(input)) throw new Error('pagination');
  const source: ApiExample = input.openapi
    ? readOpenApi(input, endpoint)
    : { response: input, hints: new Map(), query: new Map() };
  const { records, ...paging } = pagination(source);
  const fields: Field[] = [];
  const skipped: string[] = [];
  const rows: DataRow[] = records.map(() => ({}));
  const listPath = (paging.root === 'data' ? 'data.' : '') + paging.list;
  const names = new Set([
    ...records.flatMap((row) => Object.keys(row)),
    ...(source.hints.get(listPath)?.fields ?? []),
  ]);

  // Preserve missing keys separately from explicit nulls. A missing parent omits all its children.
  function visit(
    objects: (Record<string, unknown> | undefined)[],
    parent = '',
    declared: string[] = [],
  ): void {
    const keys = parent
      ? new Set([...objects.flatMap((row) => (row ? Object.keys(row) : [])), ...declared])
      : [...names];
    for (const key of keys) {
      if (!validKey(key)) throw new Error('path');
      const path = parent + key;
      const hint = source.hints.get(listPath + '.' + path);
      const values = objects.map((row) => row?.[key]);
      const present = values.filter((value) => value != null);
      if (
        present.every(isObject) &&
        path.split('.').length < 6 &&
        (hint?.fields?.length || present.some((value) => Object.keys(value).length))
      ) {
        visit(
          values.map((value) => (isObject(value) ? value : undefined)),
          path + '.',
          hint?.fields,
        );
        continue;
      }
      const count = present.length > 0 && present.every(Array.isArray);
      if (count) {
        skipped.push(path);
        if (
          !includeCounts ||
          path.split('.').length >= 6 ||
          present.some((value) => value.length > MAX_ARRAY_COUNT)
        )
          continue;
      }
      const first = present[0] ?? hint?.choices?.find(isScalar);
      const type =
        count || hint?.type === 'number' || hint?.type === 'integer'
          ? 'number'
          : hint?.type === 'boolean'
            ? 'boolean'
            : hint?.type === 'string'
              ? 'string'
              : scalarType(first);
      if (
        (!count && present.some((value) => !isScalar(value) || typeof value !== type)) ||
        (!present.length && (hint?.type === 'object' || hint?.type === 'array'))
      ) {
        skipped.push(path);
        continue;
      }
      const stem = path.replaceAll('.', '_') + (count ? '_count' : '');
      let name = stem;
      if (parent || count) {
        let suffix = 2;
        while (names.has(name)) name = stem + '_' + suffix++;
        names.add(name);
      }
      if (count) {
        fields.push({
          name,
          path: path + '.length',
          count: true,
          type: 'number',
          kind: 'text',
          label: {
            'zh-CN': path + ' 数量',
            'en-US': path + ' count',
            'ja-JP': path + ' 件数',
            'ko-KR': path + ' 개수',
          },
          column: true,
          edit: false,
          filter: '',
          options: [],
          ...((hint?.nullable || hint?.optional || values.length !== present.length) && {
            optional: true,
          }),
        });
        values.forEach((value, index) => {
          if (Array.isArray(value)) rows[index][name] = value.length;
        });
        continue;
      }
      const filter =
        !parent &&
        source.query.has(key) &&
        ![paging.page, paging.size, 'current', 'pageSize', 'sorter', 'filters'].includes(key)
          ? key
          : '';
      const choices = hint?.choices ?? source.query.get(filter)?.enum;
      const options =
        type !== 'boolean' && Array.isArray(choices)
          ? choices.filter((value) => isScalar(value) && typeof value === type).map(String)
          : [];
      const description = hint?.description?.trim();
      const title =
        description && description.length <= 60 && !/[{}@|<>\n]/.test(description)
          ? description
          : path;
      fields.push({
        name,
        label: labels(title),
        column: true,
        filter,
        edit: false,
        options,
        type,
        kind: options.length ? 'text' : displayKind(key, type, first, hint?.format),
        ...(parent && { path }),
        ...((hint?.nullable || values.includes(null)) && { nullable: true }),
        ...((hint?.optional || values.includes(undefined)) && { optional: true }),
        ...(description && { description }),
        ...(hint?.format && { format: hint.format }),
      });
      values.forEach((value, index) => {
        if (value === null || isScalar(value)) rows[index][name] = value;
      });
    }
  }
  visit(records);
  const spec: Contract = {
    slug,
    endpoint,
    title: labels(slug),
    permission: 'system.' + slug,
    key: '',
    ...paging,
    fields,
    rows,
    skipped,
    writes: false,
  };
  const candidates = fields.filter((field) => isKeyCandidate(spec, field));
  spec.key =
    candidates.find((field) => /^id$/i.test(field.name))?.name ??
    candidates.find(
      (field) => /^(uuid|guid|key)$/i.test(field.name) || /(?:Id|ID|_id)$/.test(field.name),
    )?.name ??
    '';
  return spec;
}

export function validateContract(spec: Contract): void {
  if (
    typeof spec.slug !== 'string' ||
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(spec.slug) ||
    [
      'config',
      'dict',
      'log',
      'file',
      'user',
      'role',
      'dept',
      'permission',
      'prototype',
      'constructor',
    ].includes(spec.slug) ||
    !validEndpoint(spec.endpoint) ||
    typeof spec.permission !== 'string' ||
    !/^[a-zA-Z][a-zA-Z0-9_-]*(?:\.[a-zA-Z][a-zA-Z0-9_-]*)+$/.test(spec.permission)
  )
    throw new Error('path');
  if (
    ![spec.page, spec.size, spec.list, spec.total].every(validKey) ||
    (spec.root !== undefined && spec.root !== 'root' && spec.root !== 'data') ||
    (spec.root === 'root' &&
      [spec.list, spec.total].some((key) => ['success', 'code', 'message'].includes(key))) ||
    !Number.isSafeInteger(spec.pageSize) ||
    spec.pageSize < 1 ||
    spec.pageSize > 1000 ||
    ![0, 1].includes(spec.base) ||
    spec.total === spec.list
  )
    throw new Error('mapping');
  if (
    !Array.isArray(spec.fields) ||
    !spec.fields.length ||
    !Array.isArray(spec.rows) ||
    !spec.rows.length ||
    !spec.rows.every(isObject) ||
    typeof spec.writes !== 'boolean'
  )
    throw new Error('fields');
  const keys = new Set(spec.fields.map((f) => f.name));
  const paths = spec.fields.map((f) =>
    f.count && typeof f.path === 'string' ? f.path.replace(/\.length$/, '') : (f.path ?? f.name),
  );
  const params = [spec.page, spec.size, ...spec.fields.map((f) => f.filter).filter(Boolean)];
  if (
    !spec.fields.every((f) => validKey(f.name)) ||
    !params.every(validKey) ||
    keys.size !== spec.fields.length ||
    new Set(params).size !== params.length ||
    new Set(paths).size !== paths.length ||
    !spec.fields.some((f) => f.column) ||
    (spec.writes && !spec.fields.some((f) => f.edit))
  )
    throw new Error('fields');
  const key = spec.fields.find((field) => field.name === spec.key);
  if (!key || !isKeyCandidate(spec, key)) throw new Error('key');
  for (const field of spec.fields) {
    const type = fieldType(spec, field);
    const kind = field.kind ?? 'text';
    if (field.path !== undefined && field.path !== field.name) {
      if (typeof field.path !== 'string') throw new Error('path');
      const parts = field.path.split('.');
      if (
        parts.length < 2 ||
        parts.length > 6 ||
        !parts.every(validKey) ||
        parts
          .slice(1, field.count ? -1 : undefined)
          .some((_, i) => paths.includes(parts.slice(0, i + 1).join('.')))
      )
        throw new Error('path');
      if (field.edit) throw new Error('fields');
    }
    if (
      typeof field.filter !== 'string' ||
      typeof field.column !== 'boolean' ||
      typeof field.edit !== 'boolean' ||
      (field.count !== undefined &&
        (field.count !== true ||
          !field.path?.endsWith('.length') ||
          type !== 'number' ||
          kind !== 'text' ||
          field.nullable ||
          field.filter ||
          field.dict ||
          field.options?.length)) ||
      (field.nullable !== undefined && typeof field.nullable !== 'boolean') ||
      (field.optional !== undefined && typeof field.optional !== 'boolean') ||
      !['boolean', 'string', 'number'].includes(type) ||
      !['text', 'date', 'dateTime', 'money', 'image'].includes(kind) ||
      (kind === 'money' && type !== 'number') ||
      (['date', 'dateTime', 'image'].includes(kind) && type !== 'string') ||
      (field.filter && ['current', 'pageSize', 'sorter', 'filters'].includes(field.name)) ||
      (spec.writes && field.name === 'rowActions') ||
      (field.edit && field.name === spec.key) ||
      !Array.isArray(field.options) ||
      (field.dict !== undefined && (!validKey(field.dict) || field.options.length)) ||
      ((field.dict || field.options.length) && (type === 'boolean' || kind !== 'text')) ||
      new Set(field.options).size !== field.options.length ||
      field.options.some(
        (x) =>
          typeof x !== 'string' ||
          !x.trim() ||
          (type === 'number' && (!Number.isFinite(Number(x)) || String(Number(x)) !== x)),
      )
    )
      throw new Error('fields');
    for (const row of spec.rows) {
      const value = row[field.name];
      if (value === undefined && field.optional) continue;
      if (value === null && field.nullable) continue;
      if (
        !isScalar(value) ||
        typeof value !== type ||
        (field.count &&
          (typeof value !== 'number' ||
            !Number.isSafeInteger(value) ||
            value < 0 ||
            value > MAX_ARRAY_COUNT)) ||
        (field.options.length && !field.options.includes(String(value)))
      )
        throw new Error('row');
    }
  }
  if (spec.rows.some((row) => Object.keys(row).some((name) => !keys.has(name))))
    throw new Error('row');
  for (const text of [spec.title, ...spec.fields.map((f) => f.label)]) {
    if (
      !text ||
      locales.some(
        (l) => typeof text[l] !== 'string' || !text[l].trim() || /[{}@|<>]/.test(text[l]),
      )
    )
      throw new Error('labels');
  }
}
