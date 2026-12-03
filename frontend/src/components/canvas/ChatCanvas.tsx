import { Button, Tooltip } from '@heroui/react'
import { Icon } from '@iconify/react'
import { ReactFlowProvider, useReactFlow } from '@xyflow/react'
import { motion, useReducedMotion } from 'framer-motion'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { PANEL_EXPAND_TRANSITION, PRIMARY_EASE } from '@/styles/motion'
import { useSelector } from 'react-redux'

import {
    CursorControlBar,
    VirtualCursor,
    createCursorViewportCallbacks,
} from '@/components/cursor'
import { useCanvasCursorPlayback } from '@/hooks/useCanvasCursorPlayback'
import { useChatWorkflowExecution } from '@/hooks/useChatWorkflowExecution'
import type { CanvasEdge, CanvasNode } from '@/types/agentcanva'
import { WorkflowCreateRequest } from '@/types/api_types/workflowSchemas'

import { RootState } from '../../store/store'
import Chat from '../chat/Chat'
import NodeSidebar from '../nodes/nodeSidebar/NodeSidebar'
import EditorCanvas from './EditorCanvas'

export interface ChatCanvasProps {
    workflowData?: WorkflowCreateRequest
    workflowID?: string
    onDownloadImageInit?: (handler: () => void) => void
    /**
     * Chat panel width as % of container.
     * Default 42 → right canvas ~58% (rebuild contract).
     */
    defaultChatPercent?: number
    /** Prefer chat on the left (workspace default). */
    chatOnLeft?: boolean
    /**
     * Phase 2 optional hooks — when provided, parent can drive run / observe graph.
     * Redux flow remains the live source while ChatCanvas depends on it.
     */
    onRun?: () => void
    graphNodes?: CanvasNode[]
    graphEdges?: CanvasEdge[]
    /** When true, skip legacy NodeSidebar — host mounts NodeInspector. */
    hideNodeSidebar?: boolean
    /** Landing / deep-link prompt — auto-sent once chat is ready. */
    initialPrompt?: string | null
}

function isPersistedWorkflowId(id: string | null | undefined): id is string {
    return !!id && id !== 'null' && id !== 'undefined' && !id.startsWith('local-')
}

function useIsNarrow(breakpointPx = 640) {
    const [isNarrow, setIsNarrow] = useState(false)

    useEffect(() => {
        if (typeof window === 'undefined') return
        const mq = window.matchMedia(`(max-width: ${breakpointPx - 1}px)`)
        const sync = () => setIsNarrow(mq.matches)
        sync()
        mq.addEventListener('change', sync)
        return () => mq.removeEventListener('change', sync)
    }, [breakpointPx])

    return isNarrow
}

const ChatCanvasContent: React.FC<ChatCanvasProps> = ({
    workflowData,
    workflowID,
    onDownloadImageInit,
    defaultChatPercent = 42,
    chatOnLeft = true,
    onRun: onRunProp,
    graphNodes,
    graphEdges,
    hideNodeSidebar = false,
    initialPrompt = null,
}) => {
    const containerRef = useRef<HTMLDivElement>(null)
    const pendingFitRef = useRef(false)
    /** Stable fit from EditorCanvas (preferred over raw useReactFlow during load). */
    const registeredFitRef = useRef<(() => void) | null>(null)
    const [chatPercent, setChatPercent] = useState(defaultChatPercent)
    const [isResizing, setIsResizing] = useState(false)
    const [showChat, setShowChat] = useState(true)
    const [showCanvas, setShowCanvas] = useState(true)
    /** On narrow viewports, only one pane is visible at a time. */
    const [mobilePane, setMobilePane] = useState<'chat' | 'canvas'>('chat')
    const isNarrow = useIsNarrow()
    const reduceMotion = useReducedMotion()
    const reactFlow = useReactFlow()
    const { fitView } = reactFlow

    const onRegisterFitView = useCallback((fn: () => void) => {
        registeredFitRef.current = fn
    }, [])

    const selectedNodeID = useSelector((state: RootState) => state.flow.selectedNode)
    const reduxWorkflowID = useSelector((state: RootState) => state.flow.workflowID)

    const effectiveWorkflowID = useMemo(() => {
        if (isPersistedWorkflowId(reduxWorkflowID)) return reduxWorkflowID
        if (isPersistedWorkflowId(workflowID)) return workflowID
        return workflowID
    }, [reduxWorkflowID, workflowID])

    const {
        isLoading: isRunLoading,
        error: runError,
        executeWorkflow,
        stopExecution,
        cleanup,
        liveSteps,
    } = useChatWorkflowExecution({
        workflowID: effectiveWorkflowID,
    })

    /** Flow → overlay aiming for VirtualCursor (data-acanva-canvas-root). */
    const cursorViewport = useMemo(
        () =>
            createCursorViewportCallbacks(reactFlow, () => {
                if (typeof document === 'undefined') return null
                return (
                    (document.querySelector('[data-acanva-canvas-root]') as HTMLElement | null) ||
                    (document.querySelector('.react-flow')?.parentElement as HTMLElement | null)
                )
            }),
        [reactFlow]
    )

    const {
        cursor,
        isPlaying,
        speed,
        setSpeed,
        statusMessage,
        progressStatus,
        callout,
        calloutError,
        clearStatusMessage,
        handleChatSend,
        cancel,
        takeOver,
        moveDurationMs: cursorMoveMs,
    } = useCanvasCursorPlayback({
        workflowID: effectiveWorkflowID,
        executeWorkflow,
        cancelExecution: stopExecution,
        viewport: cursorViewport,
    })

    const handleRun = useCallback(() => {
        if (onRunProp) {
            onRunProp()
            return
        }
        void executeWorkflow('Run the current canvas workflow.')
    }, [onRunProp, executeWorkflow])

    // Keep VirtualCursor visible while autonomous playback runs.
    useEffect(() => {
        if (isNarrow && isPlaying) {
            setMobilePane('canvas')
        }
    }, [isNarrow, isPlaying])

    const startResizing = useCallback((e: React.MouseEvent) => {
        setIsResizing(true)
        e.preventDefault()
    }, [])

    const stopResizing = useCallback(() => {
        setIsResizing(false)
    }, [])

    const resize = useCallback(
        (e: MouseEvent) => {
            if (!isResizing || !containerRef.current) return
            const rect = containerRef.current.getBoundingClientRect()
            const raw = chatOnLeft ? e.clientX - rect.left : rect.right - e.clientX
            const pct = (raw / rect.width) * 100
            // Chat 22–55% keeps canvas near the ~58% rebuild target when defaulted.
            if (pct >= 22 && pct <= 55) {
                setChatPercent(pct)
            }
        },
        [isResizing, chatOnLeft]
    )

    useEffect(() => {
        window.addEventListener('mousemove', resize)
        window.addEventListener('mouseup', stopResizing)
        return () => {
            window.removeEventListener('mousemove', resize)
            window.removeEventListener('mouseup', stopResizing)
        }
    }, [resize, stopResizing])

    useEffect(() => {
        if (!isResizing) return
        const prevUserSelect = document.body.style.userSelect
        const prevCursor = document.body.style.cursor
        document.body.style.userSelect = 'none'
        document.body.style.cursor = 'col-resize'
        return () => {
            document.body.style.userSelect = prevUserSelect
            document.body.style.cursor = prevCursor
        }
    }, [isResizing])

    useEffect(() => {
        return () => cleanup()
    }, [cleanup])

    const chatVisible = isNarrow ? mobilePane === 'chat' && showChat : showChat
    const canvasVisible = isNarrow ? mobilePane === 'canvas' && showCanvas : showCanvas
    const splitActive = !isNarrow && chatVisible && canvasVisible

    const widthTransition = useMemo(() => {
        if (reduceMotion) return { duration: 0 }
        if (isResizing) return { duration: 0 }
        return PANEL_EXPAND_TRANSITION
    }, [reduceMotion, isResizing])

    const scheduleFitAfterPanelChange = useCallback(() => {
        pendingFitRef.current = true
    }, [])

    const runPanelFitView = useCallback(() => {
        requestAnimationFrame(() => {
            try {
                if (registeredFitRef.current) {
                    registeredFitRef.current()
                    return
                }
                fitView({
                    padding: 0.2,
                    duration: reduceMotion ? 0 : 200,
                    maxZoom: 1,
                })
            } catch {
                // ReactFlow may not be ready yet — ignore.
            }
        })
    }, [fitView, reduceMotion])

    const onPaneAnimationComplete = useCallback(() => {
        if (!pendingFitRef.current) return
        pendingFitRef.current = false
        runPanelFitView()
    }, [runPanelFitView])

    // After split-divider drag ends, re-fit once the pane width settles.
    // Skip the first mount pass — EditorCanvas owns the initial load fit.
    const skipFitOnMountRef = useRef(true)
    useEffect(() => {
        if (skipFitOnMountRef.current) {
            skipFitOnMountRef.current = false
            return
        }
        if (isResizing) return
        const t = setTimeout(() => runPanelFitView(), 160)
        return () => clearTimeout(t)
    }, [chatPercent, isResizing, runPanelFitView])

    const hideChat = useCallback(() => {
        scheduleFitAfterPanelChange()
        setShowChat(false)
    }, [scheduleFitAfterPanelChange])

    const showChatPane = useCallback(() => {
        scheduleFitAfterPanelChange()
        setShowChat(true)
        if (isNarrow) setMobilePane('chat')
    }, [scheduleFitAfterPanelChange, isNarrow])

    const restoreCanvas = useCallback(() => {
        scheduleFitAfterPanelChange()
        setShowCanvas(true)
    }, [scheduleFitAfterPanelChange])

    const chatWidth = isNarrow
        ? chatVisible
            ? '100%'
            : '0%'
        : !chatVisible
          ? '0%'
          : !canvasVisible
            ? '100%'
            : `${chatPercent}%`

    const canvasWidth = isNarrow
        ? canvasVisible
            ? '100%'
            : '0%'
        : !canvasVisible
          ? '0%'
          : !chatVisible
            ? '100%'
            : `${100 - chatPercent}%`

    const cursorOverlay = (
        <>
            <VirtualCursor
                x={cursor.x}
                y={cursor.y}
                label={cursor.actionLabel}
                clicking={cursor.pulsing}
                wireFrom={cursor.connectWire?.from ?? null}
                connectWire={cursor.connectWire ?? null}
                visible={cursor.visible}
                moveDurationMs={cursorMoveMs}
            />

            <CursorControlBar
                speed={speed}
                onSpeedChange={setSpeed}
                onTakeOver={takeOver}
                onStop={cancel}
                visible={isPlaying}
            />
        </>
    )

    const chatPane = (
        <motion.div
            initial={false}
            animate={{
                width: chatWidth,
                opacity: isNarrow ? (chatVisible ? 1 : 0) : showChat ? 1 : 0,
            }}
            transition={widthTransition}
            onAnimationComplete={onPaneAnimationComplete}
            className="relative h-full overflow-hidden bg-[#FFFFFF] flex flex-col min-h-0 min-w-0"
            style={{
                flexShrink: 0,
                flexGrow: 0,
                pointerEvents: chatVisible ? 'auto' : 'none',
                borderRight:
                    !isNarrow && chatOnLeft && splitActive ? '1px solid #E5E0D5' : undefined,
                borderLeft:
                    !isNarrow && !chatOnLeft && splitActive ? '1px solid #E5E0D5' : undefined,
            }}
            aria-hidden={!chatVisible}
        >
            {/* Keep chat mounted so ?prompt= auto-send survives expand/collapse. */}
            <div
                className="h-full w-full min-h-0"
                style={{ display: isNarrow && !chatVisible ? 'none' : undefined }}
            >
                <Chat
                    workflowID={effectiveWorkflowID}
                    initialPrompt={initialPrompt}
                    onHideChat={!isNarrow ? hideChat : undefined}
                    canvasControl={{
                        handleChatSend,
                        isPlaying,
                        isRunLoading,
                        runError: runError || calloutError,
                        callout: callout ?? (runError ? { kind: 'generic', tone: 'danger', message: runError } : null),
                        liveSteps,
                        statusMessage,
                        progressStatus,
                        clearStatusMessage,
                        cancel,
                    }}
                />
            </div>
        </motion.div>
    )

    const resizer = !isNarrow && showChat && showCanvas ? (
        <motion.div
            className="hidden sm:block acanva-resize-handle h-full"
            onMouseDown={startResizing}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat and canvas"
            aria-valuenow={Math.round(chatPercent)}
            aria-valuemin={22}
            aria-valuemax={55}
            initial={false}
            animate={{
                backgroundColor: isResizing ? '#D97757' : 'transparent',
            }}
            whileHover={reduceMotion ? undefined : { backgroundColor: 'rgba(217, 119, 87, 0.55)' }}
            transition={{ duration: reduceMotion ? 0 : 0.15, ease: PRIMARY_EASE }}
            style={{
                width: 5,
                cursor: 'col-resize',
                flexShrink: 0,
                touchAction: 'none',
            }}
        />
    ) : null

    const canvasPane =
        !showCanvas && !isNarrow ? (
            <div
                className="flex h-full flex-grow items-center justify-center min-w-0"
                style={{ background: '#F5F3EC' }}
            >
                <Button
                    variant="flat"
                    radius="sm"
                    className="acanva-btn-secondary"
                    startContent={<Icon icon="lucide:panel-right-open" width={18} />}
                    onPress={restoreCanvas}
                    style={{
                        background: '#FFFFFF',
                        border: '1px solid #E5E0D5',
                        color: '#1A1915',
                    }}
                >
                    Show canvas
                </Button>
            </div>
        ) : (
            <motion.div
                initial={false}
                animate={{
                    width: canvasWidth,
                    opacity: isNarrow ? (canvasVisible ? 1 : 0) : showCanvas ? 1 : 0,
                }}
                transition={widthTransition}
                onAnimationComplete={onPaneAnimationComplete}
                className="relative h-full overflow-hidden min-w-0 min-h-0"
                style={{
                    flexShrink: 0,
                    flexGrow: canvasVisible && !chatVisible ? 1 : 0,
                    background: '#F5F3EC',
                    pointerEvents: canvasVisible ? 'auto' : 'none',
                }}
                aria-hidden={!canvasVisible}
            >
                <div
                    className="h-full w-full min-h-0"
                    style={{ display: isNarrow && !canvasVisible ? 'none' : undefined }}
                >
                    <EditorCanvas
                        embedded
                        workflowData={workflowData}
                        workflowID={workflowID}
                        onDownloadImageInit={onDownloadImageInit}
                        renderNodeSidebarExternally={true}
                        cursorOverlay={cursorOverlay}
                        onRun={handleRun}
                        runDisabled={isPlaying || isRunLoading}
                        graphNodes={graphNodes}
                        graphEdges={graphEdges}
                        onRegisterFitView={onRegisterFitView}
                    />
                    {!hideNodeSidebar && selectedNodeID ? (
                        <div className="absolute top-0 right-0 h-full max-w-full" style={{ zIndex: 40 }}>
                            <NodeSidebar nodeID={selectedNodeID} key={selectedNodeID} readOnly={false} />
                        </div>
                    ) : null}
                </div>
            </motion.div>
        )

    return (
        <div
            className="relative flex h-full w-full min-h-0 flex-col overflow-hidden"
            style={{ background: '#FAF9F5' }}
        >
            {isNarrow && (
                <div
                    className="flex shrink-0 items-stretch border-b border-[#E5E0D5] bg-[#FAF9F5]"
                    role="tablist"
                    aria-label="Workspace panes"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mobilePane === 'chat'}
                        className={`flex min-h-11 flex-1 items-center justify-center gap-2 px-3 text-sm font-medium transition-colors ${
                            mobilePane === 'chat'
                                ? 'border-b-2 border-[#D97757] text-[#1A1915]'
                                : 'text-[#6B675E]'
                        }`}
                        onClick={() => {
                            setShowChat(true)
                            setMobilePane('chat')
                        }}
                    >
                        <Icon icon="lucide:message-square" width={16} />
                        Chat
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mobilePane === 'canvas'}
                        className={`flex min-h-11 flex-1 items-center justify-center gap-2 px-3 text-sm font-medium transition-colors ${
                            mobilePane === 'canvas'
                                ? 'border-b-2 border-[#D97757] text-[#1A1915]'
                                : 'text-[#6B675E]'
                        }`}
                        onClick={() => {
                            setShowCanvas(true)
                            setMobilePane('canvas')
                        }}
                    >
                        <Icon icon="lucide:workflow" width={16} />
                        Canvas
                    </button>
                </div>
            )}
            <div
                ref={containerRef}
                className="relative flex min-h-0 w-full flex-1 overflow-hidden"
                style={{ cursor: isResizing ? 'col-resize' : 'default', background: '#FAF9F5' }}
            >
                {chatOnLeft ? (
                    <>
                        {chatPane}
                        {resizer}
                        {canvasPane}
                    </>
                ) : (
                    <>
                        {canvasPane}
                        {resizer}
                        {chatPane}
                    </>
                )}
                {!isNarrow && !showChat && (
                    <motion.div
                        initial={reduceMotion ? false : { opacity: 0, x: chatOnLeft ? -8 : 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.22, ease: PRIMARY_EASE }}
                        className={`absolute top-1/2 z-20 -translate-y-1/2 ${
                            chatOnLeft ? 'left-3' : 'right-3'
                        }`}
                    >
                        <Tooltip content="Show chat" placement={chatOnLeft ? 'right' : 'left'}>
                            <Button
                                isIconOnly
                                variant="flat"
                                size="sm"
                                radius="sm"
                                onPress={showChatPane}
                                aria-label="Show chat"
                                className="canvas-chrome shadow-sm"
                                style={{
                                    background: '#FFFFFF',
                                    border: '1px solid #E5E0D5',
                                    color: '#1A1915',
                                }}
                            >
                                <Icon
                                    icon={
                                        chatOnLeft
                                            ? 'lucide:panel-left-open'
                                            : 'lucide:panel-right-open'
                                    }
                                    width={18}
                                />
                            </Button>
                        </Tooltip>
                    </motion.div>
                )}
            </div>
        </div>
    )
}

const ChatCanvas: React.FC<ChatCanvasProps> = (props) => {
    return (
        <ReactFlowProvider>
            <ChatCanvasContent {...props} />
        </ReactFlowProvider>
    )
}

export default ChatCanvas
