# graph-jsdoc-extractor

A **sample** library that walks a TypeScript codebase, pulls out `@graph-*`
JSDoc annotations, and emits NDJSON ready to load into a graph database.

> ⚠️ This is a **sample repository**, not a maintained library.
> Feel free to fork, copy, or use it as a reference for your own pipeline.
> Issues and PRs are best-effort; the goal of this repo is to make the
> approach reproducible, not to be a long-lived dependency.

## Why this exists

The idea (covered in detail in the linked blog series) is to push
**business context into the source code itself** as a small set of JSDoc
tags, then build a knowledge graph straight from that. The annotations
serve two purposes at once:

1. They document each declaration for the humans reading the code.
2. They are the **single source of truth** for a graph that AI agents
   (review bots, incident-response agents, codebase Q&A, etc.) can query
   semantically.

This repository contains just the **extraction step** — the boring part:
"walk the code, parse the tags, emit something a graph DB can ingest." The
parts that come *after* (embedding generation, semantic search, MCP
integration, name resolution across stacks) are intentionally not in here,
because every project will want to do those differently.

## Annotation shape

All five tags are optional, but a declaration needs at least one of them
to become a node. The fifth, `@graph-connects`, can repeat.

| Tag | Meaning |
|---|---|
| `@graph-node <NodeType>` | Override the default "Function" node type. Free-form string. |
| `@graph-stack <name>` | Logical stack/service the declaration belongs to. |
| `@graph-domain A, B` | Comma-separated business domains. A declaration can belong to multiple. |
| `@graph-business <text>` | Human description of what the declaration does. This is what makes the graph semantically searchable downstream. |
| `@graph-connects <target> [<rel>[, <opt>]*] <description>` | One outbound edge. Repeat for multiple. Use `@graph-connects none` to assert "I checked, there are no outbound edges." |

`@graph-connects` syntax:

```text
@graph-connects users [reads_from] read a user by id
@graph-connects users [reads_from, via:id] read a user by id
@graph-connects users [reads_from, 1:N, via:createdAt] paginate users
@graph-connects none
```

- `target` — name of whatever this declaration touches (another function,
  a table, a topic, etc.). It's a raw string — resolving it to a canonical
  node id is your downstream pipeline's job.
- `relationship` — first item in the brackets. Common values: `calls`,
  `reads_from`, `writes_to`, `publishes`, `triggers`, `queries`.
- `via:<field>` — optional. The field/key through which the access happens
  (e.g. `via:id` for `WHERE id = ?`, `via:userId` for a Firestore query).
- `cardinality` — optional. Free-form, e.g. `1:1`, `1:N`, `N:M`.

## Quick start

```bash
# Clone, install
git clone https://github.com/thujikun/graph-jsdoc-extractor.git
cd graph-jsdoc-extractor
pnpm install   # or: npm install

# Run the included example (parses examples/sample, emits NDJSON to stdout)
pnpm run example
```

A pre-built copy of the example output lives at
[`examples/sample/output.ndjson`](examples/sample/output.ndjson) so you can
see the shape without cloning the repo. Regenerate it with:

```bash
pnpm run example > examples/sample/output.ndjson
```

You should see records like:

```json
{"kind":"node","id":"src/user-service.ts:getUserById","name":"getUserById","filePath":"src/user-service.ts","startLine":...,"nodeType":"Function","stack":"user-service","domains":["Identity"],"business":"Look up a user record by their primary id.", ...}
{"kind":"edge","id":"src/user-service.ts:getUserById--reads_from[via:id]-->users","sourceId":"src/user-service.ts:getUserById","targetId":"users","edgeType":"reads_from","via":"id", ...}
```

## Using it in your own project

```ts
import { parseGraphTags, exportsToNDJSON } from 'graph-jsdoc-extractor';
import * as fs from 'node:fs';

const exports = await parseGraphTags(
  ['src/**/*.ts', 'apps/**/*.ts'],
  {
    cwd: process.cwd(),
    logger: console, // or omit to stay silent
  },
);

fs.writeFileSync('graph.ndjson', exportsToNDJSON(exports));
```

The output is two record kinds:

- `{ kind: "node", id, name, filePath, ... tags }`
- `{ kind: "edge", id, sourceId, targetId, edgeType, cardinality, via, description }`

`targetId` is the raw string from `@graph-connects` — your loader is
expected to resolve it against your node set (by name, by qualified name,
by foreign-graph merge, etc.). Resolution rules are project-specific, so
the library deliberately doesn't make a choice here.

## What this library does *not* do

- Resolve `@graph-connects` targets to canonical node ids.
- Generate embeddings (Vertex AI, OpenAI, etc.).
- Load into any specific graph database.
- Validate tag values against your project's allowed list.
- Enforce that every declaration carries an annotation (use a linter for
  that — see "Going further" below).

These are deliberate omissions: each project has its own conventions for
those steps, and bundling them would make the library opinionated in
ways that wouldn't fit your codebase.

## Going further

The blog series this code comes from walks through:

- How target resolution is implemented at our codebase (multi-stage
  resolver with same-stack preference, qualified-name match, etc.).
- How embeddings turn `@graph-business` text into a vector index that
  agents can semantically search.
- How an ESLint plugin enforces that every declaration carries
  meaningful tags, so the graph stays complete as the code grows.
- How an MCP server fronts the resulting graph for AI agents
  (search / detail / traverse, with a "Runbook" of next-action hints).

Links to those posts are in the series. This repo exists so you can see
the extraction step in isolation and adapt it to your own pipeline.

## License

MIT. See [LICENSE](LICENSE).
