import { mkdirSync, writeFileSync } from 'node:fs';

import { loadTemplate } from './template.mjs';

const template = loadTemplate();
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/template.json', import.meta.url), JSON.stringify(template));
