type Node = Record<string, unknown>;

export interface SchemaHint {
  type?: string;
  nullable: boolean;
  optional: boolean;
  description?: string;
  format?: string;
  choices?: unknown[];
  fields?: string[];
}

export interface ApiExample {
  response: Node;
  hints: Map<string, SchemaHint>;
  query: Map<string, Node>;
}

export function isObject(value: unknown): value is Node {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function validKey(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    /^[a-zA-Z][a-zA-Z0-9_]*$/.test(name) &&
    name !== 'prototype' &&
    !(name in Object.prototype)
  );
}

export function validEndpoint(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(value) &&
    !/^\/(api|auth|users|roles|permissions|dept|dict|config|file|log|dashboard)(\/|$)/.test(value)
  );
}

export function getOpenApiPaths(input: unknown): string[] {
  if (!isObject(input) || !input.openapi || !isObject(input.paths)) return [];
  const paths = new Set<string>();
  for (const [path, node] of Object.entries(input.paths)) {
    const endpoint = path.replace(/^\/api\//, '/');
    if (validEndpoint(endpoint) && isObject(node) && isObject(node.get)) paths.add(endpoint);
  }
  return [...paths];
}

// Only follow references inside the supplied document. Limit expansion of recursive schemas.
export function readOpenApi(document: Node, endpoint: string): ApiExample {
  function resolve(input: unknown): Node {
    if (!isObject(input)) throw new Error('schema');
    if (!Object.hasOwn(input, '$ref')) return input;
    const match =
      typeof input.$ref === 'string' &&
      /^#\/components\/(schemas|responses|parameters)\/([\w.-]+)$/.exec(input.$ref);
    if (!match || !isObject(document.components)) throw new Error('ref');
    const group = document.components[match[1]];
    if (
      !isObject(group) ||
      !Object.hasOwn(group, match[2]) ||
      match[2] === 'prototype' ||
      match[2] in Object.prototype
    )
      throw new Error('ref');
    const target = group[match[2]];
    if (!isObject(target) || Object.hasOwn(target, '$ref')) throw new Error('ref');
    return target;
  }

  if (!validEndpoint(endpoint) || !isObject(document.paths)) throw new Error('path');
  const route = document.paths[endpoint] ?? document.paths['/api' + endpoint];
  if (!isObject(route) || !isObject(route.get)) throw new Error('path');
  const operation = route.get;
  const query = new Map<string, Node>();
  for (const params of [route.parameters, operation.parameters]) {
    if (!Array.isArray(params)) continue;
    for (const entry of params) {
      const param = resolve(entry);
      if (param.in === 'query' && validKey(param.name)) {
        const schema = resolve(param.schema ?? {});
        query.set(param.name, { ...schema, example: param.example ?? schema.example });
      }
    }
  }

  if (!isObject(operation.responses)) throw new Error('schema');
  const response = resolve(operation.responses['200']);
  if (!isObject(response.content)) throw new Error('schema');
  const media = response.content['application/json'];
  if (!isObject(media)) throw new Error('schema');
  const hints = new Map<string, SchemaHint>();
  let nodes = 0;
  function sample(
    input: unknown,
    path: string,
    optional = false,
    depth = 0,
    inRow = false,
  ): unknown {
    if (++nodes > 4096 || depth > 12) throw new Error('schema');
    const schema = resolve(input);
    const choices = Array.isArray(schema.enum) ? schema.enum : undefined;
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    const type =
      types.find((value) => typeof value === 'string' && value !== 'null') ??
      (schema.items ? 'array' : schema.properties ? 'object' : undefined);
    const nullable =
      schema.nullable === true || types.includes('null') || !!choices?.includes(null);
    const description = schema.description ?? schema.title;
    const format = schema.format;
    hints.set(path, {
      type,
      optional,
      nullable,
      ...(typeof description === 'string' && { description }),
      ...(typeof format === 'string' && { format }),
      ...(choices && { choices }),
      ...(isObject(schema.properties) && { fields: Object.keys(schema.properties) }),
    });

    let value: unknown;
    if (type === 'array' || schema.items) {
      // Arrays inside a row are skipped. Expanding them can recurse back to the row schema.
      value = schema.items && !inRow ? [sample(schema.items, path, false, depth + 1, true)] : [];
    } else if (isObject(schema.properties)) {
      const required = Array.isArray(schema.required) ? schema.required : undefined;
      value = Object.fromEntries(
        Object.entries(schema.properties).map(([key, child]) => {
          if (!validKey(key)) throw new Error('path');
          const missing = optional || nullable || (!!required && !required.includes(key));
          return [key, sample(child, path ? path + '.' + key : key, missing, depth + 1, inRow)];
        }),
      );
    } else {
      value = choices?.find((entry) => entry !== null) ?? schema.default;
      if (value === undefined) {
        if (type === 'integer' || type === 'number') value = 1;
        else if (type === 'boolean') value = true;
        else if (format === 'date') value = '2026-01-01';
        else if (format === 'date-time') value = '2026-01-01T00:00:00Z';
        else if (type === 'string') value = 'example';
        else value = [];
      }
    }
    return schema.example !== undefined ? schema.example : value;
  }
  const generated = media.schema ? sample(media.schema, '') : undefined;
  const value = media.example ?? generated;
  if (!isObject(value)) throw new Error('schema');
  return { response: value, hints, query };
}
