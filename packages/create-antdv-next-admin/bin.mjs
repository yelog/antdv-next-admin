#!/usr/bin/env node
import { readFileSync } from 'node:fs';

import { run } from './cli.mjs';

await run(() => JSON.parse(readFileSync(new URL('./dist/template.json', import.meta.url), 'utf8')));
