/**
 * Shared types for POST /api/agent/canvas-plan (Gemini Canvas Control).
 * Kept in sync with backend/acanva/schemas/canvas_plan_schemas.py.
 */

export type CanvasPlaybackSpeed = '1x' | '2x' | 'instant'

/** Matches backend CanvasPosition */
export interface CanvasPlanPosition {
    x: number
    y: number
}

/** Loose ReactFlow node shape (backend accepts Dict[str, Any]) */
export interface CanvasPlanGraphNode {
    id: string
    type?: string
    position?: CanvasPlanPosition
    data?: Record<string, unknown>
    [key: string]: unknown
}

/** Loose ReactFlow edge shape (backend accepts Dict[str, Any]) */
export interface CanvasPlanGraphEdge {
    id?: string
    source: string
    target: string
    sourceHandle?: string | null
    targetHandle?: string | null
    [key: string]: unknown
}

/** Matches backend CanvasGraphState */
export interface CanvasGraphState {
    nodes: CanvasPlanGraphNode[]
    edges: CanvasPlanGraphEdge[]
}

/** Matches backend CanvasPlanRequest */
export interface CanvasPlanRequest {
    message: string
    graph?: CanvasGraphState
    available_node_types?: string[] | null
    /** Optional prior chat turns; forwarded to Gemini for context */
    conversation?: Array<{ role: string; content: string }>
}

/** Matches backend AddNodeAction */
export interface AddNodeCanvasAction {
    type: 'add_node'
    node_type: string
    label: string
    position: CanvasPlanPosition
    config?: Record<string, unknown>
    /** Optional client-side id if the planner invents one for later actions */
    id?: string
    node_id?: string
}

/** Matches backend ConnectNodesAction */
export interface ConnectNodesCanvasAction {
    type: 'connect_nodes'
    source_id: string
    target_id: string
    source_handle?: string | null
    target_handle?: string | null
}

/** Matches backend UpdateNodeAction */
export interface UpdateNodeCanvasAction {
    type: 'update_node'
    node_id: string
    label?: string | null
    config_patch?: Record<string, unknown>
}

/** Matches backend MoveNodeAction */
export interface MoveNodeCanvasAction {
    type: 'move_node'
    node_id: string
    position: CanvasPlanPosition
}

/** Matches backend DeleteNodeAction */
export interface DeleteNodeCanvasAction {
    type: 'delete_node'
    node_id: string
}

/** Matches backend RunWorkflowAction */
export interface RunWorkflowCanvasAction {
    type: 'run_workflow'
    input_payload?: Record<string, unknown>
}

/** Matches backend InspectNodeAction */
export interface InspectNodeCanvasAction {
    type: 'inspect_node'
    node_id: string
}

export type CanvasAction =
    | AddNodeCanvasAction
    | ConnectNodesCanvasAction
    | UpdateNodeCanvasAction
    | MoveNodeCanvasAction
    | DeleteNodeCanvasAction
    | RunWorkflowCanvasAction
    | InspectNodeCanvasAction

export type CanvasActionKind = CanvasAction['type']

/** Matches backend CanvasActionPlan */
export interface CanvasActionPlan {
    assistant_message: string
    actions: CanvasAction[]
}

/** Mirrors backend DEFAULT_AVAILABLE_NODE_TYPES */
export const DEFAULT_AVAILABLE_NODE_TYPES: string[] = [
    'InputNode',
    'OutputNode',
    'SingleLLMCallNode',
    'AgentNode',
    'PythonFuncNode',
    'RouterNode',
    'CoalesceNode',
    'MergeNode',
    'StaticValueNode',
    'RetrieverNode',
    'BestOfNNode',
]

export interface VirtualCursorWire {
    from: CanvasPlanPosition
    to: CanvasPlanPosition
}

export interface VirtualCursorVisualState {
    visible: boolean
    /** Position relative to the canvas wrapper (CSS px) */
    x: number
    y: number
    actionLabel: string
    pulsing: boolean
    connectWire: VirtualCursorWire | null
}

export const DEFAULT_CURSOR_VISUAL: VirtualCursorVisualState = {
    visible: false,
    x: 48,
    y: 48,
    actionLabel: 'idle',
    pulsing: false,
    connectWire: null,
}

/** Human label shown in the Gemini · {action} badge */
export function canvasActionBadgeLabel(action: CanvasAction | string): string {
    const kind = typeof action === 'string' ? action : action.type
    switch (kind) {
        case 'add_node':
            return 'Add node'
        case 'connect_nodes':
            return 'Connect'
        case 'update_node':
            return 'Update'
        case 'move_node':
            return 'Move'
        case 'delete_node':
            return 'Delete'
        case 'run_workflow':
            return 'Run'
        case 'inspect_node':
            return 'Inspect'
        default:
            return kind
    }
}

export function stepDelayMs(speed: CanvasPlaybackSpeed, baseMs = 550): number {
    if (speed === 'instant') return 0
    if (speed === '2x') return Math.round(baseMs / 2)
    return baseMs
}

export function moveDurationMs(speed: CanvasPlaybackSpeed, baseMs = 480): number {
    if (speed === 'instant') return 0
    if (speed === '2x') return Math.round(baseMs / 2)
    return baseMs
}
