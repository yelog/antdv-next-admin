import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  lstatSync,
  readdirSync,
} from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { format } from 'oxfmt';

import {
  getOpenApiPaths,
  inferContract,
  validateContract,
} from '../src/views/examples/generator/contract.ts';
import { generateFiles } from '../src/views/examples/generator/generate.ts';
import { messages } from '../src/views/examples/generator/messages.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const usage = `npm run generate:page -- <contract.json> [--dry-run | --write]
npm run generate:page -- --openapi <local.json> --path /orders --name order [--key id] [--dry-run | --print-config | --write]

Preview is the default. OpenAPI generates a read-only page.
Use npm run --silent with --print-config to capture only the suggested JSON contract.
Use sanitized inputs. Sample values may appear in contracts, previews and mock files.`;

function readJson(path) {
  const text = readFileSync(path, 'utf8');
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('json');
  }
}

function readContract(options, inputs) {
  if (options.openapi === undefined) {
    if (
      inputs.length !== 1 ||
      options.path !== undefined ||
      options.name !== undefined ||
      options.key !== undefined ||
      options['print-config']
    )
      throw new Error(usage);
    return readJson(inputs[0]);
  }
  if (inputs.length || !options.openapi || !options.path || !options.name) throw new Error(usage);
  const doc = readJson(options.openapi);
  if (typeof doc?.openapi !== 'string' || !/^3\.\d+\.\d+$/.test(doc.openapi))
    throw new Error('Expected a local OpenAPI 3 JSON document.');
  const paths = getOpenApiPaths(doc);
  if (!paths.length) throw new Error('get');
  const endpoint = options.path.replace(/^\/api\//, '/');
  if (!paths.includes(endpoint))
    throw new Error('Unknown --path. Available GET paths: ' + paths.join(', '));
  // If the document defines both /orders and /api/orders, honor the exact selection.
  const route = [options.path, endpoint, '/api' + endpoint]
    .map((path) => doc.paths[path])
    .find((item) => item?.get);
  const spec = inferContract({ ...doc, paths: { [endpoint]: route } }, endpoint, options.name);
  if (options.key !== undefined) spec.key = options.key;
  return spec;
}

async function main() {
  const { values, positionals, tokens } = parseArgs({
    allowPositionals: true,
    tokens: true,
    options: {
      openapi: { type: 'string' },
      path: { type: 'string' },
      name: { type: 'string' },
      key: { type: 'string' },
      'print-config': { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      write: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(usage);
  const flags = tokens.filter((token) => token.kind === 'option').map((token) => token.name);
  if (new Set(flags).size !== flags.length) throw new Error('Specify each option once.\n' + usage);
  if ([values.write, values['dry-run'], values['print-config']].filter(Boolean).length > 1)
    throw new Error('Choose one of --dry-run, --print-config or --write.');

  const spec = readContract(values, positionals);
  if (values['print-config']) {
    validateContract(spec);
    return console.log(JSON.stringify(spec, null, 2));
  }
  const files = generateFiles(spec);
  const conflicts = [];
  for (const [path, source] of Object.entries(files)) {
    const target = resolve(root, path);
    for (let dir = dirname(target); relative(root, dir); dir = dirname(dir)) {
      const parent = lstatSync(dir, { throwIfNoEntry: false });
      if (parent && !parent.isDirectory()) throw new Error('Invalid directory: ' + dir);
    }
    const result = await format(path, source, { singleQuote: true });
    if (result.errors.length) throw new Error('Invalid source: ' + path);
    files[path] = result.code;
    const entry = lstatSync(target, { throwIfNoEntry: false });
    if (!entry) continue;
    if (!entry.isFile()) throw new Error('Invalid file: ' + path);
    const before = readFileSync(target, 'utf8').split('\n');
    const after = result.code.split('\n');
    const first = before.findIndex((line, index) => line !== after[index]);
    const change =
      first < 0 && before.length === after.length
        ? 'identical'
        : 'first change at line ' + (first < 0 ? before.length + 1 : first + 1);
    conflicts.push(path + ' (' + change + ')');
  }
  if (conflicts.length) throw new Error('Conflict: no files written.\n' + conflicts.join('\n'));
  const mocks = resolve(root, 'mock/modules');
  if (
    existsSync(mocks) &&
    readdirSync(mocks).some(
      (file) =>
        file.endsWith('.ts') &&
        readFileSync(resolve(mocks, file), 'utf8').match(
          /["']?endpoint["']?\s*:\s*["']([^"']+)/,
        )?.[1] === spec.endpoint,
    )
  ) {
    throw new Error('Duplicate endpoint: ' + spec.endpoint);
  }
  console.log(
    '/system/' + spec.slug,
    spec.permission + '.view',
    spec.writes ? 'GET POST PUT DELETE' : 'GET',
  );
  for (const [path, content] of Object.entries(files)) {
    console.log('+ ' + path);
    if (!values.write) {
      console.log(content);
      continue;
    }
    const target = resolve(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, { flag: 'wx' });
  }
  if (!values.write) console.log('Preview only. Add --write to create files.');
}

try {
  await main();
} catch (error) {
  const errors = messages['en-US'].errors;
  console.error(Object.hasOwn(errors, error.message) ? errors[error.message] : error.message);
  if (error.message === 'key')
    console.error('Set --key <field> for OpenAPI or edit the contract key.');
  process.exitCode = 1;
}
