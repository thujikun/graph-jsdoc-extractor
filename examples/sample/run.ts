/**
 * Example runner: parse the sample TS files in this folder and print NDJSON
 * to stdout. Run with `pnpm run example` from the repo root.
 */
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportsToNDJSON, parseGraphTags } from '../../src/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const exports = await parseGraphTags(['src/**/*.ts'], {
  cwd: here,
  logger: console,
});

process.stdout.write(exportsToNDJSON(exports));
