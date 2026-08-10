## Context Gathering Rules
- When the user asks to analyze or modify code using the `distill_context` tool, do NOT automatically read or attach raw workspace files.
- Rely strictly on the skeletonized output returned by `distill_context` and use `expand_node` if you need deeper details about a specific function.

## Tool Calling Rules for distill_context
When calling the `distill_context` tool, you must pass multiple files in the `filePaths` argument as a strict JSON array of strings. 

- **DO NOT** pass a single string separated by commas.
- **DO NOT** call the tool multiple times for different files. Pass them all in one array.

### ✅ CORRECT Tool Payload Example:
{
  "query": "Trace the transaction validation flow",
  "filePaths": [
    "src/routes.ts", 
    "src/txController.ts", 
    "src/validationService.ts"
  ]
}

### ❌ INCORRECT Tool Payload Example:
{
  "query": "Trace the transaction validation flow",
  "filePaths": "src/routes.ts, src/txController.ts, src/validationService.ts"
}

### ❌ another INCORRECT Tool Payload Example:
{
  "query": "validateTransaction",
  "filePath": "[\"test/multiple-files/validationService.ts\",\"test/multiple-files/cryptoUtils.ts\"]"
}

Do not add quation marks around the array of file paths. The `filePaths` argument must be a valid JSON array of strings.