import type { NodeDocContent } from './nodeDocsContent'

/**
 * Shared field registry for docs articles.
 * Order matches the explanatory article hierarchy.
 * Optional content keys are omitted when empty.
 */
export type NodeDocFieldKind = 'prose' | 'list' | 'diagram' | 'handles'

export type NodeDocFieldKey = keyof NodeDocContent | 'handles'

export interface NodeDocFieldDef {
    key: NodeDocFieldKey
    label: string
    kind: NodeDocFieldKind
    /** If true, hide the section when the value is missing/empty */
    optional?: boolean
}

export const NODE_DOC_FIELDS: NodeDocFieldDef[] = [
    { key: 'purpose', label: 'Purpose', kind: 'prose' },
    { key: 'whenToUse', label: 'When to use', kind: 'list' },
    { key: 'handles', label: 'Handles', kind: 'handles' },
    { key: 'validConnections', label: 'Connections', kind: 'list' },
    { key: 'ragKb', label: 'RAG / knowledge base', kind: 'list', optional: true },
    { key: 'tools', label: 'Tools', kind: 'list', optional: true },
    { key: 'routingRules', label: 'Routing rules', kind: 'list', optional: true },
    { key: 'config', label: 'Config', kind: 'list', optional: true },
    { key: 'geminiPromptConfig', label: 'Gemini & prompts', kind: 'list', optional: true },
    { key: 'caveats', label: 'Caveats', kind: 'list' },
    { key: 'examples', label: 'Examples', kind: 'list', optional: true },
    { key: 'diagram', label: 'Diagram', kind: 'diagram' },
]

export function fieldHasContent(field: NodeDocFieldDef, doc: NodeDocContent | undefined): boolean {
    if (field.kind === 'handles') {
        if (!field.optional) return true
        if (!doc) return false
        return (doc.inputs?.length ?? 0) > 0 || (doc.outputs?.length ?? 0) > 0
    }
    if (!field.optional) return true
    if (!doc) return false
    const value = doc[field.key as keyof NodeDocContent]
    if (value == null) return false
    if (Array.isArray(value)) return value.length > 0
    if (typeof value === 'string') return value.trim().length > 0
    return Boolean(value)
}
