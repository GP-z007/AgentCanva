import { Alert, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from '@heroui/react'
import { Icon } from '@iconify/react'
import {
    Background,
    BackgroundVariant,
    Connection,
    ConnectionMode,
    Edge,
    EdgeTypes,
    Node,
    NodeChange,
    Panel,
    ReactFlow,
    ReactFlowInstance,
    ReactFlowProvider,
    SelectionMode,
    applyNodeChanges,
    getNodesBounds,
    getViewportForBounds,
    useReactFlow,
    type FinalConnectionState,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { toPng } from 'html-to-image'
import { throttle } from 'lodash'
import isEqual from 'lodash/isEqual'
import React, { MouseEvent as ReactMouseEvent, useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'

import { FlowWorkflowNodeType } from '@/store/nodeTypesSlice'
import { AlertState } from '@/types/alert'
import type { CanvasNode, CanvasEdge } from '@/types/agentcanva'
import { FlowWorkflowEdge, FlowWorkflowNode } from '@/types/api_types/nodeTypeSchemas'
import { WorkflowCreateRequest } from '@/types/api_types/workflowSchemas'
import {
    formatConnectionErrorMessage,
    validateConnection,
} from '@/utils/connectionValidation'
import { getLayoutedNodes } from '@/utils/nodeLayoutUtils'
import { isPaletteNodeVisible } from '@/utils/nodePaletteFilter'
import { resolveNodeCollisions } from '@/utils/resolveNodeCollisions'

import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts'
import { useSaveWorkflow } from '../../hooks/useSaveWorkflow'
import { deleteNode, initializeFlow, setNodes, setSelectedEdgeId, setSelectedNode } from '../../store/flowSlice'
import { useModeStore } from '../../store/modeStore'
import { setNodePanelExpanded } from '../../store/panelSlice'
import { RootState } from '../../store/store'
import { useAgentStore } from '../../store/useAgentStore'
import {
    insertNodeBetweenNodes,
    useAdjustGroupNodesZIndex,
    useFlowEventHandlers,
    useNodeTypes,
    useNodesWithMode,
    useStyledEdges,
} from '../../utils/flowUtils'
import useCopyPaste from '../../utils/useCopyPaste'
import HelperLinesRenderer from '../HelperLines'
import LoadingSpinner from '../LoadingSpinner'
import { onNodeDragOverGroupNode, onNodeDragStopOverGroupNode } from '../nodes/loops/groupNodeUtils'
import NodeSidebar from '../nodes/nodeSidebar/NodeSidebar'
import { CANVAS_FIT_VIEW_OPTS } from './canvasFit'
import CanvasToolbar from './CanvasToolbar'
import CustomEdge from './Edge'
import Operator from './footer/Operator'
import warmStyles from './canvasWarm.module.css'

// Create a context for the alert function
export const AlertContext = React.createContext<{
    showAlert: (message: string, color: AlertState['color']) => void
}>({
    showAlert: () => {},
})

const OVERLAP_EPS = 28
const SEED_COL_GAP = 280
const SEED_ROW_GAP = 160

/** True when ≥2 nodes share nearly the same coordinates (or all sit at origin). */
function nodesHaveSignificantOverlap(nodes: FlowWorkflowNode[]): boolean {
    if (nodes.length < 2) return false
    const allNearOrigin = nodes.every((n) => {
        const x = n.position?.x ?? 0
        const y = n.position?.y ?? 0
        return Math.abs(x) < OVERLAP_EPS && Math.abs(y) < OVERLAP_EPS
    })
    if (allNearOrigin) return true
    for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i].position
        for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j].position
            if (
                Math.abs((a?.x ?? 0) - (b?.x ?? 0)) < OVERLAP_EPS &&
                Math.abs((a?.y ?? 0) - (b?.y ?? 0)) < OVERLAP_EPS
            ) {
                return true
            }
        }
    }
    return false
}

/** True when any node position (x/y) differs between two arrays (same order/ids). */
function nodePositionsChanged(before: FlowWorkflowNode[], after: FlowWorkflowNode[]): boolean {
    if (before.length !== after.length) return true
    for (let i = 0; i < before.length; i++) {
        const a = before[i]?.position
        const b = after[i]?.position
        if ((a?.x ?? 0) !== (b?.x ?? 0) || (a?.y ?? 0) !== (b?.y ?? 0)) return true
        if (before[i]?.id !== after[i]?.id) return true
    }
    return false
}

/**
 * Redux/Immer freezes store nodes. `applyNodeChanges` mutates width/height/measured
 * in place — clone enough nested fields so dimension updates don't throw.
 */
function toMutableFlowNodes(nodes: FlowWorkflowNode[]): FlowWorkflowNode[] {
    return nodes.map((node) => ({
        ...node,
        position: { ...node.position },
        measured: node.measured ? { ...node.measured } : undefined,
        data: node.data ? { ...node.data } : node.data,
    }))
}

/** Fan out stacked seed positions without a full dagre re-layout. */
function spreadOverlappingSeedPositions(nodes: FlowWorkflowNode[]): FlowWorkflowNode[] {
    const used = new Map<string, number>()
    return nodes.map((node, index) => {
        let x = Number.isFinite(node.position?.x) ? node.position.x : NaN
        let y = Number.isFinite(node.position?.y) ? node.position.y : NaN
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return {
                ...node,
                position: { x: 40 + index * SEED_COL_GAP, y: 160 },
            }
        }
        const key = `${Math.round(x / OVERLAP_EPS)}:${Math.round(y / OVERLAP_EPS)}`
        const count = used.get(key) ?? 0
        used.set(key, count + 1)
        if (count === 0) return node
        return {
            ...node,
            position: {
                x: x + count * SEED_COL_GAP,
                y: y + Math.floor(count / 4) * SEED_ROW_GAP,
            },
        }
    })
}

interface EditorCanvasProps {
    workflowData?: WorkflowCreateRequest
    workflowID?: string
    onDownloadImageInit?: (handler: () => void) => void
    extraPanelButtons?: React.ReactNode
    renderNodeSidebarExternally?: boolean
    /** When true, skip nested ReactFlowProvider (parent already provides one). */
    embedded?: boolean
    /** Autonomous cursor overlay + control strip (ChatCanvas / workspace). */
    cursorOverlay?: React.ReactNode
    /**
     * Run the live graph (wired by ChatCanvas / Phase 2).
     * When omitted, toolbar Run stays disabled.
     */
    onRun?: () => void
    /** Disable Run while playback / execution is active. */
    runDisabled?: boolean
    /**
     * Phase 2 optional controlled graph snapshot (read-only hint).
     * Live editing still goes through Redux while ChatCanvas depends on it.
     */
    graphNodes?: CanvasNode[]
    graphEdges?: CanvasEdge[]
    /**
     * Parent (ChatCanvas) registers a stable fitView callback to invoke after
     * chat/canvas panel width changes (resize, expand, collapse).
     */
    onRegisterFitView?: (fitView: () => void) => void
    /**
     * Increment to request an animated fitView (e.g. after split-pane transition).
     * Ignored when 0 / undefined.
     */
    fitViewNonce?: number
}

interface HelperLines {
    horizontal: number | null
    vertical: number | null
}

interface CategoryGroup {
    nodes: FlowWorkflowNodeType[]
    logo?: string
    color?: string
    acronym?: string
}

interface GroupedNodes {
    [subcategory: string]: CategoryGroup
}

const edgeTypes: EdgeTypes = {
    custom: CustomEdge,
}

const groupNodesBySubcategory = (nodes: FlowWorkflowNodeType[]): GroupedNodes => {
    return nodes.reduce((acc: GroupedNodes, node) => {
        const subcategory = node.category || 'Other'

        if (!acc[subcategory]) {
            acc[subcategory] = {
                nodes: [],
                logo: node.logo,
                color: node.visual_tag?.color,
                acronym: node.visual_tag?.acronym,
            }
        }
        acc[subcategory].nodes.push(node)
        return acc
    }, {})
}

// Create a wrapper component that includes ReactFlow logic
const EditorCanvasContent: React.FC<EditorCanvasProps> = ({
    workflowData,
    workflowID,
    onDownloadImageInit,
    extraPanelButtons,
    renderNodeSidebarExternally = false,
    cursorOverlay,
    onRun,
    runDisabled = false,
    onRegisterFitView,
    fitViewNonce,
}) => {
    const dispatch = useDispatch()
    const projectName = useSelector((state: RootState) => state.flow.projectName)
    const flowContainerRef = useRef<HTMLDivElement>(null)
    const reactFlowInstanceRef = useRef<ReactFlowInstance | null>(null)
    const didInitialFitRef = useRef(false)
    const didUntangleRef = useRef(false)
    const resizeFitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const nodesRef = useRef<FlowWorkflowNode[]>([])
    const isNodeDraggingRef = useRef(false)
    const nodeResizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const pendingResizeNodeIdsRef = useRef<Set<string>>(new Set())
    const pendingResizeSizesRef = useRef<Map<string, { width: number; height: number }>>(new Map())

    // Add local alert state
    const [alert, setAlert] = useState<AlertState>({
        message: '',
        color: 'default',
        isVisible: false,
    })

    // Use a ref to store the timeout ID
    const alertTimeoutRef = useRef<NodeJS.Timeout | null>(null)
    const connectionErrorTimeoutRef = useRef<NodeJS.Timeout | null>(null)
    const lastInvalidConnectionRef = useRef<string | null>(null)
    /** Skip collision / ResizeObserver pushes while a wire drag is active (avoids layout storms). */
    const connectionDragActiveRef = useRef(false)
    const [connectionError, setConnectionError] = useState<string | null>(null)

    // Create a showAlert function with improved timeout handling
    const showAlert = useCallback((message: string, color: AlertState['color']) => {
        // Clear any existing timeout to prevent race conditions
        if (alertTimeoutRef.current) {
            clearTimeout(alertTimeoutRef.current)
            alertTimeoutRef.current = null
        }

        // Show the alert
        setAlert({ message, color, isVisible: true })

        // Set a new timeout and store its ID in the ref
        alertTimeoutRef.current = setTimeout(() => {
            setAlert((prev) => ({ ...prev, isVisible: false }))
            alertTimeoutRef.current = null
        }, 3000)
    }, [])

    /** Primary feedback = Agent Chat notice; banner is optional/secondary. */
    const reportInvalidConnection = useCallback((message: string) => {
        const text = message.trim()
        if (!text) return
        try {
            useAgentStore.getState().appendChatNotice(text)
        } catch {
            // Never throw from connect UX — store append is best-effort.
        }
        if (connectionErrorTimeoutRef.current) {
            clearTimeout(connectionErrorTimeoutRef.current)
            connectionErrorTimeoutRef.current = null
        }
        // Secondary: short quiet banner above minimap (no layout shift of React Flow).
        setConnectionError(text)
        connectionErrorTimeoutRef.current = setTimeout(() => {
            setConnectionError(null)
            connectionErrorTimeoutRef.current = null
        }, 3200)
    }, [])

    // Clean up the timeout when the component unmounts
    useEffect(() => {
        return () => {
            if (alertTimeoutRef.current) {
                clearTimeout(alertTimeoutRef.current)
            }
            if (connectionErrorTimeoutRef.current) {
                clearTimeout(connectionErrorTimeoutRef.current)
            }
        }
    }, [])

    const nodeTypesConfig = useSelector((state: RootState) => state.nodeTypes.data)

    const { nodeTypes, isLoading } = useNodeTypes({
        nodeTypesConfig,
        readOnly: false,
        includeCoalesceNode: true,
    })

    useEffect(() => {
        // Wait until node type schemas are loaded — createNode returns null for every
        // node when nodeTypesConfig is still {} (race / API soft-fail), which used to crash.
        const nodeTypesReady =
            !!nodeTypesConfig && Object.keys(nodeTypesConfig).some((cat) => (nodeTypesConfig[cat]?.length ?? 0) > 0)
        if (workflowData && nodeTypesReady) {
            dispatch(
                initializeFlow({
                    nodeTypes: nodeTypesConfig,
                    definition: workflowData.definition,
                    workflowID: workflowID,
                    name: workflowData.name,
                })
            )
        }
    }, [dispatch, workflowData, workflowID, nodeTypesConfig])

    const nodes = useSelector((state: RootState) => state.flow.nodes, isEqual)
    const edges = useSelector((state: RootState) => state.flow.edges, isEqual)
    const nodeConfigs = useSelector((state: RootState) => state.flow.nodeConfigs, isEqual)
    const selectedNodeID = useSelector((state: RootState) => state.flow.selectedNode)
    const selectedEdgeId = useSelector((state: RootState) => state.flow.selectedEdgeId)

    nodesRef.current = nodes as FlowWorkflowNode[]

    const saveWorkflow = useSaveWorkflow()

    useEffect(() => {
        if (nodes.length > 0 || edges.length > 0 || Object.keys(nodeConfigs).length > 0) {
            saveWorkflow()
        }
    }, [nodes, edges, nodeConfigs, saveWorkflow])

    const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null)
    const [helperLines, setHelperLines] = useState<HelperLines>({
        horizontal: null,
        vertical: null,
    })
    const [hoveredNode, setHoveredNode] = useState<string | null>(null)
    const [hoveredEdge, setHoveredEdge] = useState<string | null>(null)
    const [isPopoverContentVisible, setPopoverContentVisible] = useState(false)
    const [selectedEdge, setSelectedEdge] = useState<{
        sourceNode: FlowWorkflowNode
        targetNode: FlowWorkflowNode
        edgeId: string
    } | null>(null)
    const [popoverPosition, setPopoverPosition] = useState<{
        x: number
        y: number
    }>({ x: 0, y: 0 })
    const [expandedIntegrations, setExpandedIntegrations] = useState<Set<string>>(new Set())
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
        new Set(['AI', 'Code Execution', 'Logic', 'Experimental', 'Integrations'])
    )

    const showHelperLines = false

    const mode = useModeStore((state) => state.mode)

    const { getIntersectingNodes, getNodes, updateNode, getViewport } = useReactFlow()

    const handlePopoverOpen = useCallback(
        ({
            sourceNode,
            targetNode,
            edgeId,
        }: {
            sourceNode: FlowWorkflowNode
            targetNode: FlowWorkflowNode
            edgeId: string
        }) => {
            if (!reactFlowInstance) return

            const centerX = (sourceNode.position.x + targetNode.position.x) / 2
            const centerY = (sourceNode.position.y + targetNode.position.y) / 2

            const screenPos = reactFlowInstance.flowToScreenPosition({
                x: centerX,
                y: centerY,
            })

            setPopoverPosition({
                x: screenPos.x,
                y: screenPos.y,
            })
            setSelectedEdge({ sourceNode, targetNode, edgeId })
            setPopoverContentVisible(true)
        },
        [reactFlowInstance]
    )

    const {
        onNodesChange,
        onEdgesChange,
        onConnect: onConnectBase,
        onNodeDragStop: onNodeDragStopThrottled,
    } = useFlowEventHandlers({
        dispatch,
        nodes,
        setHelperLines,
    })

    const isValidConnection = useCallback(
        (connection: Connection | Edge) => {
            connectionDragActiveRef.current = true
            const result = validateConnection(connection as Connection, nodes, edges)
            // Ref only — never setState here (React Flow calls this continuously while dragging).
            if (!result.valid) {
                lastInvalidConnectionRef.current = formatConnectionErrorMessage(result)
            } else {
                lastInvalidConnectionRef.current = null
            }
            return result.valid
        },
        [nodes, edges]
    )

    const onConnectStart = useCallback(() => {
        connectionDragActiveRef.current = true
    }, [])

    const onConnect = useCallback(
        (connection: Connection) => {
            connectionDragActiveRef.current = false
            const result = validateConnection(connection, nodes, edges)
            if (!result.valid) {
                reportInvalidConnection(formatConnectionErrorMessage(result))
                lastInvalidConnectionRef.current = null
                return
            }
            lastInvalidConnectionRef.current = null
            onConnectBase(connection)
        },
        [onConnectBase, nodes, edges, reportInvalidConnection]
    )

    const onConnectEnd = useCallback(
        (event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
            connectionDragActiveRef.current = false
            // Only surface feedback when the drag ended over a node/handle but didn't connect
            const targetEl =
                'target' in event && event.target instanceof Element
                    ? event.target
                    : null
            const droppedOnGraphTarget =
                !!targetEl?.closest('.react-flow__node') ||
                !!targetEl?.closest('.react-flow__handle') ||
                !!connectionState?.toNode

            if (droppedOnGraphTarget && lastInvalidConnectionRef.current) {
                reportInvalidConnection(lastInvalidConnectionRef.current)
            } else if (droppedOnGraphTarget && connectionState && !connectionState.isValid) {
                const partial: Connection = {
                    source: connectionState.fromNode?.id ?? null,
                    target: connectionState.toNode?.id ?? null,
                    sourceHandle: connectionState.fromHandle?.id ?? null,
                    targetHandle: connectionState.toHandle?.id ?? null,
                }
                const fromType = connectionState.fromHandle?.type
                const toType = connectionState.toHandle?.type
                const result = validateConnection(partial, nodes, edges, {
                    sourceHandleType:
                        fromType === 'source' || fromType === 'target' ? fromType : null,
                    targetHandleType:
                        toType === 'source' || toType === 'target' ? toType : null,
                })
                if (!result.valid) {
                    reportInvalidConnection(formatConnectionErrorMessage(result))
                }
            }
            lastInvalidConnectionRef.current = null
        },
        [nodes, edges, reportInvalidConnection]
    )

    /** Push neighbors aside when a node grows; no-op if nothing moved or while dragging. */
    const commitResolvedPositions = useCallback(
        (sourceNodes: FlowWorkflowNode[], anchorNodeIds: string[]) => {
            if (anchorNodeIds.length === 0) return
            if (isNodeDraggingRef.current || sourceNodes.some((n) => n.dragging)) return
            // Connection drags temporarily add/remove handles → size churn. Resolving
            // collisions mid-wire caused node jumps, NaN-ish thrash, and chat pane reflow.
            if (connectionDragActiveRef.current) return

            let current = sourceNodes
            let changed = false
            for (const anchorId of anchorNodeIds) {
                if (!current.some((n) => n.id === anchorId)) continue
                const resolved = resolveNodeCollisions(current, anchorId) as FlowWorkflowNode[]
                if (nodePositionsChanged(current, resolved)) {
                    current = resolved
                    changed = true
                }
            }
            // Avoid fitView / Redux loops: only dispatch when positions actually change.
            if (changed) {
                dispatch(setNodes({ nodes: current }))
            }
        },
        [dispatch]
    )

    const onNodesChangeWithCollision = useCallback(
        (changes: NodeChange[]) => {
            onNodesChange(changes)

            const dimensionIds = changes
                .filter((c): c is NodeChange & { type: 'dimensions'; id: string } => c.type === 'dimensions')
                .map((c) => c.id)
            if (dimensionIds.length === 0) return

            // Don't fight an active user drag.
            if (
                isNodeDraggingRef.current ||
                nodes.some((n) => n.dragging) ||
                changes.some((c) => c.type === 'position' && 'dragging' in c && Boolean(c.dragging))
            ) {
                return
            }

            const nextNodes = applyNodeChanges(changes, toMutableFlowNodes(nodes as FlowWorkflowNode[])) as FlowWorkflowNode[]
            commitResolvedPositions(nextNodes, dimensionIds)
        },
        [onNodesChange, nodes, commitResolvedPositions]
    )

    // Fallback: custom nodes sometimes resize without emitting `dimensions` changes.
    useEffect(() => {
        const el = flowContainerRef.current
        if (!el || !reactFlowInstance) return

        const flushResizeCollisions = () => {
            nodeResizeTimerRef.current = null
            const ids = [...pendingResizeNodeIdsRef.current]
            const sizes = new Map(pendingResizeSizesRef.current)
            pendingResizeNodeIdsRef.current.clear()
            pendingResizeSizesRef.current.clear()
            if (ids.length === 0) return
            if (isNodeDraggingRef.current) return
            if (connectionDragActiveRef.current) return

            const current = nodesRef.current
            if (current.some((n) => n.dragging)) return

            const withMeasured = current.map((node) => {
                const size = sizes.get(node.id)
                if (!size || size.width < 1 || size.height < 1) return node
                const prevW = node.measured?.width ?? node.width
                const prevH = node.measured?.height ?? node.height
                if (prevW === size.width && prevH === size.height) return node
                return {
                    ...node,
                    measured: { width: size.width, height: size.height },
                    width: size.width,
                    height: size.height,
                }
            }) as FlowWorkflowNode[]

            commitResolvedPositions(withMeasured, ids)
        }

        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const target = entry.target as HTMLElement
                // Prefer React Flow's data-id; fall back to node wrapper id.
                const id =
                    target.getAttribute('data-id') ||
                    target.getAttribute('data-testid')?.replace(/^rf__node-/, '') ||
                    ''
                if (!id) continue
                // Ignore the pane itself / non-node chrome.
                if (!target.classList.contains('react-flow__node')) continue
                pendingResizeNodeIdsRef.current.add(id)
                pendingResizeSizesRef.current.set(id, {
                    width: entry.contentRect.width,
                    height: entry.contentRect.height,
                })
            }
            if (pendingResizeNodeIdsRef.current.size === 0) return
            if (nodeResizeTimerRef.current) clearTimeout(nodeResizeTimerRef.current)
            nodeResizeTimerRef.current = setTimeout(flushResizeCollisions, 60)
        })

        const observed = new Set<Element>()
        const observeNodeEls = () => {
            el.querySelectorAll('.react-flow__node').forEach((nodeEl) => {
                if (observed.has(nodeEl)) return
                observed.add(nodeEl)
                ro.observe(nodeEl)
            })
        }

        observeNodeEls()
        // New nodes mount asynchronously; re-scan on a short interval while canvas is alive.
        const scanTimer = setInterval(observeNodeEls, 500)

        return () => {
            clearInterval(scanTimer)
            ro.disconnect()
            if (nodeResizeTimerRef.current) clearTimeout(nodeResizeTimerRef.current)
        }
    }, [reactFlowInstance, commitResolvedPositions, nodes.length])

    const styledEdges = useStyledEdges({
        edges,
        hoveredNode,
        hoveredEdge,
        selectedEdgeId,
        handlePopoverOpen,
    })

    const nodesWithMode = useNodesWithMode({
        nodes,
        mode: mode as 'pointer' | 'hand',
    })

    const nodesWithAdjustedZIndex = useAdjustGroupNodesZIndex({ nodes: nodesWithMode })

    const onEdgeMouseEnter = useCallback(
        (_: React.MouseEvent, edge: Edge) => {
            setHoveredEdge(edge.id)
        },
        [setHoveredEdge]
    )

    const onEdgeMouseLeave = useCallback(() => {
        setHoveredEdge(null)
    }, [setHoveredEdge])

    const onInit = useCallback((instance: ReactFlowInstance) => {
        // Store only — do NOT fitView here. onInit often fires before async
        // initializeFlow lands nodes, which caused empty→loaded viewport jitter.
        reactFlowInstanceRef.current = instance
        setReactFlowInstance(instance)
    }, [])

    const runFitView = useCallback((duration = 0) => {
        const instance = reactFlowInstanceRef.current
        if (!instance || instance.getNodes().length === 0) return
        instance.fitView({ ...CANVAS_FIT_VIEW_OPTS, duration })
    }, [])

    // Expose fitView to ChatCanvas (panel width / expand / collapse).
    useEffect(() => {
        if (!onRegisterFitView) return
        onRegisterFitView(() => {
            requestAnimationFrame(() => runFitView(200))
        })
    }, [onRegisterFitView, runFitView])

    // Explicit parent-driven fit (nonce bumped after split transitions).
    useEffect(() => {
        if (fitViewNonce == null || fitViewNonce === 0) return
        const t = setTimeout(() => runFitView(200), 40)
        return () => clearTimeout(t)
    }, [fitViewNonce, runFitView])

    // Reset fit/untangle guards when switching workflows.
    useEffect(() => {
        didInitialFitRef.current = false
        didUntangleRef.current = false
    }, [workflowID])

    // Untangle stacked seeds, then fit once after nodes are measured.
    useEffect(() => {
        if (!reactFlowInstance || nodes.length === 0) return

        if (!didUntangleRef.current) {
            didUntangleRef.current = true
            if (nodesHaveSignificantOverlap(nodes as FlowWorkflowNode[])) {
                dispatch(
                    setNodes({
                        nodes: spreadOverlappingSeedPositions(nodes as FlowWorkflowNode[]),
                    })
                )
                // Wait for the next render with updated positions before fitting.
                return
            }
        }

        if (didInitialFitRef.current) return
        didInitialFitRef.current = true

        let raf2 = 0
        const raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => {
                // Instant fit after load — animated fit fights pane resize / second pass.
                runFitView(0)
            })
        })
        return () => {
            cancelAnimationFrame(raf1)
            if (raf2) cancelAnimationFrame(raf2)
        }
    }, [reactFlowInstance, nodes, workflowID, dispatch, runFitView])

    // Re-fit when the canvas pane width/height changes (chat split drag, expand).
    useEffect(() => {
        const el = flowContainerRef.current
        if (!el || !reactFlowInstance) return

        let lastW = 0
        let lastH = 0
        const ro = new ResizeObserver((entries) => {
            const entry = entries[0]
            if (!entry) return
            const { width, height } = entry.contentRect
            if (width < 48 || height < 48) return
            if (Math.abs(width - lastW) < 2 && Math.abs(height - lastH) < 2) return
            lastW = width
            lastH = height
            if (!didInitialFitRef.current) return
            if (resizeFitTimerRef.current) clearTimeout(resizeFitTimerRef.current)
            resizeFitTimerRef.current = setTimeout(() => runFitView(180), 140)
        })
        ro.observe(el)
        return () => {
            ro.disconnect()
            if (resizeFitTimerRef.current) clearTimeout(resizeFitTimerRef.current)
        }
    }, [reactFlowInstance, runFitView])

    const onNodeClick = useCallback(
        (_: React.MouseEvent, node: FlowWorkflowNode) => {
            dispatch(setSelectedNode({ nodeId: node.id }))
        },
        [dispatch]
    )

    const onEdgeClick = useCallback(
        (_event: React.MouseEvent, edge: Edge) => {
            dispatch(setSelectedEdgeId({ edgeId: edge.id }))
        },
        [dispatch]
    )

    const onPaneClick = useCallback(() => {
        if (selectedNodeID) {
            dispatch(setSelectedNode({ nodeId: null }))
        }
        if (selectedEdgeId) {
            dispatch(setSelectedEdgeId({ edgeId: null }))
        }
        dispatch(setNodePanelExpanded(false))
    }, [dispatch, selectedNodeID, selectedEdgeId])

    const onNodesDelete = useCallback(
        (deletedNodes: FlowWorkflowNode[]) => {
            deletedNodes.forEach((node) => {
                dispatch(deleteNode({ nodeId: node.id }))

                if (selectedNodeID === node.id) {
                    dispatch(setSelectedNode({ nodeId: null }))
                }
            })
        },
        [dispatch, selectedNodeID]
    )

    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            const target = event.target as HTMLElement
            const tagName = target.tagName.toLowerCase()
            if (target.isContentEditable || tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
                return
            }

            // Get the node panel state
            const nodePanelElement = document.querySelector('[data-node-panel]')
            const isNodePanelExpanded = nodePanelElement?.getAttribute('data-expanded') === 'true'
            const isNodePanelFocused = nodePanelElement?.contains(document.activeElement)

            // Only handle delete/backspace regardless of panel state
            if (event.key === 'Delete' || event.key === 'Backspace') {
                const selectedNodes = nodes.filter((node) => node.selected)
                if (selectedNodes.length > 0) {
                    onNodesDelete(selectedNodes)
                }
                return
            }

            // Don't handle arrow keys if node panel is expanded and focused
            if (isNodePanelExpanded && isNodePanelFocused) {
                return
            }

            // Pan amount per keypress (adjust this value to control pan speed)
            const BASE_PAN_AMOUNT = 15
            const PAN_AMOUNT = event.shiftKey ? BASE_PAN_AMOUNT * 3 : BASE_PAN_AMOUNT

            if (reactFlowInstance) {
                const { x, y, zoom } = reactFlowInstance.getViewport()

                switch (event.key) {
                    case 'ArrowLeft':
                        reactFlowInstance.setViewport({ x: x + PAN_AMOUNT, y, zoom })
                        break
                    case 'ArrowRight':
                        reactFlowInstance.setViewport({ x: x - PAN_AMOUNT, y, zoom })
                        break
                    case 'ArrowUp':
                        reactFlowInstance.setViewport({ x, y: y + PAN_AMOUNT, zoom })
                        break
                    case 'ArrowDown':
                        reactFlowInstance.setViewport({ x, y: y - PAN_AMOUNT, zoom })
                        break
                }
            }
        },
        [nodes, onNodesDelete, reactFlowInstance]
    )

    const handleLayout = useCallback(() => {
        const layoutedNodes = getLayoutedNodes(nodes as FlowWorkflowNode[], edges as FlowWorkflowEdge[])
        dispatch(setNodes({ nodes: layoutedNodes }))
    }, [nodes, edges, dispatch])

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown)
        return () => {
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [handleKeyDown])

    useKeyboardShortcuts(selectedNodeID, nodes, nodeTypes, nodeTypesConfig, dispatch, handleLayout)

    const { cut, copy, paste, bufferedNodes } = useCopyPaste()
    useCopyPaste()

    const proOptions = {
        hideAttribution: true,
    }

    const onNodeMouseEnter = useCallback(
        (_: React.MouseEvent, node: FlowWorkflowNode) => {
            setHoveredNode(node.id)
        },
        [setHoveredNode]
    )

    const onNodeMouseLeave = useCallback(() => {
        setHoveredNode(null)
    }, [setHoveredNode])

    const handleAddNodeBetween = useCallback(
        (nodeName: string, sourceNode: FlowWorkflowNode, targetNode: FlowWorkflowNode, edgeId: string) => {
            insertNodeBetweenNodes(nodes, nodeTypesConfig, nodeName, sourceNode, targetNode, edgeId, dispatch, () =>
                setPopoverContentVisible(false)
            )
        },
        [nodes, nodeTypesConfig, reactFlowInstance, dispatch, setPopoverContentVisible]
    )

    const onNodeDrag = useCallback(
        throttle((event: ReactMouseEvent, node: Node) => {
            isNodeDraggingRef.current = true
            onNodeDragOverGroupNode(event, node, nodes, dispatch, getIntersectingNodes, getNodes, updateNode)
        }, 16),
        [nodes, dispatch, getIntersectingNodes]
    )

    const onNodeDragStop = useCallback(
        (event: ReactMouseEvent, node: Node) => {
            isNodeDraggingRef.current = false
            onNodeDragStopOverGroupNode(event, node, nodes, edges, dispatch, getIntersectingNodes, getNodes, updateNode)
            onNodeDragStopThrottled(event, node)
        },
        [nodes, edges, dispatch, getIntersectingNodes, getNodes, updateNode, onNodeDragStopThrottled]
    )

    const toggleIntegration = (integration: string) => {
        setExpandedIntegrations((prev) => {
            const newSet = new Set(prev)
            if (newSet.has(integration)) {
                newSet.delete(integration)
            } else {
                newSet.add(integration)
            }
            return newSet
        })
    }

    const toggleCategory = (category: string) => {
        setExpandedCategories((prev) => {
            const newSet = new Set(prev)
            if (newSet.has(category)) {
                newSet.delete(category)
            } else {
                newSet.add(category)
            }
            return newSet
        })
    }

    const handleDownloadImage = useCallback(() => {
        const imageWidth = 1200
        const imageHeight = 675

        const nodes = getNodes()
        const nodesBounds = getNodesBounds(nodes)

        // Calculate the aspect ratio of the nodes' bounding box
        const boundsWidth = nodesBounds.width || 1
        const boundsHeight = nodesBounds.height || 1
        const boundsRatio = boundsWidth / boundsHeight
        const viewportRatio = imageWidth / imageHeight

        // Calculate optimal zoom based on both dimensions
        const zoomX = (imageWidth * 0.9) / boundsWidth
        const zoomY = (imageHeight * 0.9) / boundsHeight
        const optimalZoom = Math.min(zoomX, zoomY)

        const transform = getViewportForBounds(
            nodesBounds,
            imageWidth,
            imageHeight,
            optimalZoom,
            optimalZoom,
            Math.min(boundsWidth, boundsHeight) * 0.05 // Reduced padding from 10% to 5%
        )

        toPng(document.querySelector('.react-flow__viewport'), {
            backgroundColor: '#F5F3EC',
            width: imageWidth,
            height: imageHeight,
            style: {
                width: `${imageWidth}px`,
                height: `${imageHeight}px`,
                transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.zoom})`,
            },
        })
            .then((dataUrl) => {
                const a = document.createElement('a')
                a.href = dataUrl
                a.download = `${projectName}.png`
                a.click()
            })
            .catch((err) => {
                console.error('Failed to download image', err)
            })
    }, [getNodes, projectName])

    useEffect(() => {
        if (onDownloadImageInit) {
            onDownloadImageInit(handleDownloadImage)
        }
    }, [handleDownloadImage, onDownloadImageInit])

    if (isLoading) {
        return <LoadingSpinner />
    }

    return (
        <AlertContext.Provider value={{ showAlert }}>
            <div className={warmStyles.root} data-acanva-canvas-root style={{ position: 'relative', height: '100%' }}>
                {/* Global Alert */}
                {alert.isVisible && (
                    <div className={warmStyles.alert}>
                        <Alert color={alert.color}>{alert.message}</Alert>
                    </div>
                )}

                {isPopoverContentVisible && selectedEdge && (
                    <div
                        style={{
                            position: 'absolute',
                            left: `${popoverPosition.x}px`,
                            top: `${popoverPosition.y}px`,
                            transform: 'translate(-50%, -50%)',
                            zIndex: 1000,
                        }}
                    >
                        <Dropdown
                            isOpen={isPopoverContentVisible}
                            onOpenChange={(isOpen) => {
                                if (!isOpen) {
                                    setPopoverContentVisible(false)
                                }
                            }}
                            placement="bottom"
                        >
                            <DropdownTrigger>
                                <div></div>
                            </DropdownTrigger>
                            <DropdownMenu
                                aria-label="Add node options"
                                closeOnSelect={false}
                                onAction={(key) => {
                                    const keyStr = key.toString()
                                    if (keyStr.startsWith('toggle-category-')) {
                                        toggleCategory(keyStr.replace('toggle-category-', ''))
                                        return
                                    }
                                    if (keyStr.startsWith('toggle-')) {
                                        toggleIntegration(keyStr.replace('toggle-', ''))
                                        return
                                    }
                                    handleAddNodeBetween(
                                        keyStr,
                                        selectedEdge.sourceNode,
                                        selectedEdge.targetNode,
                                        selectedEdge.edgeId
                                    )
                                    setPopoverContentVisible(false)
                                }}
                            >
                                {nodeTypesConfig &&
                                    Object.keys(nodeTypesConfig)
                                        .filter((category) => category !== 'Input/Output' && category !== 'Integrations')
                                        .map((category) => {
                                            const nodes = nodeTypesConfig[category].filter((node) =>
                                                isPaletteNodeVisible(node.name, node.config?.title)
                                            )
                                            if (nodes.length === 0) return null
                                            const hasSubcategories = nodes.some((node) => node.category)

                                            return (
                                                <React.Fragment key={category}>
                                                    <DropdownItem
                                                        key={`toggle-category-${category}`}
                                                        className="font-bold opacity-70 flex items-center gap-2"
                                                        startContent={
                                                            <Icon
                                                                icon={
                                                                    expandedCategories.has(category)
                                                                        ? 'solar:alt-arrow-down-linear'
                                                                        : 'solar:alt-arrow-right-linear'
                                                                }
                                                                className="text-default-500"
                                                            />
                                                        }
                                                    >
                                                        {category}
                                                    </DropdownItem>
                                                    {expandedCategories.has(category) &&
                                                        (category === 'Integrations'
                                                            ? Object.entries(groupNodesBySubcategory(nodes)).map(
                                                                  ([subcategory, { nodes: subcategoryNodes }]) => (
                                                                      <React.Fragment key={subcategory}>
                                                                          <DropdownItem
                                                                              key={`toggle-${subcategory}`}
                                                                              className="font-semibold pl-4 flex items-center gap-2"
                                                                              startContent={
                                                                                  <Icon
                                                                                      icon={
                                                                                          expandedIntegrations.has(
                                                                                              subcategory
                                                                                          )
                                                                                              ? 'solar:alt-arrow-down-linear'
                                                                                              : 'solar:alt-arrow-right-linear'
                                                                                      }
                                                                                      className="text-default-500"
                                                                                  />
                                                                              }
                                                                          >
                                                                              {subcategory}
                                                                          </DropdownItem>
                                                                          {expandedIntegrations.has(subcategory) &&
                                                                              subcategoryNodes.map((node) => (
                                                                                  <DropdownItem
                                                                                      key={node.name}
                                                                                      className="pl-8"
                                                                                      startContent={
                                                                                          node.logo ? (
                                                                                              <img
                                                                                                  src={node.logo}
                                                                                                  alt={`${node.config.title} Logo`}
                                                                                                  className="w-5 h-5"
                                                                                              />
                                                                                          ) : (
                                                                                              <div
                                                                                                  className="node-acronym-tag text-white px-2 py-1 rounded-full text-xs"
                                                                                                  style={{
                                                                                                      backgroundColor:
                                                                                                          node
                                                                                                              .visual_tag
                                                                                                              ?.color,
                                                                                                  }}
                                                                                              >
                                                                                                  {
                                                                                                      node.visual_tag
                                                                                                          ?.acronym
                                                                                                  }
                                                                                              </div>
                                                                                          )
                                                                                      }
                                                                                  >
                                                                                      {node.config.title}
                                                                                  </DropdownItem>
                                                                              ))}
                                                                      </React.Fragment>
                                                                  )
                                                              )
                                                            : hasSubcategories
                                                              ? Object.entries(groupNodesBySubcategory(nodes)).map(
                                                                    ([subcategory, { nodes: subcategoryNodes }]) => (
                                                                        <React.Fragment key={subcategory}>
                                                                            <DropdownItem
                                                                                key={`${subcategory}-header`}
                                                                                className="font-semibold opacity-70 pl-4"
                                                                                isReadOnly
                                                                            >
                                                                                {subcategory}
                                                                            </DropdownItem>
                                                                            {subcategoryNodes.map((node) => (
                                                                                <DropdownItem
                                                                                    key={node.name}
                                                                                    className="pl-8"
                                                                                    startContent={
                                                                                        node.logo ? (
                                                                                            <img
                                                                                                src={node.logo}
                                                                                                alt={`${node.config.title} Logo`}
                                                                                                className="w-5 h-5"
                                                                                            />
                                                                                        ) : (
                                                                                            <div
                                                                                                className="node-acronym-tag text-white px-2 py-1 rounded-full text-xs"
                                                                                                style={{
                                                                                                    backgroundColor:
                                                                                                        node.visual_tag
                                                                                                            ?.color,
                                                                                                }}
                                                                                            >
                                                                                                {
                                                                                                    node.visual_tag
                                                                                                        ?.acronym
                                                                                                }
                                                                                            </div>
                                                                                        )
                                                                                    }
                                                                                >
                                                                                    {node.config.title}
                                                                                </DropdownItem>
                                                                            ))}
                                                                        </React.Fragment>
                                                                    )
                                                                )
                                                              : nodes.map((node) => (
                                                                    <DropdownItem
                                                                        key={node.name}
                                                                        className="pl-4"
                                                                        startContent={
                                                                            node.logo ? (
                                                                                <img
                                                                                    src={node.logo}
                                                                                    alt={`${node.config.title} Logo`}
                                                                                    className="w-5 h-5"
                                                                                />
                                                                            ) : (
                                                                                <div
                                                                                    className="node-acronym-tag text-white px-2 py-1 rounded-full text-xs"
                                                                                    style={{
                                                                                        backgroundColor:
                                                                                            node.visual_tag?.color,
                                                                                    }}
                                                                                >
                                                                                    {node.visual_tag?.acronym}
                                                                                </div>
                                                                            )
                                                                        }
                                                                    >
                                                                        {node.config.title}
                                                                    </DropdownItem>
                                                                )))}
                                                </React.Fragment>
                                            )
                                        })}
                            </DropdownMenu>
                        </Dropdown>
                    </div>
                )}

                <div
                    data-acanva-canvas-root
                    style={{
                        width: '100%',
                        height: '100%',
                        minHeight: 200,
                        overflow: 'hidden',
                        position: 'relative',
                    }}
                >
                    <div
                        ref={flowContainerRef}
                        style={{
                            width: '100%',
                            height: '100%',
                            minHeight: 200,
                            overflow: 'hidden',
                            position: 'relative',
                            zIndex: 1,
                        }}
                    >
                        <ReactFlow
                            nodes={nodesWithAdjustedZIndex}
                            edges={styledEdges}
                            onNodesChange={onNodesChangeWithCollision}
                            onEdgesChange={onEdgesChange}
                            onConnectStart={onConnectStart}
                            onConnect={onConnect}
                            isValidConnection={isValidConnection}
                            onConnectEnd={onConnectEnd}
                            nodeTypes={nodeTypes}
                            edgeTypes={edgeTypes}
                            onInit={onInit}
                            onNodeClick={onNodeClick}
                            onEdgeClick={onEdgeClick}
                            onPaneClick={onPaneClick}
                            onNodesDelete={onNodesDelete}
                            proOptions={proOptions}
                            panOnDrag={mode === 'hand' && !nodes.filter(Boolean).some((n) => n.selected)}
                            panOnScroll={true}
                            zoomOnScroll={true}
                            minZoom={0.1}
                            maxZoom={2}
                            selectionMode={mode === 'pointer' ? SelectionMode.Full : SelectionMode.Partial}
                            selectNodesOnDrag={mode === 'pointer'}
                            selectionOnDrag={mode === 'pointer'}
                            selectionKeyCode={mode === 'pointer' ? null : 'Shift'}
                            multiSelectionKeyCode={mode === 'pointer' ? null : 'Shift'}
                            deleteKeyCode="Delete"
                            nodesConnectable={true}
                            connectionMode={ConnectionMode.Loose}
                            onNodeMouseEnter={onNodeMouseEnter}
                            onNodeMouseLeave={onNodeMouseLeave}
                            onEdgeMouseEnter={onEdgeMouseEnter}
                            onEdgeMouseLeave={onEdgeMouseLeave}
                            snapToGrid={false}
                            onNodeDrag={onNodeDrag}
                            onNodeDragStop={onNodeDragStop}
                        >
                            <Background
                                variant={BackgroundVariant.Dots}
                                color="#DDD7C9"
                                bgColor="#F5F3EC"
                                gap={18}
                                size={1.25}
                            />
                            {showHelperLines && (
                                <HelperLinesRenderer
                                    horizontal={helperLines.horizontal}
                                    vertical={helperLines.vertical}
                                />
                            )}
                            <Operator handleLayout={handleLayout} handleDownloadImage={handleDownloadImage} />

                            <Panel position="top-left" style={{ margin: 12, overflow: 'visible', zIndex: 20 }}>
                                <CanvasToolbar onRun={onRun} runDisabled={runDisabled} />
                            </Panel>

                            {/* Extra Panel Buttons (from props) */}
                            {extraPanelButtons && (
                                <Panel position="top-right" style={{ overflow: 'visible', zIndex: 20 }}>
                                    {extraPanelButtons}
                                </Panel>
                            )}
                        </ReactFlow>
                        {connectionError ? (
                            <div
                                className={warmStyles.connectionError}
                                role="status"
                                aria-live="polite"
                            >
                                {connectionError}
                            </div>
                        ) : null}
                        {cursorOverlay}
                    </div>
                    {selectedNodeID && !renderNodeSidebarExternally && (
                        <>
                            <button
                                type="button"
                                aria-label="Close node details"
                                className="sm:hidden fixed inset-0 z-[35] bg-black/45 border-0 cursor-pointer"
                                onClick={() => dispatch(setSelectedNode({ nodeId: null }))}
                            />
                            <div
                                className="absolute top-0 right-0 h-full max-w-full bg-transparent"
                                style={{ zIndex: 40 }}
                            >
                                <NodeSidebar nodeID={selectedNodeID} key={selectedNodeID} readOnly={false} />
                            </div>
                        </>
                    )}
                </div>
            </div>
        </AlertContext.Provider>
    )
}

// Main component that provides the ReactFlow context
const EditorCanvas: React.FC<EditorCanvasProps> = ({
    workflowData,
    workflowID,
    onDownloadImageInit,
    extraPanelButtons,
    renderNodeSidebarExternally = false,
    embedded = false,
    cursorOverlay,
    onRun,
    runDisabled,
    graphNodes,
    graphEdges,
    onRegisterFitView,
    fitViewNonce,
}) => {
    const content = (
        <EditorCanvasContent
            workflowData={workflowData}
            workflowID={workflowID}
            onDownloadImageInit={onDownloadImageInit}
            extraPanelButtons={extraPanelButtons}
            renderNodeSidebarExternally={renderNodeSidebarExternally}
            cursorOverlay={cursorOverlay}
            onRun={onRun}
            runDisabled={runDisabled}
            onRegisterFitView={onRegisterFitView}
            fitViewNonce={fitViewNonce}
        />
    )

    // Phase 2 may drive graph via graphNodes/graphEdges; keep props on the public API.
    void graphNodes
    void graphEdges

    if (embedded) {
        return content
    }

    return <ReactFlowProvider>{content}</ReactFlowProvider>
}

export default EditorCanvas
