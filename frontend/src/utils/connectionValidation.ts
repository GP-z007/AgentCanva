import { Connection, Edge, Node } from '@xyflow/react'

import { isTargetAncestorOfSource } from '@/utils/cyclicEdgeUtils'

export interface ValidHandleHint {
    nodeId: string
    title: string
    handleType: 'source' | 'target'
    handleId?: string | null
}

export interface ConnectionValidationResult {
    valid: boolean
    reason?: string
    /** Compatible nodes/handles the user can connect to from the current drag source. */
    validTargets?: ValidHandleHint[]
    sourceTitle?: string
    targetTitle?: string
}

export interface ConnectionHandleMeta {
    sourceHandleType?: 'source' | 'target' | null
    targetHandleType?: 'source' | 'target' | null
}

const FALLBACK_TYPE_BORDERS: Record<string, string> = {
    InputNode: '#C4A35A',
    OutputNode: '#6B8F71',
    AgentNode: '#D97757',
    RouterNode: '#B8956C',
    CoalesceNode: '#8B9A7D',
    ForLoopNode: '#9A8B7D',
    RetrieverNode: '#A67C5D',
    LLMNode: '#D97757',
    default: '#C4BDB0',
}

/** Soft warm outer-ring color for a node type (Claude-style, not neon). */
export function getNodeTypeBorderColor(nodeType?: string | null, dataColor?: string | null): string {
    const raw = (dataColor && dataColor !== '#ccc' ? dataColor : null) || FALLBACK_TYPE_BORDERS[nodeType || ''] || FALLBACK_TYPE_BORDERS.default
    return `color-mix(in srgb, ${raw} 42%, transparent)`
}

function nodeTitle(node: Node): string {
    const data = node.data as { title?: string } | undefined
    return data?.title || node.id
}

function isNodeBodyTargetHandle(handleId: string | null | undefined): boolean {
    return !!handleId && String(handleId).startsWith('node-body')
}

/**
 * Rules mirrored from BaseNode / group connection UX:
 * - no self-loops
 * - same parent (or both unparented)
 * - no cycles
 * - source must leave via a source handle; target must enter a target handle when types are known
 * - non-branch target handles already occupied are rejected
 */
export function validateConnection(
    connection: Connection | null | undefined,
    nodes: Node[],
    edges: Edge[],
    handleMeta?: ConnectionHandleMeta
): ConnectionValidationResult {
    if (!connection?.source || !connection?.target) {
        return { valid: false, reason: 'Missing source or target.' }
    }

    const sourceNode = nodes.find((n) => n.id === connection.source)
    const targetNode = nodes.find((n) => n.id === connection.target)
    const sourceTitle = sourceNode ? nodeTitle(sourceNode) : connection.source
    const targetTitle = targetNode ? nodeTitle(targetNode) : connection.target

    if (connection.source === connection.target) {
        const validTargets = listValidTargets(connection.source, connection.sourceHandle, nodes, edges)
        return {
            valid: false,
            reason: `Can't connect "${sourceTitle}" to itself.`,
            validTargets,
            sourceTitle,
            targetTitle,
        }
    }

    if (!sourceNode || !targetNode) {
        return { valid: false, reason: 'Source or target node not found.' }
    }

    const sourceHandleType = handleMeta?.sourceHandleType
    const targetHandleType = handleMeta?.targetHandleType
    const bodyDrop = isNodeBodyTargetHandle(connection.targetHandle)

    // Reject source→source / target→target when React Flow reports handle types (Loose mode).
    if (sourceHandleType === 'target') {
        const validTargets = listValidTargets(connection.source, connection.sourceHandle, nodes, edges)
        return {
            valid: false,
            reason: `Can't connect "${sourceTitle}" with "${targetTitle}" — drag from an output (right-side) handle.`,
            validTargets,
            sourceTitle,
            targetTitle,
        }
    }
    if (!bodyDrop && targetHandleType === 'source') {
        const validTargets = listValidTargets(connection.source, connection.sourceHandle, nodes, edges)
        return {
            valid: false,
            reason: `Can't connect "${sourceTitle}" with "${targetTitle}" — drop on an input (left-side) handle.`,
            validTargets,
            sourceTitle,
            targetTitle,
        }
    }

    if (sourceNode.parentId !== targetNode.parentId) {
        const validTargets = listValidTargets(connection.source, connection.sourceHandle, nodes, edges)
        return {
            valid: false,
            reason: `Can't connect "${sourceTitle}" with "${targetTitle}" — they are in different groups.`,
            validTargets,
            sourceTitle,
            targetTitle,
        }
    }

    if (isTargetAncestorOfSource(connection.source, connection.target, nodes, edges)) {
        const validTargets = listValidTargets(connection.source, connection.sourceHandle, nodes, edges)
        return {
            valid: false,
            reason: `Can't connect "${sourceTitle}" with "${targetTitle}" — that would create a cycle.`,
            validTargets,
            sourceTitle,
            targetTitle,
        }
    }

    // Target handle already occupied (non-branch)
    if (
        connection.targetHandle &&
        !bodyDrop &&
        !String(connection.targetHandle).startsWith('branch')
    ) {
        const occupied = edges.some(
            (e) => e.target === connection.target && e.targetHandle === connection.targetHandle
        )
        if (occupied) {
            const validTargets = listValidTargets(connection.source, connection.sourceHandle, nodes, edges)
            return {
                valid: false,
                reason: `Can't connect "${sourceTitle}" with "${targetTitle}" — handle "${connection.targetHandle}" already has a connection.`,
                validTargets,
                sourceTitle,
                targetTitle,
            }
        }
    }

    return { valid: true, sourceTitle, targetTitle }
}

/** Nodes in the same parent scope that would accept a new inbound edge without cycling. */
export function listValidTargets(
    sourceId: string,
    _sourceHandle: string | null | undefined,
    nodes: Node[],
    edges: Edge[]
): ValidHandleHint[] {
    const sourceNode = nodes.find((n) => n.id === sourceId)
    if (!sourceNode) return []

    const hints: ValidHandleHint[] = []

    for (const node of nodes) {
        if (node.id === sourceId) continue
        if (node.parentId !== sourceNode.parentId) continue
        if (isTargetAncestorOfSource(sourceId, node.id, nodes, edges)) continue
        hints.push({
            nodeId: node.id,
            title: nodeTitle(node),
            handleType: 'target',
            handleId: 'input',
        })
    }

    return hints
}

/** Primary user-facing copy for chat + optional banner. */
export function formatConnectionErrorMessage(result: ConnectionValidationResult): string {
    const base = result.reason || 'Invalid connection.'
    const targets = result.validTargets
    if (!targets || targets.length === 0) {
        return `${base} No compatible targets in this scope.`
    }
    const list = targets
        .slice(0, 8)
        .map((t) => t.title)
        .join(', ')
    const more = targets.length > 8 ? ` (+${targets.length - 8} more)` : ''
    return `${base} Can only connect with: ${list}${more}.`
}
