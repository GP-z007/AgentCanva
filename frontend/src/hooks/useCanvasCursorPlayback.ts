'use client'

import { useReactFlow } from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { v4 as uuidv4 } from 'uuid'

import {
    CURSOR_OFFSCREEN_PAD,
    createCursorViewportCallbacks,
    getNodeCenterFlow,
    getNodeHandleFlow,
    isScreenPointOffscreen,
    type CursorViewportCallbacks,
} from '@/components/cursor'
import {
    addNodeWithConfig,
    connect,
    deleteNode,
    nodesChange,
    setSelectedNode,
    updateNodeConfigOnly,
    updateNodeTitle,
} from '@/store/flowSlice'
import store, { RootState } from '@/store/store'
import type {
    CanvasAction,
    CanvasActionPlan,
    CanvasPlaybackSpeed,
    VirtualCursorVisualState,
} from '@/types/canvasPlan'
import {
    DEFAULT_CURSOR_VISUAL,
    canvasActionBadgeLabel,
    moveDurationMs,
    stepDelayMs,
} from '@/types/canvasPlan'
import {
    canvasPlanFailedCallout,
    chatCalloutFromError,
    emptyCanvasCallout,
    type ChatInlineCallout,
} from '@/services/api'
import { CanvasPlanUnavailableError, postCanvasPlan } from '@/utils/api'
import { createNode } from '@/utils/nodeFactory'
import { resolveNodeCollisions } from '@/utils/resolveNodeCollisions'

import type { ChatAttachment } from './useChatWorkflowExecution'

function getCanvasWrapper(): HTMLElement | null {
    if (typeof document === 'undefined') return null
    return (
        (document.querySelector('[data-acanva-canvas-root]') as HTMLElement | null) ||
        (document.querySelector('.react-flow')?.parentElement as HTMLElement | null)
    )
}

export type CanvasPlaybackRunResult = {
    kind: 'plan' | 'fallback_run' | 'message_only' | 'error'
    assistantMessage: string
    /** Set when a run_workflow action (or fallback) produced a chat response */
    runResponse?: {
        role: string
        message: string
        runId?: string
        steps?: any[]
        thinking?: string
    } | null
    /** Warm-red inline callout for chat (GEMINI_API_KEY / plan failure / empty canvas). */
    callout?: ChatInlineCallout | null
}

interface UseCanvasCursorPlaybackOptions {
    workflowID?: string
    executeWorkflow: (
        message: string,
        attachments?: ChatAttachment[],
        priorMessages?: Array<{ role: string; message: string }>,
        inputOverride?: Record<string, unknown>
    ) => Promise<{
        role: string
        message: string
        runId?: string
        steps?: any[]
        thinking?: string
    } | null>
    /** Abort status polls from useChatWorkflowExecution (Take Over / Stop / new send). */
    cancelExecution?: () => void
    /**
     * Optional host viewport — defaults to `createCursorViewportCallbacks(reactFlow, …)`.
     * Prefer wiring from ChatCanvas when a custom wrapper ref is available.
     */
    viewport?: CursorViewportCallbacks
}

/** Re-export callout helpers so chat can import from the playback hook if preferred. */
export {
    canvasPlanFailedCallout,
    chatCalloutFromError,
    emptyCanvasCallout,
    missingGeminiKeyCallout,
    genericChatCallout,
    runCancelledCallout,
    type ChatInlineCallout,
    type ChatCalloutKind,
} from '@/services/api'

const sleep = (ms: number, signal?: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
        if (signal?.aborted) {
            reject(new DOMException('Aborted', 'AbortError'))
            return
        }
        if (ms <= 0) {
            resolve()
            return
        }
        const t = setTimeout(resolve, ms)
        const onAbort = () => {
            clearTimeout(t)
            reject(new DOMException('Aborted', 'AbortError'))
        }
        signal?.addEventListener('abort', onAbort, { once: true })
    })

function isAbortError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false
    if (err instanceof DOMException && err.name === 'AbortError') return true
    if (err instanceof Error && err.name === 'AbortError') return true
    // axios CanceledError / ERR_CANCELED from AbortController cleanup
    if ('code' in err && (err as { code?: string }).code === 'ERR_CANCELED') return true
    if ('name' in err && (err as { name?: string }).name === 'CanceledError') return true
    return false
}

function normalizeLookupKey(value: string): string {
    return value.trim().toLowerCase().replace(/[\s_]+/g, '-')
}

/** Match planner aliases like node-1, input_2, llm-3 → 1-based index. */
function plannedSequenceIndex(key: string): number | null {
    const m = key.trim().match(/^(?:node|input|output|llm|agent)[-_ ]?(\d+)$/i)
    if (!m) return null
    const n = Number(m[1])
    return Number.isFinite(n) && n > 0 ? n : null
}

function registerIdAliases(idMap: Map<string, string>, realId: string, ...aliases: Array<string | null | undefined>) {
    for (const alias of aliases) {
        if (typeof alias !== 'string') continue
        const trimmed = alias.trim()
        if (!trimmed) continue
        idMap.set(trimmed, realId)
        idMap.set(normalizeLookupKey(trimmed), realId)
    }
}

function serializeGraph(nodes: any[], edges: any[]) {
    return {
        nodes: nodes.map((n) => ({
            id: n.id,
            type: n.type,
            position: n.position,
            data: {
                title: n.data?.title,
                category: n.data?.category,
            },
        })),
        edges: edges.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            sourceHandle: e.sourceHandle,
            targetHandle: e.targetHandle,
        })),
    }
}

/** Parse dict or JSON-object string (Gemini often returns `*_json` string fields). */
function parseJsonObject(value: unknown): Record<string, unknown> {
    if (!value) return {}
    if (typeof value === 'object' && !Array.isArray(value)) {
        return value as Record<string, unknown>
    }
    if (typeof value === 'string') {
        const text = value.trim()
        if (!text || text === '{}') return {}
        try {
            const parsed = JSON.parse(text)
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
        } catch {
            return {}
        }
    }
    return {}
}

/** Normalize planner config keys to frontend nodeConfig shape. */
function normalizePlannerConfig(config: Record<string, unknown> | undefined): Record<string, unknown> {
    if (!config || typeof config !== 'object') return {}
    const next: Record<string, unknown> = { ...config }
    if (next.system_prompt != null && next.system_message == null) {
        next.system_message = next.system_prompt
        delete next.system_prompt
    }
    if (typeof next.model === 'string') {
        const model = next.model
        delete next.model
        const llmInfo =
            next.llm_info && typeof next.llm_info === 'object'
                ? { ...(next.llm_info as Record<string, unknown>) }
                : {}
        if (!llmInfo.model) llmInfo.model = model
        next.llm_info = llmInfo
    }
    return next
}

/**
 * Coerce a raw plan action into the typed CanvasAction shape.
 * Tolerates backend-normalized objects and flat LLM payloads with `*_json` strings.
 */
function coerceCanvasAction(raw: CanvasAction | Record<string, unknown>): CanvasAction | null {
    if (!raw || typeof raw !== 'object') return null
    const type = (raw as { type?: string }).type
    if (!type || typeof type !== 'string') return null

    const asRec = raw as Record<string, unknown>

    switch (type) {
        case 'add_node': {
            const position =
                asRec.position && typeof asRec.position === 'object'
                    ? (asRec.position as { x: number; y: number })
                    : { x: 180, y: 120 }
            const nodeType = String(asRec.node_type || 'SingleLLMCallNode')
            const config = normalizePlannerConfig(
                parseJsonObject(asRec.config_json ?? asRec.config)
            )
            // Retriever needs a ready vector_index_id — never add a blank one for chat PDFs.
            if (nodeType === 'RetrieverNode') {
                const vid = config?.vector_index_id
                if (typeof vid !== 'string' || !vid.trim()) {
                    console.info(
                        '[canvas-playback] skipping RetrieverNode add without vector_index_id'
                    )
                    return null
                }
            }
            return {
                type: 'add_node',
                id:
                    typeof asRec.id === 'string' && asRec.id.trim()
                        ? asRec.id.trim()
                        : undefined,
                node_id:
                    typeof asRec.node_id === 'string' && asRec.node_id.trim()
                        ? asRec.node_id.trim()
                        : undefined,
                node_type: nodeType,
                label:
                    typeof asRec.label === 'string' && asRec.label
                        ? asRec.label
                        : nodeType,
                position,
                config,
            }
        }
        case 'connect_nodes':
            return {
                type: 'connect_nodes',
                source_id: String(asRec.source_id || ''),
                target_id: String(asRec.target_id || ''),
                source_handle:
                    typeof asRec.source_handle === 'string' && asRec.source_handle
                        ? asRec.source_handle
                        : null,
                target_handle:
                    typeof asRec.target_handle === 'string' && asRec.target_handle
                        ? asRec.target_handle
                        : null,
            }
        case 'update_node':
            return {
                type: 'update_node',
                node_id: String(asRec.node_id || ''),
                label: typeof asRec.label === 'string' && asRec.label ? asRec.label : undefined,
                config_patch: normalizePlannerConfig(
                    parseJsonObject(asRec.config_patch_json ?? asRec.config_patch)
                ),
            }
        case 'move_node': {
            const position =
                asRec.position && typeof asRec.position === 'object'
                    ? (asRec.position as { x: number; y: number })
                    : { x: 0, y: 0 }
            return {
                type: 'move_node',
                node_id: String(asRec.node_id || ''),
                position,
            }
        }
        case 'delete_node':
            return {
                type: 'delete_node',
                node_id: String(asRec.node_id || ''),
            }
        case 'run_workflow':
            return {
                type: 'run_workflow',
                input_payload: parseJsonObject(asRec.input_payload_json ?? asRec.input_payload),
            }
        case 'inspect_node':
            return {
                type: 'inspect_node',
                node_id: String(asRec.node_id || ''),
            }
        default:
            return null
    }
}

/**
 * Drop RetrieverNode adds without vector_index_id and any connect/update/… that
 * reference those planned ids (mirrors backend normalize_canvas_action_plan).
 */
function sanitizePlanActions(actions: CanvasAction[]): CanvasAction[] {
    const droppedIds = new Set<string>()
    const kept: CanvasAction[] = []
    for (const action of actions) {
        if (action.type === 'add_node' && action.node_type === 'RetrieverNode') {
            const vid = action.config?.vector_index_id
            if (typeof vid !== 'string' || !vid.trim()) {
                for (const key of [action.id, action.node_id]) {
                    if (typeof key === 'string' && key.trim()) droppedIds.add(key.trim())
                }
                continue
            }
        }
        kept.push(action)
    }
    if (droppedIds.size === 0) return kept
    return kept.filter((action) => {
        if (action.type === 'connect_nodes') {
            return !droppedIds.has(action.source_id) && !droppedIds.has(action.target_id)
        }
        if (
            action.type === 'update_node' ||
            action.type === 'move_node' ||
            action.type === 'delete_node' ||
            action.type === 'inspect_node'
        ) {
            return !droppedIds.has(action.node_id)
        }
        return true
    })
}

export function useCanvasCursorPlayback({
    workflowID,
    executeWorkflow,
    cancelExecution,
    viewport: viewportProp,
}: UseCanvasCursorPlaybackOptions) {
    const dispatch = useDispatch()
    const reactFlow = useReactFlow()
    const nodes = useSelector((state: RootState) => state.flow.nodes)
    const edges = useSelector((state: RootState) => state.flow.edges)
    const nodeTypes = useSelector((state: RootState) => state.nodeTypes.data)
    const nodeConfigs = useSelector((state: RootState) => state.flow.nodeConfigs)

    const defaultViewport = useMemo(
        () => createCursorViewportCallbacks(reactFlow, getCanvasWrapper),
        [reactFlow]
    )
    const viewport = viewportProp ?? defaultViewport
    const viewportRef = useRef(viewport)

    const nodesRef = useRef(nodes)
    const edgesRef = useRef(edges)
    const nodeTypesRef = useRef(nodeTypes)
    const nodeConfigsRef = useRef(nodeConfigs)
    const speedRef = useRef<CanvasPlaybackSpeed>('1x')
    const abortRef = useRef<AbortController | null>(null)
    const takenOverRef = useRef(false)
    const cancelExecutionRef = useRef(cancelExecution)
    const playbackGenerationRef = useRef(0)

    const [cursor, setCursor] = useState<VirtualCursorVisualState>(DEFAULT_CURSOR_VISUAL)
    const [isPlaying, setIsPlaying] = useState(false)
    const [speed, setSpeedState] = useState<CanvasPlaybackSpeed>('1x')
    const [statusMessage, setStatusMessage] = useState<string | null>(null)
    /** Progressive chat status while planning / playing / running. */
    const [progressStatus, setProgressStatus] = useState<string | null>(null)
    /** Warm-red callout for chat error strip — never leave an infinite spinner. */
    const [callout, setCallout] = useState<ChatInlineCallout | null>(null)
    const addedNodeOrderRef = useRef<string[]>([])

    useEffect(() => {
        cancelExecutionRef.current = cancelExecution
    }, [cancelExecution])

    useEffect(() => {
        viewportRef.current = viewport
    }, [viewport])

    useEffect(() => {
        nodesRef.current = nodes
    }, [nodes])
    useEffect(() => {
        edgesRef.current = edges
    }, [edges])
    useEffect(() => {
        nodeTypesRef.current = nodeTypes
    }, [nodeTypes])
    useEffect(() => {
        nodeConfigsRef.current = nodeConfigs
    }, [nodeConfigs])
    useEffect(() => {
        speedRef.current = speed
    }, [speed])

    /** Redux updates are sync; refs via useEffect lag — critical at instant speed. */
    const syncGraphRefsFromStore = useCallback(() => {
        const flow = store.getState().flow
        nodesRef.current = flow.nodes
        edgesRef.current = flow.edges
        nodeConfigsRef.current = flow.nodeConfigs
    }, [])

    /**
     * Push overlapping neighbors aside after Gemini mutates the graph.
     * Anchor stays fixed; resolved positions commit via a single nodesChange batch.
     */
    const commitResolvedCollisions = useCallback(
        (anchorNodeId: string) => {
            if (!anchorNodeId) return
            syncGraphRefsFromStore()
            const before = nodesRef.current
            const prevById = new Map(before.map((n) => [n.id, n.position]))
            const resolved = resolveNodeCollisions(before, anchorNodeId)
            const changes = resolved
                .filter((node) => {
                    const prev = prevById.get(node.id)
                    return !prev || prev.x !== node.position.x || prev.y !== node.position.y
                })
                .map((node) => ({
                    id: node.id,
                    type: 'position' as const,
                    position: node.position,
                    dragging: false,
                }))
            if (changes.length === 0) return
            dispatch(nodesChange({ changes }))
            syncGraphRefsFromStore()
        },
        [dispatch, syncGraphRefsFromStore]
    )

    const setSpeed = useCallback((next: CanvasPlaybackSpeed) => {
        speedRef.current = next
        setSpeedState(next)
    }, [])

    const haltAutomation = useCallback((mode: 'stop' | 'takeover') => {
        playbackGenerationRef.current += 1
        abortRef.current?.abort()
        abortRef.current = null
        // Cancel GET /api/run/{id}/status/ polls so they cannot fight a new send.
        cancelExecutionRef.current?.()
        viewportRef.current?.cancelFitView?.()
        takenOverRef.current = mode === 'takeover'
        setIsPlaying(false)
        setCursor(DEFAULT_CURSOR_VISUAL)
        setProgressStatus(null)
        setCallout(null)
        if (mode === 'takeover') {
            setStatusMessage('You took over canvas control.')
        } else {
            setStatusMessage(null)
        }
    }, [])

    const stopPlayback = useCallback(() => {
        haltAutomation('stop')
    }, [haltAutomation])

    const takeOver = useCallback(() => {
        haltAutomation('takeover')
    }, [haltAutomation])

    const ensureNodeOnScreen = useCallback(
        async (flowX: number, flowY: number, signal?: AbortSignal) => {
            const vp = viewportRef.current
            const flowPos = { x: flowX, y: flowY }
            const duration = moveDurationMs(speedRef.current)
            try {
                const pane = document.querySelector('.react-flow__viewport')?.parentElement
                const bounds = pane?.getBoundingClientRect()
                const screen = vp?.flowToScreen?.(flowPos)
                if (
                    screen &&
                    bounds &&
                    !isScreenPointOffscreen(screen, bounds, CURSOR_OFFSCREEN_PAD)
                ) {
                    return
                }

                const zoomFloor = Math.max(vp?.getZoom?.() ?? 0.85, 0.85)
                if (vp?.setCenter) {
                    await vp.setCenter(flowX, flowY, {
                        zoom: zoomFloor,
                        duration: duration || undefined,
                    })
                } else {
                    reactFlow.setCenter(flowX, flowY, {
                        zoom: zoomFloor,
                        duration: duration || undefined,
                    })
                }
                await sleep(duration, signal)
            } catch (err) {
                if (!isAbortError(err)) {
                    console.warn('ensureNodeOnScreen failed', err)
                }
            }
        },
        [reactFlow]
    )

    const flowToOverlay = useCallback(
        (flowPos: { x: number; y: number }, _wrapper?: HTMLElement | null): { x: number; y: number } => {
            const fn = viewportRef.current?.flowToOverlay
            if (fn) return fn(flowPos)
            // Fallback if host omitted viewport wiring.
            const screen = reactFlow.flowToScreenPosition(flowPos)
            const rect = (_wrapper ?? getCanvasWrapper())?.getBoundingClientRect()
            if (!rect) return { x: screen.x, y: screen.y }
            return { x: screen.x - rect.left, y: screen.y - rect.top }
        },
        [reactFlow]
    )

    const resolveNode = useCallback((nodeId: string, idMap: Map<string, string>) => {
        const raw = (nodeId || '').trim()
        if (!raw) return null

        const list = nodesRef.current
        const findInList = (key: string) => {
            if (!key) return null
            const norm = normalizeLookupKey(key)
            return (
                list.find((n) => n.id === key) ||
                list.find((n) => n.data?.title === key) ||
                list.find(
                    (n) =>
                        typeof n.data?.title === 'string' &&
                        normalizeLookupKey(n.data.title) === norm
                ) ||
                list.find(
                    (n) =>
                        typeof n.data?.title === 'string' &&
                        (n.data.title.toLowerCase().includes(key.toLowerCase()) ||
                            key.toLowerCase().includes(n.data.title.toLowerCase()))
                ) ||
                null
            )
        }

        // 1) Explicit idMap (planned id / label / title → real uuid)
        const mapped =
            idMap.get(raw) ||
            idMap.get(normalizeLookupKey(raw)) ||
            null
        if (mapped) {
            const hit = findInList(mapped) || list.find((n) => n.id === mapped) || null
            if (hit) return hit
        }

        // 2) Direct / fuzzy match against current graph
        const direct = findInList(raw)
        if (direct) return direct

        // 3) Sequential planner aliases (node-1 → 1st node added this playback)
        const seq = plannedSequenceIndex(raw)
        if (seq != null) {
            const orderedId = addedNodeOrderRef.current[seq - 1]
            if (orderedId) {
                const byOrder = list.find((n) => n.id === orderedId) || null
                if (byOrder) return byOrder
            }
        }

        return null
    }, [])

    const resolveNodeWithRetry = useCallback(
        async (nodeId: string, idMap: Map<string, string>, signal?: AbortSignal) => {
            let hit = resolveNode(nodeId, idMap)
            if (hit) return hit
            // Redux is sync, but React Flow measurements / ref sync can lag one tick.
            syncGraphRefsFromStore()
            hit = resolveNode(nodeId, idMap)
            if (hit) return hit
            await sleep(60, signal)
            syncGraphRefsFromStore()
            hit = resolveNode(nodeId, idMap)
            if (hit) {
                console.info('[canvas-playback] Resolved node after retry:', nodeId, '→', hit.id)
            }
            return hit
        },
        [resolveNode, syncGraphRefsFromStore]
    )

    const moveCursorTo = useCallback(
        async (
            overlayPos: { x: number; y: number },
            actionLabel: string,
            _wrapper: HTMLElement | null,
            signal: AbortSignal,
            opts?: { pulse?: boolean; wire?: VirtualCursorVisualState['connectWire'] }
        ) => {
            setCursor((prev) => ({
                ...prev,
                visible: true,
                x: overlayPos.x,
                y: overlayPos.y,
                actionLabel,
                pulsing: false,
                // Only touch the dashed wire when the caller opts in — preserves
                // connect_nodes preview across intermediate cursor hops.
                connectWire: opts && 'wire' in opts ? (opts.wire ?? null) : prev.connectWire,
            }))
            await sleep(moveDurationMs(speedRef.current), signal)
            if (opts?.pulse) {
                setCursor((prev) => ({ ...prev, pulsing: true }))
                await sleep(220, signal)
                setCursor((prev) => ({ ...prev, pulsing: false }))
            }
        },
        []
    )

    const applyAction = useCallback(
        async (
            action: CanvasAction,
            idMap: Map<string, string>,
            wrapper: HTMLElement | null,
            signal: AbortSignal,
            chatCtx: {
                message: string
                attachments: ChatAttachment[]
                priorMessages: Array<{ role: string; message: string }>
            }
        ): Promise<CanvasPlaybackRunResult['runResponse'] | undefined> => {
            const label = canvasActionBadgeLabel(action)

            switch (action.type) {
                case 'add_node': {
                    // ReactFlow gets a real uuid; planned planner ids map onto it so
                    // connect_nodes source_id/target_id (e.g. "node-1") still resolve.
                    const actualId = uuidv4()
                    const plannedAliases = [action.id, action.node_id].filter(
                        (v): v is string => typeof v === 'string' && v.trim().length > 0
                    )
                    // If Gemini omitted planned ids, synthesize node-N so later connects heal.
                    if (plannedAliases.length === 0) {
                        plannedAliases.push(`node-${addedNodeOrderRef.current.length + 1}`)
                    }
                    const position = action.position || {
                        x: 180 + Math.random() * 80,
                        y: 120 + nodesRef.current.length * 40,
                    }
                    setProgressStatus(`Adding ${action.label || action.node_type}…`)
                    await ensureNodeOnScreen(position.x, position.y, signal)
                    const overlay = flowToOverlay(position, wrapper)
                    await moveCursorTo(overlay, label, wrapper, signal, { pulse: true })

                    const result = createNode(
                        nodeTypesRef.current as any,
                        action.node_type,
                        actualId,
                        position,
                        null,
                        null,
                        action.label || null
                    )
                    if (!result) {
                        console.warn('[canvas-playback] Unknown node type:', action.node_type)
                        setStatusMessage(`Unknown node type: ${action.node_type}`)
                        break
                    }
                    const normalized = normalizePlannerConfig(
                        action.config as Record<string, unknown> | undefined
                    )
                    if (Object.keys(normalized).length > 0) {
                        result.config = { ...result.config, ...normalized }
                    }
                    if (action.label) result.config.title = action.label
                    dispatch(addNodeWithConfig(result))
                    syncGraphRefsFromStore()
                    // Keep Gemini from stacking the new node on existing ones.
                    commitResolvedCollisions(result.node.id)
                    addedNodeOrderRef.current.push(result.node.id)
                    const title = result.node.data?.title
                    registerIdAliases(
                        idMap,
                        result.node.id,
                        ...plannedAliases,
                        action.label,
                        typeof title === 'string' ? title : undefined,
                        action.node_type
                    )
                    // Also map 1-based sequence keys for this add.
                    const seq = addedNodeOrderRef.current.length
                    registerIdAliases(idMap, result.node.id, `node-${seq}`, `Node ${seq}`)
                    await sleep(stepDelayMs(speedRef.current), signal)
                    break
                }
                case 'connect_nodes': {
                    setProgressStatus('Connecting nodes…')
                    let source = await resolveNodeWithRetry(action.source_id, idMap, signal)
                    let target = await resolveNodeWithRetry(action.target_id, idMap, signal)
                    if (!source || !target) {
                        // Self-heal: last-ditch match against newest adds / fuzzy titles.
                        syncGraphRefsFromStore()
                        source = source || resolveNode(action.source_id, idMap)
                        target = target || resolveNode(action.target_id, idMap)
                    }
                    if (!source || !target) {
                        console.warn(
                            '[canvas-playback] connect_nodes miss',
                            {
                                source_id: action.source_id,
                                target_id: action.target_id,
                                idMap: Object.fromEntries(idMap),
                                added: [...addedNodeOrderRef.current],
                                nodes: nodesRef.current.map((n) => ({
                                    id: n.id,
                                    title: n.data?.title,
                                })),
                            }
                        )
                        // Don't dead-end the chat with a hard error — continue the plan.
                        setStatusMessage(null)
                        break
                    }
                    const sourceAim = getNodeHandleFlow(source, 'source')
                    const targetAim = getNodeHandleFlow(target, 'target')
                    await ensureNodeOnScreen(sourceAim.x, sourceAim.y, signal)
                    const from = flowToOverlay(sourceAim, wrapper)
                    const to = flowToOverlay(targetAim, wrapper)
                    // Anchor at source, then stretch dashed wire while traveling to target.
                    await moveCursorTo(from, label, wrapper, signal, { wire: { from, to: from } })
                    await moveCursorTo(to, label, wrapper, signal, {
                        pulse: true,
                        wire: { from, to },
                    })

                    const sourceHandle =
                        action.source_handle || source.data?.title || source.id
                    const targetHandle =
                        action.target_handle || action.source_handle || source.data?.title || source.id

                    dispatch(
                        connect({
                            connection: {
                                source: source.id,
                                target: target.id,
                                sourceHandle,
                                targetHandle,
                            },
                        })
                    )
                    syncGraphRefsFromStore()
                    setCursor((prev) => ({ ...prev, connectWire: null }))
                    await sleep(stepDelayMs(speedRef.current), signal)
                    break
                }
                case 'update_node': {
                    const node = resolveNode(action.node_id, idMap)
                    if (!node) {
                        setStatusMessage(`Could not update — node "${action.node_id}" missing.`)
                        break
                    }
                    const pos = getNodeCenterFlow(node)
                    await ensureNodeOnScreen(pos.x, pos.y, signal)
                    await moveCursorTo(flowToOverlay(pos, wrapper), label, wrapper, signal, { pulse: true })
                    if (action.label) {
                        dispatch(updateNodeTitle({ nodeId: node.id, newTitle: action.label }))
                        idMap.set(action.label, node.id)
                    }
                    if (action.config_patch && Object.keys(action.config_patch).length > 0) {
                        dispatch(
                            updateNodeConfigOnly({
                                id: node.id,
                                data: normalizePlannerConfig(action.config_patch),
                            })
                        )
                    }
                    syncGraphRefsFromStore()
                    // Config/label growth may overlap neighbors — clear any stack.
                    commitResolvedCollisions(node.id)
                    await sleep(stepDelayMs(speedRef.current), signal)
                    break
                }
                case 'move_node': {
                    const node = resolveNode(action.node_id, idMap)
                    if (!node) {
                        setStatusMessage(`Could not move — node "${action.node_id}" missing.`)
                        break
                    }
                    await ensureNodeOnScreen(node.position.x, node.position.y, signal)
                    await moveCursorTo(
                        flowToOverlay(
                            {
                                x: node.position.x + 20,
                                y: node.position.y + 20,
                            },
                            wrapper
                        ),
                        label,
                        wrapper,
                        signal
                    )
                    await ensureNodeOnScreen(action.position.x, action.position.y, signal)
                    await moveCursorTo(
                        flowToOverlay(action.position, wrapper),
                        label,
                        wrapper,
                        signal,
                        { pulse: true }
                    )
                    dispatch(
                        nodesChange({
                            changes: [
                                {
                                    id: node.id,
                                    type: 'position',
                                    position: action.position,
                                    dragging: false,
                                },
                            ],
                        })
                    )
                    syncGraphRefsFromStore()
                    // Moved node is the anchor — push anything it landed on.
                    commitResolvedCollisions(node.id)
                    await sleep(stepDelayMs(speedRef.current), signal)
                    break
                }
                case 'delete_node': {
                    const node = resolveNode(action.node_id, idMap)
                    if (!node) {
                        setStatusMessage(`Could not delete — node "${action.node_id}" missing.`)
                        break
                    }
                    const pos = getNodeCenterFlow(node)
                    await ensureNodeOnScreen(pos.x, pos.y, signal)
                    await moveCursorTo(flowToOverlay(pos, wrapper), label, wrapper, signal, { pulse: true })
                    dispatch(deleteNode({ nodeId: node.id }))
                    syncGraphRefsFromStore()
                    await sleep(stepDelayMs(speedRef.current), signal)
                    break
                }
                case 'inspect_node': {
                    const node = resolveNode(action.node_id, idMap)
                    if (!node) {
                        setStatusMessage(`Could not inspect — node "${action.node_id}" missing.`)
                        break
                    }
                    const pos = getNodeCenterFlow(node)
                    await ensureNodeOnScreen(pos.x, pos.y, signal)
                    await moveCursorTo(flowToOverlay(pos, wrapper), label, wrapper, signal, { pulse: true })
                    dispatch(setSelectedNode({ nodeId: node.id }))
                    await sleep(stepDelayMs(speedRef.current), signal)
                    break
                }
                case 'run_workflow': {
                    setProgressStatus('Running workflow…')
                    syncGraphRefsFromStore()

                    // Self-heal before start_run:
                    // 1) Remove Retrievers with empty vector_index_id (bridge edges around them).
                    // 2) Wire other orphans from this plan to Input (not blank Retrievers).
                    {
                        const storeState = store.getState()
                        const nodes = storeState.flow.nodes
                        const edges = storeState.flow.edges
                        const configs = storeState.flow.nodeConfigs

                        const brokenRetrievers = nodes.filter((n) => {
                            if (n.type !== 'RetrieverNode' || n.parentId) return false
                            const vid = configs[n.id]?.vector_index_id
                            return typeof vid !== 'string' || !vid.trim()
                        })
                        for (const retriever of brokenRetrievers) {
                            const inbound = edges.filter((e) => e.target === retriever.id)
                            const outbound = edges.filter((e) => e.source === retriever.id)
                            for (const inn of inbound) {
                                for (const out of outbound) {
                                    const already = edges.some(
                                        (e) =>
                                            e.source === inn.source &&
                                            e.target === out.target &&
                                            e.id !== inn.id &&
                                            e.id !== out.id
                                    )
                                    if (already) continue
                                    dispatch(
                                        connect({
                                            connection: {
                                                source: inn.source,
                                                target: out.target,
                                                sourceHandle: inn.sourceHandle || undefined,
                                                targetHandle: out.targetHandle || undefined,
                                            },
                                        })
                                    )
                                }
                            }
                            dispatch(deleteNode({ nodeId: retriever.id }))
                            console.info(
                                '[canvas-playback] removed Retriever without vector_index_id',
                                retriever.id
                            )
                        }
                        if (brokenRetrievers.length > 0) {
                            syncGraphRefsFromStore()
                        }

                        const nodesAfter = store.getState().flow.nodes
                        const edgesAfter = store.getState().flow.edges
                        const inputNode =
                            nodesAfter.find((n) => n.type === 'InputNode' && !n.parentId) ||
                            nodesAfter.find((n) => n.type === 'InputNode')
                        if (inputNode) {
                            const hasInbound = new Set(edgesAfter.map((e) => e.target))
                            const recentlyAdded = new Set(addedNodeOrderRef.current)
                            const configsAfter = store.getState().flow.nodeConfigs
                            for (const node of nodesAfter) {
                                if (node.id === inputNode.id || node.parentId) continue
                                if (node.type === 'StaticValueNode' || node.type === 'OutputNode') {
                                    continue
                                }
                                if (hasInbound.has(node.id)) continue
                                if (node.type === 'RetrieverNode') {
                                    const vid = configsAfter[node.id]?.vector_index_id
                                    if (typeof vid !== 'string' || !vid.trim()) continue
                                }
                                const shouldWire =
                                    recentlyAdded.has(node.id) || node.type === 'RetrieverNode'
                                if (!shouldWire) continue
                                const sourceHandle =
                                    (inputNode.data?.title as string) || inputNode.id
                                dispatch(
                                    connect({
                                        connection: {
                                            source: inputNode.id,
                                            target: node.id,
                                            sourceHandle,
                                            targetHandle: sourceHandle,
                                        },
                                    })
                                )
                                hasInbound.add(node.id)
                                console.info(
                                    '[canvas-playback] auto-wired orphan',
                                    node.type,
                                    node.id,
                                    '←',
                                    inputNode.id
                                )
                            }
                            syncGraphRefsFromStore()
                        }
                    }

                    const focusNode = nodesRef.current[0]
                    const focus = focusNode
                        ? getNodeCenterFlow(focusNode)
                        : { x: 200, y: 160 }
                    await ensureNodeOnScreen(focus.x, focus.y, signal)
                    await moveCursorTo(flowToOverlay(focus, wrapper), label, wrapper, signal, {
                        pulse: true,
                    })
                    if (signal.aborted || takenOverRef.current) return undefined
                    const inputOverride =
                        action.input_payload && typeof action.input_payload === 'object'
                            ? action.input_payload
                            : undefined
                    setProgressStatus('Generating response…')
                    const runResponse = await executeWorkflow(
                        chatCtx.message,
                        chatCtx.attachments,
                        chatCtx.priorMessages,
                        inputOverride
                    )
                    if (signal.aborted || takenOverRef.current) return runResponse
                    await sleep(stepDelayMs(speedRef.current), signal)
                    return runResponse
                }
                default:
                    break
            }
            return undefined
        },
        [
            commitResolvedCollisions,
            dispatch,
            ensureNodeOnScreen,
            executeWorkflow,
            flowToOverlay,
            moveCursorTo,
            resolveNode,
            resolveNodeWithRetry,
            syncGraphRefsFromStore,
        ]
    )

    const playPlan = useCallback(
        async (
            plan: CanvasActionPlan,
            chatCtx: {
                message: string
                attachments: ChatAttachment[]
                priorMessages: Array<{ role: string; message: string }>
            }
        ): Promise<CanvasPlaybackRunResult> => {
            const wrapper = getCanvasWrapper()

            abortRef.current?.abort()
            cancelExecutionRef.current?.()
            viewportRef.current?.cancelFitView?.()
            const controller = new AbortController()
            abortRef.current = controller
            const generation = ++playbackGenerationRef.current
            takenOverRef.current = false
            setIsPlaying(true)
            setStatusMessage(null)
            setCallout(null)
            setProgressStatus('Planning canvas actions…')
            addedNodeOrderRef.current = []

            const idMap = new Map<string, string>()
            let lastRun: CanvasPlaybackRunResult['runResponse'] = null

            const settleUi = () => {
                if (playbackGenerationRef.current !== generation) return
                setCursor(DEFAULT_CURSOR_VISUAL)
                setIsPlaying(false)
                setProgressStatus(null)
            }

            try {
                // Start cursor near top-left of canvas
                setCursor({
                    visible: true,
                    x: 64,
                    y: 64,
                    actionLabel: 'Planning',
                    pulsing: false,
                    connectWire: null,
                })

                const coerced: CanvasAction[] = []
                for (const raw of plan.actions || []) {
                    const action = coerceCanvasAction(raw as CanvasAction | Record<string, unknown>)
                    if (!action) {
                        console.warn('Skipping unrecognized canvas action', raw)
                        continue
                    }
                    coerced.push(action)
                }
                const actionsToPlay = sanitizePlanActions(coerced)

                for (const action of actionsToPlay) {
                    if (
                        controller.signal.aborted ||
                        takenOverRef.current ||
                        playbackGenerationRef.current !== generation
                    ) {
                        break
                    }
                    setProgressStatus(`${canvasActionBadgeLabel(action)}…`)
                    const runResp = await applyAction(action, idMap, wrapper, controller.signal, chatCtx)
                    if (playbackGenerationRef.current !== generation) break
                    if (runResp) lastRun = runResp
                }

                if (
                    !controller.signal.aborted &&
                    !takenOverRef.current &&
                    playbackGenerationRef.current === generation
                ) {
                    // Soft settle: coalesced fitView via host viewport callbacks.
                    try {
                        const duration = moveDurationMs(speedRef.current) || undefined
                        const fit = viewportRef.current?.fitView
                        if (fit) {
                            await fit({ padding: 0.2, duration, maxZoom: 1 })
                        } else {
                            reactFlow.fitView({
                                padding: 0.2,
                                duration,
                                maxZoom: 1,
                            })
                        }
                    } catch {
                        /* ignore */
                    }
                }

                settleUi()

                if (takenOverRef.current || playbackGenerationRef.current !== generation) {
                    return {
                        kind: 'message_only',
                        assistantMessage: plan.assistant_message || 'Playback stopped — you have control.',
                        runResponse: lastRun,
                    }
                }

                const hasRun = (plan.actions || []).some((a) => a.type === 'run_workflow')
                if (lastRun) {
                    return {
                        kind: 'plan',
                        assistantMessage: plan.assistant_message || lastRun.message,
                        runResponse: lastRun,
                    }
                }
                if (!hasRun && (plan.actions || []).length === 0) {
                    return {
                        kind: 'message_only',
                        assistantMessage: plan.assistant_message || 'Done.',
                    }
                }
                return {
                    kind: 'plan',
                    assistantMessage: plan.assistant_message || 'Canvas updated.',
                    runResponse: null,
                }
            } catch (err) {
                settleUi()
                if (isAbortError(err) || takenOverRef.current) {
                    return {
                        kind: 'message_only',
                        assistantMessage: plan.assistant_message || 'Playback stopped.',
                        runResponse: lastRun,
                    }
                }
                throw err
            } finally {
                if (abortRef.current === controller) abortRef.current = null
            }
        },
        [applyAction, reactFlow]
    )

    const handleChatSend = useCallback(
        async (
            message: string,
            attachments: ChatAttachment[] = [],
            priorMessages: Array<{ role: string; message: string }> = []
        ): Promise<CanvasPlaybackRunResult> => {
            // New send always cancels prior cursor queue + status polls.
            abortRef.current?.abort()
            abortRef.current = null
            cancelExecutionRef.current?.()
            const sendGeneration = ++playbackGenerationRef.current
            takenOverRef.current = false
            setIsPlaying(false)
            setCursor(DEFAULT_CURSOR_VISUAL)
            setCallout(null)
            setStatusMessage(null)

            const stillActive = () =>
                playbackGenerationRef.current === sendGeneration && !takenOverRef.current

            const availableTypes = Object.values(nodeTypesRef.current || {})
                .flat()
                .map((n: any) => n?.name)
                .filter(Boolean) as string[]

            const conversation = priorMessages
                .filter((m) => m.role === 'user' || m.role === 'assistant')
                .slice(-12)
                .map((m) => ({
                    role: m.role,
                    content: m.message.replace(/\n\n_Attached:[\s\S]*$/, ''),
                }))

            // Empty canvas is OK — Gemini can add_node. Only call out when the
            // plan itself fails (below). Soft-sync graph before planning.
            syncGraphRefsFromStore()

            try {
                setProgressStatus('Connecting to Gemini API…')
                const plan = await postCanvasPlan({
                    message,
                    graph: serializeGraph(nodesRef.current, edgesRef.current),
                    available_node_types: availableTypes,
                    conversation,
                })

                if (!stillActive()) {
                    setProgressStatus(null)
                    return {
                        kind: 'message_only',
                        assistantMessage: 'Playback stopped.',
                    }
                }

                if (!plan.actions?.length) {
                    setProgressStatus(null)
                    // Message-only reply is fine; empty *actions* ≠ empty canvas.
                    // If the canvas is still empty and Gemini had nothing to do, hint gently.
                    if (!nodesRef.current.length && !plan.assistant_message) {
                        const emptyCallout = emptyCanvasCallout()
                        setCallout(emptyCallout)
                        return {
                            kind: 'error',
                            assistantMessage: '',
                            callout: emptyCallout,
                        }
                    }
                    return {
                        kind: 'message_only',
                        assistantMessage: plan.assistant_message || 'No canvas changes needed.',
                    }
                }

                setProgressStatus('Playing canvas actions…')
                return await playPlan(plan, { message, attachments, priorMessages })
            } catch (err) {
                if (isAbortError(err) || !stillActive()) {
                    setProgressStatus(null)
                    return {
                        kind: 'message_only',
                        assistantMessage: 'Playback stopped.',
                    }
                }
                if (err instanceof CanvasPlanUnavailableError) {
                    const planCallout = chatCalloutFromError(err)
                    setCallout(planCallout)
                    setStatusMessage(null)
                    setProgressStatus('Running workflow…')
                    // Soft-fail: run the existing canvas graph so chat still works.
                    try {
                        const runResponse = await executeWorkflow(message, attachments, priorMessages)
                        if (!stillActive()) {
                            setProgressStatus(null)
                            return {
                                kind: 'message_only',
                                assistantMessage: 'Playback stopped.',
                                runResponse,
                                callout: planCallout,
                            }
                        }
                        setProgressStatus(null)
                        return {
                            kind: 'fallback_run',
                            assistantMessage:
                                runResponse?.message ||
                                'Canvas control unavailable — ran the current graph instead.',
                            runResponse,
                            callout: planCallout,
                        }
                    } catch (runErr) {
                        setProgressStatus(null)
                        if (isAbortError(runErr) || !stillActive()) {
                            return {
                                kind: 'message_only',
                                assistantMessage: 'Playback stopped.',
                                callout: planCallout,
                            }
                        }
                        const runMsg =
                            runErr instanceof Error ? runErr.message : 'Fallback run also failed'
                        const combined = canvasPlanFailedCallout(
                            `${planCallout.message} ${runMsg}`.trim()
                        )
                        setCallout(combined)
                        return {
                            kind: 'error',
                            assistantMessage: '',
                            callout: combined,
                        }
                    }
                }
                setProgressStatus(null)
                const errCallout = chatCalloutFromError(err)
                setCallout(errCallout)
                setStatusMessage(null)
                return { kind: 'error', assistantMessage: '', callout: errCallout }
            }
        },
        [executeWorkflow, playPlan, syncGraphRefsFromStore]
    )

    useEffect(() => {
        return () => {
            playbackGenerationRef.current += 1
            abortRef.current?.abort()
            abortRef.current = null
            cancelExecutionRef.current?.()
            viewportRef.current?.cancelFitView?.()
        }
    }, [])

    return {
        cursor,
        isPlaying,
        speed,
        setSpeed,
        statusMessage,
        progressStatus,
        /** Structured warm-red callout for ChatPane. */
        callout,
        /** Warm-red inline error string for chat (`--ac-danger`). */
        calloutError: callout?.message ?? null,
        clearStatusMessage: () => {
            setStatusMessage(null)
            setProgressStatus(null)
            setCallout(null)
        },
        handleChatSend,
        stopPlayback,
        /** Alias for Stop / abort — same as stopPlayback */
        cancel: stopPlayback,
        takeOver,
        moveDurationMs: moveDurationMs(speed),
        workflowID,
    }
}

export type UseCanvasCursorPlaybackReturn = ReturnType<typeof useCanvasCursorPlayback>

/** Alias for callers / docs that refer to “canvas control”. */
export const useCanvasControl = useCanvasCursorPlayback
export type UseCanvasControlReturn = UseCanvasCursorPlaybackReturn
