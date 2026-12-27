#!/usr/bin/env node
import { resolve } from 'node:path';

import { run } from '../packages/create-antdv-next-admin/cli.mjs';
import { loadTemplate } from '../packages/create-antdv-next-admin/template.mjs';

await run(loadTemplate, { checkout: resolve(import.meta.dirname, '..') });
