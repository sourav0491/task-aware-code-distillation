import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {Parser, Language} from "web-tree-sitter";
import Database from "better-sqlite3";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

import { getEncoding } from "js-tiktoken";

// Initialize the tokenizer for GPT-4/Claude style models
const enc = getEncoding("o200k_base");

// ==========================================
// 1. DATA STRUCTURES & STORAGE
// ==========================================
interface ASTNode {
    id: string;
    filePath: string;
    name: string;
    kind: string;
    signature: string;
    fullBody: string;
    startByte: number;
    endByte: number;
    calls: string[]; // Names of functions this node calls
}

// In-Memory Relationship Index (Call Graph)
const callGraph = new Map<string, Set<string>>(); // Node Name -> Set of Called Function Names
const nodeRegistry = new Map<string, ASTNode>();  // Node ID -> ASTNode

// Reverse Mapping Database (SQLite)
const db = new Database(":memory:");
db.exec(`CREATE TABLE IF NOT EXISTS reverse_map (uuid TEXT PRIMARY KEY, full_body TEXT)`);

// ==========================================
// 2. LIGHTWEIGHT BM25 ENGINE
// ==========================================
class BM25Engine {
    private docs: { id: string; tokens: string[] }[] = [];
    private avgDocLength = 0;
    private k1 = 1.5;
    private b = 0.75;

    public addDocument(id: string, text: string) {
        const tokens = text.toLowerCase().match(/\w+/g) || [];
        this.docs.push({ id, tokens });
        this.avgDocLength = this.docs.reduce((acc, d) => acc + d.tokens.length, 0) / (this.docs.length || 1);
    }

    public search(query: string, topK = 3): string[] {
        console.error(`\n🔍 [BM25 SEARCH] Query: "${query}"`);
        const queryTokens = query.toLowerCase().match(/\w+/g) || [];
        const numDocs = this.docs.length;

        const scores = this.docs.map(doc => {
            let score = 0;
            for (const qToken of queryTokens) {
                const termFreq = doc.tokens.filter(t => t === qToken).length;
                if (termFreq === 0) continue;

                const docCount = this.docs.filter(d => d.tokens.includes(qToken)).length;
                const idf = Math.log((numDocs - docCount + 0.5) / (docCount + 0.5) + 1);
                const tfNumerator = termFreq * (this.k1 + 1);
                const tfDenominator = termFreq + this.k1 * (1 - this.b + this.b * (doc.tokens.length / this.avgDocLength));
                
                score += idf * (tfNumerator / tfDenominator);
            }
            return { id: doc.id, score };
        });

        return scores
            .sort((a, b) => b.score - a.score)
            .filter(item => item.score > 0)
            .slice(0, topK)
            .map(item => item.id);
    }
}

const bm25 = new BM25Engine();

// ==========================================
// 3. INITIALIZATION & DUAL INDEXING
// ==========================================
let parser: Parser;

async function initParser() {
    await Parser.init();
    parser = new Parser();
    const lang = await Language.load("node_modules/tree-sitter-javascript/tree-sitter-javascript.wasm");
    parser.setLanguage(lang);
}

// Ensure state is clean on each request
export function resetIndices() {
    nodeRegistry.clear();
    callGraph.clear();
    // Re-instantiate or reset BM25 engine instance here
}

export function indexCodebase(filePath: string, sourceCode: string) {

    console.error(`\n🔍 [INDEXING] original file path: "${filePath}"`);
    const normPath = path.resolve(filePath);
    console.error(`\n🔍 [INDEXING] norm path: "${normPath}"`);
    const tree = parser.parse(sourceCode);
    const root = tree?.rootNode;

   
    // Traverse root for function declarations
    if(!root ) {
        console.error(`\n🔍 [INDEXING] Failed to parse file: "${normPath}"`);
        return;
    }

    console.error(`\n🔍 [INDEXING] Root node type: "${root.type}" with ${root.childCount} children`);
    
    const nodesToProcess: any[] = [];
    function traverse(node: any) {
        if (node.type === "function_declaration" || node.type === "method_definition") {
            nodesToProcess.push(node);
            return;
        }
        for (let i = 0; i < node.childCount; i++) {
            const child = node.child(i);
            if (child) {
                traverse(child);
            }
        }
    }
    traverse(root);

    console.error(`\n🔍 [INDEXING] Found ${nodesToProcess.length} functions/methods to process`);

    for (const child of nodesToProcess) {
        const nameNode = child.childForFieldName("name");
        const bodyNode = child.childForFieldName("body");
        if (!nameNode || !bodyNode) continue;

        const name = nameNode.text;
        const fullBody = bodyNode.text;
        const signature = sourceCode.substring(child.startIndex, bodyNode.startIndex).trim();
        const nodeId = `${normPath}:${name}`;

        // Extract internal function calls for Relationship Index
        const calls: string[] = [];
        function extractCalls(n: any) {
            if (n.type === "call_expression") {
                const fnName = n.childForFieldName("function");
                if (fnName) calls.push(fnName.text);
            }
            for (let j = 0; j < n.childCount; j++) {
                const c = n.child(j);
                if (c) extractCalls(c);
            }
        }
        extractCalls(bodyNode);

        const astNode: ASTNode = {
            id: nodeId,
            filePath: normPath,
            name,
            kind: child.type,
            signature,
            fullBody,
            startByte: child.startIndex,
            endByte: child.endIndex,
            calls
        };

        // Register in maps
        nodeRegistry.set(nodeId, astNode);
        callGraph.set(name, new Set(calls));

        // Lexical Indexing (Name + Signature + Docstrings)
        bm25.addDocument(nodeId, `${name} ${signature}`);
    }
}

// ==========================================
// 4. DISTILLATION & CONTEXT TRIMMING ENGINE
// ==========================================
export function distillContext(query: string, sourceCode: string, filePath: string): string {
    // Phase 1: Lexical Search -> Anchor Nodes (Tier 1)
    const anchorNodeIds = bm25.search(query, 2);
    console.error(`\n🔍 [DISTILLATION] Anchor Nodes length (Tier 1): ${anchorNodeIds?.length ?? 0}`);

    if (!anchorNodeIds || anchorNodeIds.length === 0) {
        console.error(`\n🔍 [DISTILLATION] No anchor nodes found for query: "${query}"`);
        return sourceCode;
    }

    const tier1Nodes = new Set<string>(anchorNodeIds);
    // Convert source string to a UTF-8 Buffer so Tree-sitter byte offsets slice accurately
    const sourceBuffer = Buffer.from(sourceCode, "utf-8");
    const normPath = path.resolve(filePath);

    console.error(`\n🔍 [DISTILLATION] normpath: "${normPath}"`);
    console.error(`\n🔍 [DISTILLATION] query: "${query}"`);

    // Phase 2: Structural Traversal -> 1-Hop Callee Expansion (Tier 2)
    const tier2Nodes = new Set<string>();
    for (const anchorId of tier1Nodes) {
        const anchorNode = nodeRegistry.get(anchorId);
        if (!anchorNode) continue;

        for (const calleeName of anchorNode.calls) {
            const calleeId = `${normPath}:${calleeName}`;
            if (nodeRegistry.has(calleeId) && !tier1Nodes.has(calleeId)) {
                tier2Nodes.add(calleeId);
            }
        }
    }

    // Phase 3: Construct Trimmed Output & Reverse Mapping
    let currentBuffer = sourceBuffer;
    const allNodes = Array.from(nodeRegistry.values())
        .filter(n => n.filePath === normPath)
        .sort((a, b) => b.startByte - a.startByte); // Process backwards to preserve character offsets

    console.error(`\n🔍 [DISTILLATION] All Nodes length: ${allNodes.length}`);

    for (const node of allNodes) {
        if (tier1Nodes.has(node.id)) {
            // Tier 1: Keep Full Body (Unchanged)
            continue;
        } else if (tier2Nodes.has(node.id)) {
            // Tier 2: Skeletonize & Store Body in SQLite
            const uuid = crypto.randomUUID();
            db.prepare(`INSERT INTO reverse_map (uuid, full_body) VALUES (?, ?)`).run(uuid, node.fullBody);

            const replacement =Buffer.from(`${node.signature} { /* [Skeleton UUID: ${uuid}] */ }`, "utf-8");
            const before = currentBuffer.subarray(0, node.startByte);
            const after = currentBuffer.subarray(node.endByte);
            currentBuffer = Buffer.concat([before, replacement, after]);
        } else {
            // Tier 3: Prune Completely
            const replacement = Buffer.from(`/* [Pruned: ${node.name}] */`, "utf-8");
            const before = currentBuffer.subarray(0, node.startByte);
            const after = currentBuffer.subarray(node.endByte);
            currentBuffer = Buffer.concat([before, replacement, after]);
        }
    }

    let distilledText = currentBuffer.toString("utf-8");

    // Post-processing: Normalize line endings and collapse excess blank lines
    distilledText = distilledText
        .replace(/\r\n/g, "\n")               // Convert CRLF to LF
        .replace(/\n\s*\n\s*\n+/g, "\n\n")    // Collapse 3+ newlines into 2
        .trim();

    return distilledText;
}

// ==========================================
// 5. MCP SERVER SETUP
// ==========================================
const server = new McpServer({ name: "Context Distiller Prototype", version: "1.0.0" });

// Tool 1: Distill Context
server.tool(
    "distill_context",
    "Prunes and skeletonizes multiple source files based on a query.",
    { 
        query: z.string(), 
        filePaths: z.array(z.string()) // Accept multiple files!
    },
    async ({ query, filePaths }) => {
        let combinedDistilled = "";
        
        // Loop through array, read each file, index, and distill
        for (const filePath of filePaths) {
            const normPath = path.resolve(filePath);
            const sourceCode = await fs.readFile(normPath, "utf-8");
            
            resetIndices(); // Keep state clean between files
            indexCodebase(normPath, sourceCode);
            const distilled = distillContext(query, sourceCode, normPath);

             // --- ADD TOKEN TRACKING HERE ---
            const originalTokens = enc.encode(sourceCode).length;
            const distilledTokens = enc.encode(distilled).length;

            // Log to stderr so it doesn't break the MCP stdio communication
            console.error(`\n📊 [TOKEN STATS] File: ${filePath}`);
            console.error(`\n Original:  ${originalTokens} tokens`);
            console.error(`\n Distilled: ${distilledTokens} tokens`);

            if(originalTokens > distilledTokens) {
                const savings = ((originalTokens - distilledTokens) / originalTokens * 100).toFixed(1);
                console.error(`Reduction: ${savings}% saved!\n`);
            }
            
            combinedDistilled += `\n\n// --- FILE: ${filePath} ---\n${distilled}`;
        }
        
        console.error(`\n sending final result back to MCP client...`);
        return { content: [{ type: "text", text: combinedDistilled }] };
    }
);

// Tool 2: Expand Skeleton Node (Reverse Mapping)
server.tool(
    "expand_node",
    "Retrieves full function body using a UUID from skeletonized code.",
    { uuid: z.string() },
    async ({ uuid }) => {
        const row = db.prepare(`SELECT full_body FROM reverse_map WHERE uuid = ?`).get(uuid) as { full_body: string } | undefined;
        if (row) {
            return { content: [{ type: "text", text: row.full_body }] };
        }
        return { content: [{ type: "text", text: "Error: Node UUID not found in reverse map." }] };
    }
);

async function main() {
    await initParser();
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Distiller MCP Server Ready");
}

main().catch(console.error);