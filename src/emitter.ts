/**
 * NDJSON emitter.
 *
 * Turns ParsedExport[] into a stream of NDJSON lines suitable for loading
 * into a graph DB (Neo4j, ArangoDB, BigQuery as a node/edge table, etc.).
 *
 * Output is two record kinds:
 *   { kind: "node", id, name, nodeType, stack, domains, business, ... }
 *   { kind: "edge", id, sourceId, targetId, edgeType, cardinality, via, ... }
 *
 * Edge sourceId points at the node id of the declaration carrying the
 * @graph-connects tag. Edge targetId is the literal target string from the
 * tag — resolving it to a real node id is left to your downstream pipeline,
 * since target resolution rules vary (same-stack lookup, qualified-name
 * lookup, foreign-graph merge, etc.).
 */
import type { ParsedConnectsTag, ParsedExport } from './types.js';

export interface NodeRecord {
  kind: 'node';
  /** Stable id: "<filePath>:<name>" */
  id: string;
  name: string;
  filePath: string;
  startLine: number;
  endLine: number;
  isExported: boolean;
  nodeType: string | null;
  stack: string | null;
  domains: string[];
  business: string | null;
  jsdocText: string | null;
}

export interface EdgeRecord {
  kind: 'edge';
  /** Stable id: "<sourceId>--<relationship>-->>raw:<target>" */
  id: string;
  sourceId: string;
  /** Raw target string from @graph-connects; downstream is responsible for resolution. */
  targetId: string;
  edgeType: string;
  cardinality: string | null;
  via: string | null;
  description: string;
}

export type GraphRecord = NodeRecord | EdgeRecord;

/** Build node + edge records from a list of parsed exports. */
export function buildGraphRecords(exports: ParsedExport[]): GraphRecord[] {
  const records: GraphRecord[] = [];

  for (const exp of exports) {
    const id = toNodeId(exp.filePath, exp.name);

    records.push({
      kind: 'node',
      id,
      name: exp.name,
      filePath: exp.filePath,
      startLine: exp.startLine,
      endLine: exp.endLine,
      isExported: exp.isExported,
      nodeType: exp.tags.nodeType,
      stack: exp.tags.stack,
      domains: exp.tags.domains,
      business: exp.tags.business,
      jsdocText: exp.jsdocText,
    });

    for (const c of exp.tags.connects) {
      // "@graph-connects none" entries are not emitted as edges — they only
      // assert "I checked and this declaration has no outbound edges".
      if (c.target === 'none') continue;

      records.push({
        kind: 'edge',
        id: toEdgeId(id, c),
        sourceId: id,
        targetId: c.target,
        edgeType: c.relationship,
        cardinality: c.cardinality,
        via: c.via,
        description: c.description,
      });
    }
  }

  return records;
}

/** Convert records into an NDJSON string (one JSON object per line, terminated). */
export function toNDJSON(records: GraphRecord[]): string {
  return records.map((r) => JSON.stringify(r)).join('\n') + '\n';
}

/** Convenience: parser output → NDJSON string in one call. */
export function exportsToNDJSON(exports: ParsedExport[]): string {
  return toNDJSON(buildGraphRecords(exports));
}

// ---------------------------------------------------------------------------
// id helpers
// ---------------------------------------------------------------------------

function toNodeId(filePath: string, name: string): string {
  return `${filePath}:${name}`;
}

function toEdgeId(sourceId: string, c: ParsedConnectsTag): string {
  const viaPart = c.via ? `[via:${c.via}]` : '';
  return `${sourceId}--${c.relationship}${viaPart}-->${c.target}`;
}
