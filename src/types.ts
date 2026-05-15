/**
 * Parsed @graph-* tags attached to a declaration.
 */
export interface ParsedGraphTags {
  /** Value of @graph-node (e.g. "ApiEndpoint", "Function") */
  nodeType: string | null;
  /** Value of @graph-stack (free-form name of the stack the declaration belongs to) */
  stack: string | null;
  /** Values of @graph-domain (comma-separated; a declaration can belong to multiple business domains) */
  domains: string[];
  /** Value of @graph-business (human description of what this declaration does, in your language of choice) */
  business: string | null;
  /** Entries of @graph-connects (zero or more outbound edges to other targets) */
  connects: ParsedConnectsTag[];
}

/**
 * One @graph-connects entry. Example:
 *   @graph-connects users [reads_from, via:id] read user by id
 * parses to:
 *   { target: "users", relationship: "reads_from", cardinality: null, via: "id", description: "read user by id" }
 *
 * Special form `@graph-connects none` parses to a sentinel where target === "none".
 */
export interface ParsedConnectsTag {
  target: string;
  relationship: string;
  cardinality: string | null;
  via: string | null;
  description: string;
}

/**
 * A single declaration extracted from the codebase.
 */
export interface ParsedExport {
  /** Declared name (functions, classes, methods like "Class.method", enums, types, etc.) */
  name: string;
  /** Path of the file the declaration lives in (relative to the configured root) */
  filePath: string;
  startLine: number;
  endLine: number;
  isExported: boolean;
  tags: ParsedGraphTags;
  /** Raw JSDoc text (useful for debugging or for downstream embedding) */
  jsdocText: string | null;
}

/**
 * Options for parsing.
 */
export interface ParseOptions {
  /**
   * Root directory used to resolve glob patterns and compute relative file paths.
   * Defaults to process.cwd().
   */
  cwd?: string;
  /**
   * Process this many TypeScript files per ts-morph Project instance.
   * The parser creates a fresh Project per chunk to keep memory bounded.
   * Defaults to 50.
   */
  chunkSize?: number;
  /**
   * Optional logger. Defaults to a no-op logger.
   * Pass `console` to see scan/chunk progress.
   */
  logger?: Logger;
}

export interface Logger {
  info: (msg: string, fields?: Record<string, unknown>) => void;
}
