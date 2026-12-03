/**
 * AgentCanva shared frontend contracts for the Claude-inspired rebuild.
 *
 * Aligns with:
 * - backend/acanva/schemas/canvas_plan_schemas.py
 * - frontend/src/types/canvasPlan.ts
 * - frontend/src/types/api_types/runSchemas.ts
 * - backend routes under /api (see REBUILD_CONTRACT.md)
 *
 * Phase 1 subagents MUST import shared shapes from this module (or re-exports below).
 */

// ---------------------------------------------------------------------------
// Re-exports — keep canvas-plan action shapes in one place
// ---------------------------------------------------------------------------

export type {
    AddNodeCanvasAction,
    CanvasAction,
    CanvasActionKind,
    CanvasActionPlan,
    CanvasGraphState,
    CanvasPlanGraphEdge,
    CanvasPlanGraphNode,
    CanvasPlanPosition,
    CanvasPlanRequest,
    CanvasPlaybackSpeed,
    ConnectNodesCanvasAction,
    DeleteNodeCanvasAction,
    InspectNodeCanvasAction,
    MoveNodeCanvasAction,
    RunWorkflowCanvasAction,
    UpdateNodeCanvasAction,
    VirtualCursorVisualState,
    VirtualCursorWire,
} from './canvasPlan'

export {
    DEFAULT_AVAILABLE_NODE_TYPES,
    DEFAULT_CURSOR_VISUAL,
    canvasActionBadgeLabel,
    moveDurationMs,
    stepDelayMs,
} from './canvasPlan'

import type {
    CanvasAction,
    CanvasActionPlan,
    CanvasGraphState,
    CanvasPlanGraphEdge,
    CanvasPlanGraphNode,
    CanvasPlanRequest,
    VirtualCursorVisualState,
} from './canvasPlan'
import { DEFAULT_AVAILABLE_NODE_TYPES } from './canvasPlan'

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

/** One collapsible thinking / canvas-action / execution step in the chat UI. */
export interface ThinkingStep {
    id?: string
    /** Short label, e.g. "Add node", "Running Graph", node title */
    title: string
    /** pending | running | completed | failed | cancelled | info */
    status: string
    detail?: string
    /** Optional link to a canvas node */
    nodeId?: string
    /** Optional link to a CanvasAction.type */
    actionType?: CanvasAction['type']
}

/** Chat thread message used by the left pane + canvas-plan conversation bridge. */
export interface ChatMessage {
    id?: string
    role: 'user' | 'assistant' | 'system' | string
    /** Primary text body (existing Chat.tsx uses `message`; keep both for migration). */
    message: string
    content?: string
    runId?: string
    steps?: ThinkingStep[]
    thinking?: string
    createdAt?: string
    attachments?: ChatAttachment[]
}

export interface ChatAttachment {
    name: string
    mime_type: string
    data_url: string
}

// ---------------------------------------------------------------------------
// Canvas nodes (ReactFlow data payload — warm rebuild node cards)
// ---------------------------------------------------------------------------

export type NodeRunStatus =
    | 'PENDING'
    | 'RUNNING'
    | 'COMPLETED'
    | 'FAILED'
    | 'CANCELLED'
    | 'PAUSED'
    | string

/** Data bag on a ReactFlow workflow node (warm node card + inspector). */
export interface CanvasNodeData {
    title?: string
    label?: string
    /** Backend node class, e.g. SingleLLMCallNode, PythonFuncNode */
    nodeType?: string
    node_type?: string
    category?: string
    acronym?: string
    color?: string
    logo?: string
    config?: Record<string, unknown>
    taskStatus?: NodeRunStatus
    status?: NodeRunStatus
    run?: unknown
    error?: string
    outputPreview?: string
    latencyMs?: number
    [key: string]: unknown
}

export interface CanvasNode {
    id: string
    type?: string
    position: { x: number; y: number }
    data: CanvasNodeData
}

export interface CanvasEdge {
    id?: string
    source: string
    target: string
    sourceHandle?: string | null
    targetHandle?: string | null
}

// ---------------------------------------------------------------------------
// Virtual cursor
// ---------------------------------------------------------------------------

/** Alias for VirtualCursorVisualState — preferred name for Phase 1 agents. */
export type CursorState = VirtualCursorVisualState

export type CursorPlaybackSpeed = '1x' | '2x' | 'instant'

// ---------------------------------------------------------------------------
// Runs (workflow execution)
// ---------------------------------------------------------------------------

/**
 * Workflow run status — matches backend RunStatus / runSchemas.RunStatus.
 * Poll via GET /api/run/{run_id}/status/ (singular `run`, not `runs`).
 */
export type RunStatus =
    | 'PENDING'
    | 'RUNNING'
    | 'COMPLETED'
    | 'FAILED'
    | 'CANCELLED'
    | 'PAUSED'

export interface RunStatusSnapshot {
    id: string
    workflow_id?: string
    status: RunStatus | string
    run_type?: string
    percentage_complete?: number
    outputs?: Record<string, unknown>
    tasks?: Array<{
        id?: string
        node_id?: string
        status?: string
        [key: string]: unknown
    }>
    start_time?: string
    end_time?: string
}

/** Body for POST /api/wf/{id}/start_run/?run_type=non_blocking */
export interface StartRunRequestBody {
    initial_inputs?: Record<string, Record<string, unknown>>
    parent_run_id?: string | null
}

// ---------------------------------------------------------------------------
// Gemini locking
// ---------------------------------------------------------------------------

export const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash'
export const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.5-pro'] as const
export type GeminiModelId = (typeof GEMINI_MODELS)[number]

export const GEMINI_API_KEY_ENV = 'GEMINI_API_KEY'
export const OPENAI_API_KEY_ENV = 'OPENAI_API_KEY'

// ---------------------------------------------------------------------------
// Verified API path helpers (relative to API_BASE_URL, which already includes /api)
// ---------------------------------------------------------------------------

export const API_PATHS = {
    /** POST — CanvasActionPlan from Gemini */
    canvasPlan: '/agent/canvas-plan',
    canvasPlanSlash: '/agent/canvas-plan/',
    /** POST — start workflow run; append ?run_type=non_blocking */
    startRun: (workflowId: string, runType: string = 'non_blocking') =>
        `/wf/${workflowId}/start_run/?run_type=${runType}`,
    /**
     * GET — poll run status.
     * Verified: singular `/run/` (backend prefix), NOT `/runs/`.
     */
    runStatus: (runId: string) => `/run/${runId}/status/`,
    runDetail: (runId: string) => `/run/${runId}/`,
    /** env-mgmt for GEMINI_API_KEY */
    envMgmt: '/env-mgmt/',
    envMgmtKey: (name: string) => `/env-mgmt/${encodeURIComponent(name)}`,
} as const

// ---------------------------------------------------------------------------
// Graph serialization ↔ canvas-plan request
// ---------------------------------------------------------------------------

/** Normalize ReactFlow-ish nodes/edges into CanvasGraphState for canvas-plan. */
export function serializeGraphForPlan(
    nodes: Array<CanvasNode | CanvasPlanGraphNode | Record<string, unknown>>,
    edges: Array<CanvasEdge | CanvasPlanGraphEdge | Record<string, unknown>>
): CanvasGraphState {
    return {
        nodes: (nodes || []).map((n) => {
            const node = n as Record<string, unknown>
            const data = (node.data as Record<string, unknown> | undefined) || {}
            return {
                id: String(node.id ?? data.id ?? ''),
                type: (node.type as string | undefined) ?? (data.nodeType as string | undefined),
                position: (node.position as { x: number; y: number } | undefined) ?? { x: 0, y: 0 },
                data,
            } as CanvasPlanGraphNode
        }),
        edges: (edges || []).map((e, i) => {
            const edge = e as Record<string, unknown>
            return {
                id: (edge.id as string | undefined) ?? `e-${i}`,
                source: String(edge.source ?? ''),
                target: String(edge.target ?? ''),
                sourceHandle: (edge.sourceHandle as string | null | undefined) ?? null,
                targetHandle: (edge.targetHandle as string | null | undefined) ?? null,
            } as CanvasPlanGraphEdge
        }),
    }
}

/** Build a CanvasPlanRequest payload for POST /api/agent/canvas-plan. */
export function buildCanvasPlanRequest(opts: {
    message: string
    nodes?: Array<CanvasNode | CanvasPlanGraphNode | Record<string, unknown>>
    edges?: Array<CanvasEdge | CanvasPlanGraphEdge | Record<string, unknown>>
    graph?: CanvasGraphState
    available_node_types?: string[] | null
    conversation?: Array<{ role: string; content: string }> | ChatMessage[]
}): CanvasPlanRequest {
    const graph =
        opts.graph ??
        serializeGraphForPlan(opts.nodes ?? [], opts.edges ?? [])

    let conversation: CanvasPlanRequest['conversation']
    if (opts.conversation?.length) {
        conversation = opts.conversation.map((turn) => {
            if ('content' in turn && typeof (turn as { content?: string }).content === 'string') {
                const t = turn as { role: string; content: string }
                return { role: t.role, content: t.content }
            }
            const m = turn as ChatMessage
            return {
                role: m.role,
                content: m.content ?? m.message ?? '',
            }
        })
    }

    return {
        message: opts.message,
        graph,
        available_node_types: opts.available_node_types ?? DEFAULT_AVAILABLE_NODE_TYPES,
        ...(conversation ? { conversation } : {}),
    }
}

/** Narrow / guard a canvas-plan response. */
export function isCanvasActionPlan(value: unknown): value is CanvasActionPlan {
    if (!value || typeof value !== 'object') return false
    const v = value as Record<string, unknown>
    return typeof v.assistant_message === 'string' && Array.isArray(v.actions)
}

export function conversationFromMessages(
    messages: ChatMessage[]
): Array<{ role: string; content: string }> {
    return messages.map((m) => ({
        role: m.role,
        content: m.content ?? m.message ?? '',
    }))
}

export function thinkingStepsFromActions(actions: CanvasAction[]): ThinkingStep[] {
    return actions.map((action, index) => ({
        id: `action-${index}`,
        title: action.type,
        status: 'pending',
        actionType: action.type,
        nodeId:
            'node_id' in action && typeof action.node_id === 'string'
                ? action.node_id
                : 'id' in action && typeof (action as { id?: string }).id === 'string'
                  ? (action as { id?: string }).id
                  : undefined,
    }))
}
