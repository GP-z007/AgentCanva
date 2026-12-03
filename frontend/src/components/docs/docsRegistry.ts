/**
 * Docs node registry — shared by the scrollable docs index + articles.
 * `/docs` lists nodes; `/docs/nodes/[nodeType]` is the article;
 * legacy `/docs/[slug]` maps to the same article.
 */

export type DocsNodeCategory = 'Core' | 'LLM' | 'Logic' | 'Data' | 'Advanced'

export interface DocsNodeEntry {
    /** Legacy / display slug (kebab-case) */
    slug: string
    /** Backend / canvas node_type string — used in `/docs/nodes/[nodeType]` */
    nodeType: string
    title: string
    category: DocsNodeCategory
    blurb: string
}

export const DOCS_NODES: DocsNodeEntry[] = [
    {
        slug: 'input-node',
        nodeType: 'InputNode',
        title: 'Input',
        category: 'Core',
        blurb: 'Workflow entry point — defines the fields your run receives.',
    },
    {
        slug: 'output-node',
        nodeType: 'OutputNode',
        title: 'Output',
        category: 'Core',
        blurb: 'Terminal node that shapes what the workflow returns.',
    },
    {
        slug: 'single-llm-call-node',
        nodeType: 'SingleLLMCallNode',
        title: 'LLM Call',
        category: 'LLM',
        blurb:
            'One structured Gemini (or LiteLLM) call — system/user Jinja prompts, JSON output schema, optional few-shots, history, and multimodal file input.',
    },
    {
        slug: 'agent-node',
        nodeType: 'AgentNode',
        title: 'Agent',
        category: 'LLM',
        blurb:
            'LLM agent with iterative tool-calling — child tool nodes, max_iterations loop, and structured output (extends Single LLM Call).',
    },
    {
        slug: 'best-of-n-node',
        nodeType: 'BestOfNNode',
        title: 'Best of N',
        category: 'LLM',
        blurb: 'Sample multiple completions and pick the strongest answer.',
    },
    {
        slug: 'retriever-node',
        nodeType: 'RetrieverNode',
        title: 'Retriever',
        category: 'Data',
        blurb:
            'Query a ready vector index (RAG) with a Jinja template and return top-k chunks for grounded LLM answers.',
    },
    {
        slug: 'python-func-node',
        nodeType: 'PythonFuncNode',
        title: 'Python',
        category: 'Data',
        blurb: 'Run custom Python to transform or compute intermediate values.',
    },
    {
        slug: 'static-value-node',
        nodeType: 'StaticValueNode',
        title: 'Static Value',
        category: 'Data',
        blurb:
            'Emit fixed key/value constants from config — flags, thresholds, and prompt fragments with no run-input dependency.',
    },
    {
        slug: 'router-node',
        nodeType: 'RouterNode',
        title: 'Router',
        category: 'Logic',
        blurb: 'Branch the graph based on field conditions and operators.',
    },
    {
        slug: 'coalesce-node',
        nodeType: 'CoalesceNode',
        title: 'Coalesce',
        category: 'Logic',
        blurb: 'Take the first non-empty value among several upstream paths.',
    },
    {
        slug: 'merge-node',
        nodeType: 'MergeNode',
        title: 'Merge',
        category: 'Logic',
        blurb: 'Combine multiple upstream outputs into one structured payload.',
    },
    {
        slug: 'human-intervention-node',
        nodeType: 'HumanInterventionNode',
        title: 'Human Intervention',
        category: 'Logic',
        blurb: 'Pause the run until a human approves, declines, or overrides.',
    },
    {
        slug: 'for-loop-node',
        nodeType: 'ForLoopNode',
        title: 'For Loop',
        category: 'Advanced',
        blurb: 'Iterate an inner sub-graph for a fixed number of iterations.',
    },
]

export const DOCS_CATEGORIES: DocsNodeCategory[] = ['Core', 'LLM', 'Logic', 'Data', 'Advanced']

export function getDocsNodeBySlug(slug: string): DocsNodeEntry | undefined {
    return DOCS_NODES.find((n) => n.slug === slug)
}

export function getDocsNodeByType(nodeType: string): DocsNodeEntry | undefined {
    return DOCS_NODES.find((n) => n.nodeType === nodeType || n.nodeType.toLowerCase() === nodeType.toLowerCase())
}

/** Canonical docs URL for a node article */
export function docsHref(nodeTypeOrSlug: string): string {
    const byType = getDocsNodeByType(nodeTypeOrSlug)
    if (byType) return `/docs/nodes/${byType.nodeType}`
    const bySlug = getDocsNodeBySlug(nodeTypeOrSlug)
    if (bySlug) return `/docs/nodes/${bySlug.nodeType}`
    return `/docs/nodes/${nodeTypeOrSlug}`
}
