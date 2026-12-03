/**
 * UI-only allowlist for constrained pickers (e.g. Agent "Add Tool", insert-between).
 *
 * IMPORTANT: Never apply this filter to Redux `nodeTypes` / `flow.nodeTypes`.
 * Canvas hydrate (`createNode` / `initializeFlow`) must see the full registry so
 * template/project nodes (e.g. BestOfNNode, RetrieverNode) still resolve.
 *
 * Do NOT use on the canvas Add-node menu (`CanvasToolbar`) — that lists every
 * type present in the registry. Prefer `isPaletteNodeVisible` only for narrow
 * pickers that intentionally hide OAuth / third-party integrations.
 */
export const ALLOWED_PALETTE_NODE_TYPES = new Set([
    'InputNode',
    'OutputNode',
    'SingleLLMCallNode',
    'BestOfNNode',
    'AgentNode',
    'PythonFuncNode',
    'RouterNode',
    'ForLoopNode',
    'HumanInterventionNode',
    'StaticValueNode',
    'MergeNode',
    'CoalesceNode',
    'RetrieverNode',
])

/** Categories / node name substrings to hide from the palette. */
const HIDDEN_NAME_PATTERNS = [
    /slack/i,
    /github/i,
    /google.?sheets/i,
    /sheets/i,
    /reddit/i,
    /youtube/i,
    /jina/i,
    /firecrawl/i,
    /pinecone/i,
    /weaviate/i,
    /qdrant/i,
    /chroma/i,
    /retriever/i,
    /vector/i,
    /exa.?search/i,
    /send.?email/i,
]

export function isPaletteNodeVisible(nodeTypeName: string, displayName?: string): boolean {
    if (ALLOWED_PALETTE_NODE_TYPES.has(nodeTypeName)) {
        return true
    }
    const label = `${nodeTypeName} ${displayName || ''}`
    if (HIDDEN_NAME_PATTERNS.some((re) => re.test(label))) {
        return false
    }
    // Hide other integration/tool nodes by default
    return false
}
