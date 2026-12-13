export type Cell = string | number | boolean;
export type DataRow = Record<string, Cell>;
export type Labels = Record<'zh-CN' | 'en-US' | 'ja-JP' | 'ko-KR', string>;
export interface Field {
  name: string;
  label: Labels;
  column: boolean;
  filter: string;
  edit: boolean;
  options: string[];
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
}

export const locales: (keyof Labels)[] = ['zh-CN', 'en-US', 'ja-JP', 'ko-KR'];

function labels(value: string): Labels {
  return { 'zh-CN': value, 'en-US': value, 'ja-JP': value, 'ko-KR': value };
}
function object(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('object');
  return input as Record<string, unknown>;
}
function scalar(value: unknown): value is Cell {
  return (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

// Accept a local OpenAPI 3 GET example or a simple object/array schema. Never fetch remote refs.
function example(document: Record<string, unknown>, endpoint: string): unknown {
  const resolve = (value: unknown) => {
    const node = object(value);
    if (!node.$ref) return node;
    if (
      typeof node.$ref !== 'string' ||
      !/^#\/components\/(schemas|responses)\/[\w.-]+$/.test(node.$ref)
    )
      throw new Error('ref');
    return object(
      node.$ref
        .slice(2)
        .split('/')
        .reduce<unknown>((obj, key) => object(obj)[key], document),
    );
  };
  function sample(input: unknown, depth = 0): unknown {
    if (depth > 6) throw new Error('depth');
    const schema = resolve(input);
    if (schema.example !== undefined) return schema.example;
    if (schema.type === 'array') return [sample(schema.items, depth + 1)];
    if (schema.properties)
      return Object.fromEntries(
        Object.entries(object(schema.properties)).map(([k, v]) => [k, sample(v, depth + 1)]),
      );
    if (Array.isArray(schema.enum)) return schema.enum[0];
    if (schema.type === 'integer' || schema.type === 'number') return 1;
    if (schema.type === 'boolean') return true;
    if (schema.type === 'string') return 'example';
    throw new Error('schema');
  }
  const paths = object(document.paths);
  const operation = object(object(paths[endpoint] ?? paths['/api' + endpoint]).get);
  const response = resolve(object(operation.responses)['200']);
  const json = object(object(response.content)['application/json']);
  return json.example ?? sample(json.schema);
}

export function inferContract(input: unknown, endpoint: string, slug: string): Contract {
  const source = object(input);
  const envelope = source.openapi ? object(example(source, endpoint)) : source;
  const data = object(envelope.data);
  const list = Object.keys(data).find((k) => Array.isArray(data[k]));
  const total = ['total', 'count', 'totalCount', ...Object.keys(data)].find(
    (k) => typeof data[k] === 'number',
  );
  if (!list || !total) throw new Error('pagination');
  const rows = data[list] as DataRow[];
  const names = Object.keys(object(rows[0]));
  const fields = names.map((name) => ({
    name,
    label: labels(name),
    column: true,
    filter: '',
    edit: false,
    options: [],
  }));
  const contract = {
    slug,
    endpoint,
    title: labels(slug),
    permission: 'system.' + slug,
    key: names.includes('id') ? 'id' : names[0],
    page: 'current',
    size: 'pageSize',
    pageSize: 10,
    base: 1,
    list,
    total,
    rows,
    fields,
    writes: false,
  };
  return contract;
}

export function validateContract(spec: Contract): void {
  const validKey = (name: string) =>
    typeof name === 'string' && /^[a-zA-Z][a-zA-Z0-9_]*$/.test(name) && !(name in Object.prototype);
  if (
    typeof spec.slug !== 'string' ||
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(spec.slug) ||
    ['config', 'dict', 'log', 'file', 'user', 'role', 'dept', 'permission'].includes(spec.slug) ||
    typeof spec.endpoint !== 'string' ||
    !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(spec.endpoint) ||
    /^\/(api|auth|users|roles|permissions|dept|dict|config|file|log|dashboard)(\/|$)/.test(
      spec.endpoint,
    ) ||
    typeof spec.permission !== 'string' ||
    !/^[a-zA-Z][a-zA-Z0-9_-]*(?:\.[a-zA-Z][a-zA-Z0-9_-]*)+$/.test(spec.permission)
  )
    throw new Error('path');
  if (
    ![spec.page, spec.size, spec.list, spec.total, spec.key].every(validKey) ||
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
    typeof spec.writes !== 'boolean'
  )
    throw new Error('fields');
  const keys = spec.fields.map((f) => f.name);
  const params = [spec.page, spec.size, ...spec.fields.map((f) => f.filter).filter(Boolean)];
  if (
    !keys.includes(spec.key) ||
    !keys.every(validKey) ||
    !params.every(validKey) ||
    new Set(keys).size !== keys.length ||
    new Set(params).size !== params.length ||
    !spec.fields.some((f) => f.column) ||
    (spec.writes && !spec.fields.some((f) => f.edit))
  )
    throw new Error('fields');
  for (const field of spec.fields) {
    if (
      typeof field.filter !== 'string' ||
      typeof field.column !== 'boolean' ||
      typeof field.edit !== 'boolean' ||
      (field.filter && ['current', 'pageSize', 'sorter', 'filters'].includes(field.name)) ||
      (spec.writes && field.name === 'rowActions') ||
      (field.edit && field.name === spec.key) ||
      !Array.isArray(field.options) ||
      new Set(field.options).size !== field.options.length ||
      field.options.some((x) => typeof x !== 'string' || !x.trim())
    )
      throw new Error('fields');
  }
  for (const text of [spec.title, ...spec.fields.map((f) => f.label)]) {
    if (
      locales.some(
        (l) => typeof text[l] !== 'string' || !text[l].trim() || /[{}@|<>]/.test(text[l]),
      )
    )
      throw new Error('labels');
  }
  const ids = new Set<string>();
  for (const row of spec.rows) {
    const id = row[spec.key];
    if (!['number', 'string'].includes(typeof id) || !String(id).trim() || ids.has(String(id)))
      throw new Error('key');
    ids.add(String(id));
    if (
      Object.keys(row).length !== keys.length ||
      spec.fields.some(
        (f) =>
          !scalar(row[f.name]) ||
          typeof row[f.name] !== typeof spec.rows[0][f.name] ||
          (f.options.length &&
            (typeof row[f.name] !== 'string' || !f.options.includes(String(row[f.name])))),
      )
    )
      throw new Error('row');
  }
}
