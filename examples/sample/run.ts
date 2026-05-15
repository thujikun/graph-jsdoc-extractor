/**
 * Example runner: parse the sample TS files in this folder and print NDJSON
 * to stdout. Run with `pnpm run example` from the repo root.
 *
 * Status logs go to stderr so that stdout can be piped directly to a file:
 *   pnpm run example > examples/sample/output.ndjson
 */
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportsToNDJSON, parseGraphTags } from '../../src/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const stderrLogger = {
  log: (...args: unknown[]) => console.error(...args),
  info: (...args: unknown[]) => console.error(...args),
  warn: (...args: unknown[]) => console.error(...args),
  error: (...args: unknown[]) => console.error(...args),
  debug: (...args: unknown[]) => console.error(...args),
};

const exports = await parseGraphTags(['src/**/*.ts'], {
  cwd: here,
  logger: stderrLogger,
});

process.stdout.write(exportsToNDJSON(exports));
