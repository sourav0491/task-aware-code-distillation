# Simplest Demo

A minimal prototype showing a task-aware code distillation engine powered by an MCP server communicating over STDIO.

## Overview

This repository demonstrates an experimental workflow for reducing code assistant context by automatically selecting only the relevant source files for a query. It uses the Model Context Protocol (MCP) to communicate tools and distill code context before analysis.

## Project Structure

- `src/`
  - `index.ts` — primary entrypoint for development and debugging.
- `test/multiple-files/`
  - `cryptoUtils.ts`
  - `ledgerRepo.ts`
  - `routes.ts`
  - `txController.ts`
  - `validationService.ts`
  - `info.md`
- `test/single-file/`
  - `test1.ts`

## Setup

Install dependencies:

```bash
npm install
```

## Run

Start the project in debug mode with:

```bash
npm run debug
```

This executes `src/index.ts` through `tsx` while the MCP inspector is enabled.

## Goals

- Demonstrate task-aware code distillation using MCP.
- Reduce prompt and token cost for code analysis tasks.
- Automatically determine relevant file paths for a query.
- Improve AST-based program analysis for source code.

## Example Scenario

A representative use case in this prototype is:

- Query: `There is an issue inside 'validateTransaction' method. Just tell me what is the root cause of this issue.`
- Without distillation: a larger repository or workspace context is sent to the model.
- With distillation: only the most relevant files are selected, such as `test/multiple-files/validationService.ts` and `test/multiple-files/cryptoUtils.ts`.

## Proof of Concept: Prompt Cost Comparison

The following example shows how the tool is designed to reduce prompt size and token usage by distilling context.

### Without code distillation

```text
prompt: There is an issue inside 'validateTransaction' method. Just tell me what is the root cause of this issue. Do not do any modification in the repo.

"usage":{"input_tokens":19888,"input_tokens_details":{"cached_tokens":18176},"output_tokens":313,"output_tokens_details":{"reasoning_tokens":192},"total_tokens":20201}
```

### With code distillation

```text
prompt: There is an issue inside 'validateTransaction' method. Just tell me what is the root cause of this issue. Do not do any modification in the repo.

Use the 'distill_context' tool from contextDistiller mcp server. Pass these two values in 'filePaths' argument - 'test/multiple-files/validationService.ts' and 'test/multiple-files/cryptoUtils.ts'

and the query is 'validateTransaction'. Use the result returned by the tool as your context.
Do not read any additional files, just tell me what might be the root cause of this issue using the context returned by the 'distill_context' tool call.

"usage":{"input_tokens":18413,"input_tokens_details":{"cache_write_tokens":0,"cached_tokens":17664},"output_tokens":515,"output_tokens_details":{"reasoning_tokens":384},"total_tokens":18928}
```

This demonstrates the intended benefit of the distillation workflow: a smaller prompt and lower overall token usage for the same debugging task.

## Dependencies

Runtime dependencies:

- `@modelcontextprotocol/sdk`
- `better-sqlite3`
- `js-tiktoken`
- `tree-sitter-javascript`
- `web-tree-sitter`

Development dependencies:

- `express`
- `tsx`
- `typescript`
- `@types/node`
- `@types/express`
- `@types/better-sqlite3`

## Notes

- This repository is intended as an experimental demo rather than production-ready software.
- Future improvements may include better AST generation, more robust file selection heuristics, and expanded MCP tool integration.

## License

ISC
