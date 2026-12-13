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
import { format } from 'oxfmt';

import { generateFiles } from '../src/views/examples/generator/generate.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const [input, flag, ...extra] = process.argv.slice(2);
try {
  if (!input || extra.length || (flag && flag !== '--write'))
    throw new Error('Usage: npm run generate:page -- <contract.json> [--write]');
  const spec = JSON.parse(readFileSync(input, 'utf8'));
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
    if (flag !== '--write') {
      console.log(content);
      continue;
    }
    const target = resolve(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, { flag: 'wx' });
  }
  if (!flag) console.log('Preview only. Add --write to create files.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
