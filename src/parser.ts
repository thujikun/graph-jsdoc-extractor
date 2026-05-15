/**
 * @graph-* JSDoc parser.
 *
 * Walks a TypeScript codebase with ts-morph and pulls out @graph-node /
 * @graph-stack / @graph-domain / @graph-business / @graph-connects tags
 * attached to declarations (functions, classes, methods, variables, enums,
 * interfaces, type aliases, default exports, and top-level expression
 * statements with JSDoc).
 *
 * The output (ParsedExport[]) is graph-shaped but storage-agnostic — see
 * emitter.ts for one example of how to turn it into NDJSON.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { glob } from 'glob';
import { Project, SyntaxKind, type Node, type SourceFile } from 'ts-morph';
import type {
  Logger,
  ParseOptions,
  ParsedConnectsTag,
  ParsedExport,
  ParsedGraphTags,
} from './types.js';

const NO_OP_LOGGER: Logger = { info: () => undefined };

/**
 * Parse every TypeScript file matched by the given glob patterns and return
 * one ParsedExport entry per declaration that carries a meaningful @graph-* tag.
 */
export async function parseGraphTags(
  patterns: string[],
  options: ParseOptions = {},
): Promise<ParsedExport[]> {
  const cwd = options.cwd ?? process.cwd();
  const chunkSize = options.chunkSize ?? 50;
  const logger = options.logger ?? NO_OP_LOGGER;

  // Resolve all matching files first.
  const allFiles: string[] = [];
  for (const pattern of patterns) {
    const matched = await glob(pattern, { cwd, absolute: true });
    allFiles.push(...matched);
  }

  // Cheap prefilter: only open files that actually contain "@graph-".
  // Saves OOM and time when scanning large codebases.
  const filesWithTags = allFiles.filter((file) => {
    const content = fs.readFileSync(file, 'utf-8');
    return content.includes('@graph-');
  });

  logger.info('scanning files', {
    totalFiles: allFiles.length,
    filesWithTags: filesWithTags.length,
  });

  if (filesWithTags.length === 0) return [];

  // ts-morph Projects accumulate memory per source file. Recreate per chunk
  // so a large codebase doesn't blow up the heap in one pass.
  const exports: ParsedExport[] = [];
  for (let i = 0; i < filesWithTags.length; i += chunkSize) {
    const chunk = filesWithTags.slice(i, i + chunkSize);
    const project = new Project({ compilerOptions: { allowJs: true } });
    for (const file of chunk) {
      project.addSourceFileAtPath(file);
    }

    for (const sourceFile of project.getSourceFiles()) {
      const relPath = path.relative(cwd, sourceFile.getFilePath());
      exports.push(...extractDeclarationsFromFile(sourceFile, relPath));
    }

    // Encourage GC between chunks if the runtime was started with --expose-gc.
    if (typeof globalThis.gc === 'function') {
      globalThis.gc();
    }
  }

  logger.info('parsing complete', { exports: exports.length });
  return exports;
}

// ---------------------------------------------------------------------------
// Per-file extraction
// ---------------------------------------------------------------------------

function extractDeclarationsFromFile(
  sourceFile: SourceFile,
  filePath: string,
): ParsedExport[] {
  const results: ParsedExport[] = [];

  // Top-level functions
  for (const fn of sourceFile.getFunctions()) {
    const tags = extractTagsFromNode(fn);
    if (!hasMeaningfulTags(tags)) continue;
    results.push({
      name: fn.getName() ?? 'anonymous',
      filePath,
      startLine: fn.getStartLineNumber(),
      endLine: fn.getEndLineNumber(),
      isExported: fn.isExported(),
      tags,
      jsdocText: getJsdocText(fn),
    });
  }

  // Top-level variable statements
  for (const vs of sourceFile.getVariableStatements()) {
    for (const decl of vs.getDeclarations()) {
      const tags = extractTagsFromNode(vs);
      if (!hasMeaningfulTags(tags)) continue;
      results.push({
        name: decl.getName(),
        filePath,
        startLine: vs.getStartLineNumber(),
        endLine: vs.getEndLineNumber(),
        isExported: vs.isExported(),
        tags,
        jsdocText: getJsdocText(vs),
      });
    }
  }

  // Classes and their methods (methods are independent nodes)
  for (const cls of sourceFile.getClasses()) {
    const classTags = extractTagsFromNode(cls);
    if (hasMeaningfulTags(classTags)) {
      results.push({
        name: cls.getName() ?? 'anonymous',
        filePath,
        startLine: cls.getStartLineNumber(),
        endLine: cls.getEndLineNumber(),
        isExported: cls.isExported(),
        tags: classTags,
        jsdocText: getJsdocText(cls),
      });
    }

    const className = cls.getName() ?? 'anonymous';
    for (const method of cls.getMethods()) {
      const methodTags = extractTagsFromNode(method);
      if (!hasMeaningfulTags(methodTags)) continue;
      results.push({
        name: `${className}.${method.getName()}`,
        filePath,
        startLine: method.getStartLineNumber(),
        endLine: method.getEndLineNumber(),
        isExported: cls.isExported(),
        tags: methodTags,
        jsdocText: getJsdocText(method),
      });
    }
  }

  // Interfaces and type aliases
  for (const iface of sourceFile.getInterfaces()) {
    const tags = extractTagsFromNode(iface);
    if (!hasMeaningfulTags(tags)) continue;
    results.push({
      name: iface.getName(),
      filePath,
      startLine: iface.getStartLineNumber(),
      endLine: iface.getEndLineNumber(),
      isExported: iface.isExported(),
      tags,
      jsdocText: getJsdocText(iface),
    });
  }

  for (const ta of sourceFile.getTypeAliases()) {
    const tags = extractTagsFromNode(ta);
    if (!hasMeaningfulTags(tags)) continue;
    results.push({
      name: ta.getName(),
      filePath,
      startLine: ta.getStartLineNumber(),
      endLine: ta.getEndLineNumber(),
      isExported: ta.isExported(),
      tags,
      jsdocText: getJsdocText(ta),
    });
  }

  // Enums
  for (const en of sourceFile.getEnums()) {
    const tags = extractTagsFromNode(en);
    if (!hasMeaningfulTags(tags)) continue;
    results.push({
      name: en.getName(),
      filePath,
      startLine: en.getStartLineNumber(),
      endLine: en.getEndLineNumber(),
      isExported: en.isExported(),
      tags,
      jsdocText: getJsdocText(en),
    });
  }

  // `export default <expr>`
  for (const ea of sourceFile.getExportAssignments()) {
    if (ea.isExportEquals()) continue;
    const tags = extractTagsFromNode(ea);
    if (!hasMeaningfulTags(tags)) continue;
    const name = ea.getExpression().getText();
    results.push({
      name,
      filePath,
      startLine: ea.getStartLineNumber(),
      endLine: ea.getEndLineNumber(),
      isExported: true,
      tags,
      jsdocText: getJsdocText(ea),
    });
  }

  // Bare expression statements with @graph-* JSDoc, e.g. infrastructure
  // declarations like `new CronJob(...)` not assigned to a variable.
  for (const stmt of sourceFile.getStatements()) {
    if (stmt.getKind() !== SyntaxKind.ExpressionStatement) continue;
    const tags = extractTagsFromNode(stmt);
    if (!hasMeaningfulTags(tags)) continue;
    const text = stmt.getText().slice(0, 200);
    const nameMatch = /new\s+[\w.]+\(\s*[`'"]([\w-]+)/.exec(text);
    const name = nameMatch?.[1] ?? `expr_${String(stmt.getStartLineNumber())}`;
    results.push({
      name,
      filePath,
      startLine: stmt.getStartLineNumber(),
      endLine: stmt.getEndLineNumber(),
      isExported: false,
      tags,
      jsdocText: getJsdocText(stmt),
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// Tag extraction
// ---------------------------------------------------------------------------

function extractTagsFromNode(node: Node): ParsedGraphTags {
  const jsdocs = node.getChildrenOfKind(SyntaxKind.JSDoc);
  const tags: ParsedGraphTags = {
    nodeType: null,
    stack: null,
    domains: [],
    business: null,
    connects: [],
  };

  for (const jsdoc of jsdocs) {
    for (const tag of jsdoc.getTags()) {
      applyGraphTag(tags, tag.getTagName(), tag.getCommentText()?.trim() ?? '');
    }
  }

  return tags;
}

function applyGraphTag(
  tags: ParsedGraphTags,
  tagName: string,
  comment: string,
): void {
  switch (tagName) {
    case 'graph-node': {
      // "{NodeType}" or "NodeType"
      const match = /\{?(\w+)\}?/.exec(comment);
      tags.nodeType = match?.[1] ?? null;
      break;
    }
    case 'graph-stack': {
      tags.stack = comment.replace(/^\{|\}$/g, '').trim();
      break;
    }
    case 'graph-domain': {
      // Comma-separated list, e.g. "Engineering, Infrastructure"
      const raw = comment.replace(/^\{|\}$/g, '').trim();
      tags.domains = raw
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
      break;
    }
    case 'graph-business': {
      tags.business = comment;
      break;
    }
    case 'graph-connects': {
      const parsed = parseConnectsComment(comment);
      if (parsed) tags.connects.push(parsed);
      break;
    }
  }
}

function parseConnectsComment(comment: string): ParsedConnectsTag | null {
  // Sentinel: "@graph-connects none" means "this declaration has no outbound edges".
  if (comment.trim().toLowerCase() === 'none') {
    return {
      target: 'none',
      relationship: 'none',
      cardinality: null,
      via: null,
      description: '',
    };
  }

  // Shape: "<target> [<relationship>[, <opt>]*] <description>"
  // Examples:
  //   users [reads_from] read user by id
  //   users [reads_from, via:id] read user by id
  //   users [reads_from, 1:N, via:id] paginate user list
  const match = /^(\S+)\s+\[([^\]]+)\]\s*(.*)/.exec(comment);
  if (!match) return null;

  const target = match[1] ?? '';
  const bracketContent = match[2] ?? '';
  const description = match[3]?.trim() ?? '';
  const parts = bracketContent.split(',').map((s) => s.trim());

  let cardinality: string | null = null;
  let via: string | null = null;

  for (let i = 1; i < parts.length; i++) {
    const part = parts[i] ?? '';
    if (part.startsWith('via:')) {
      via = part.slice(4);
    } else if (part) {
      cardinality = part;
    }
  }

  return {
    target,
    relationship: parts[0] ?? '',
    cardinality,
    via,
    description,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function hasMeaningfulTags(tags: ParsedGraphTags): boolean {
  return (
    tags.nodeType !== null ||
    tags.stack !== null ||
    tags.domains.length > 0 ||
    tags.business !== null ||
    tags.connects.length > 0
  );
}

function getJsdocText(node: Node): string | null {
  const jsdocs = node.getChildrenOfKind(SyntaxKind.JSDoc);
  if (jsdocs.length === 0) return null;
  return jsdocs.map((j) => j.getText()).join('\n');
}
