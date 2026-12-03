'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import type {
    CanvasAction,
    CanvasActionPlan,
    CanvasPlanPosition,
    CursorPlaybackSpeed,
    CursorState,
    VirtualCursorWire,
} from '@/types/agentcanva'
import {
    DEFAULT_CURSOR_VISUAL,
    canvasActionBadgeLabel,
    moveDurationMs as scaleMoveMs,
    stepDelayMs as scaleStepMs,
} from '@/types/agentcanva'

import type { CursorViewportCallbacks } from './cursorViewport'
import { CURSOR_OFFSCREEN_PAD, isScreenPointOffscreen } from './cursorViewport'
import { CURSOR_MOVE_MS } from './VirtualCursor'

export type { CursorViewportCallbacks } from './cursorViewport'

export interface CursorMoveOptions {
    pulse?: boolean
    /** Set or clear the dashed connect preview wire. */
    wire?: VirtualCursorWire | null
    label?: string
}

export interface ApplyActionContext {
    label: string
    signal: AbortSignal
    /** Move the virtual cursor (overlay tip coords). */
    moveCursorTo: (pos: CanvasPlanPosition, opts?: CursorMoveOptions) => Promise<void>
    /** Pan/zoom helpers (duration already scaled for current speed). */
    ensureOnScreen: (flowPos: CanvasPlanPosition) => Promise<void>
    fitView: (opts?: { padding?: number; maxZoom?: number }) => Promise<void>
    setCenter: (flowPos: CanvasPlanPosition, zoom?: number) => Promise<void>
    flowToOverlay: (flowPos: CanvasPlanPosition) => CanvasPlanPosition
    /** Current playback speed. */
    speed: CursorPlaybackSpeed
    /** Scaled move / step delays. */
    moveMs: number
    stepMs: number
}

export interface UseCursorChoreographerOptions {
    /** ReactFlow / host viewport callbacks — prefer `createCursorViewportCallbacks`. */
    viewport?: CursorViewportCallbacks
    /**
     * Apply a single CanvasAction after the cursor has been staged.
     * Host owns Redux / store mutations; choreographer owns timing + visuals.
     */
    onApplyAction?: (action: CanvasAction, ctx: ApplyActionContext) => Promise<void> | void
    /** Optional richer per-action badge before `Gemini · …`. */
    labelForAction?: (action: CanvasAction) => string
    /** Base glide duration at 1x (default 480). */
    baseMoveMs?: number
    /** Base pause between steps at 1x (default 550). */
    baseStepMs?: number
}

export type ChoreographerPlayResult = {
    completed: boolean
    takenOver: boolean
    aborted: boolean
    actionsPlayed: number
}

/** Trackable sleep that clears its timer on abort / dispose. */
function createMotionTimerRegistry() {
    const timers = new Set<ReturnType<typeof setTimeout>>()

    const clearAll = () => {
        for (const t of timers) clearTimeout(t)
        timers.clear()
    }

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
            const t = setTimeout(() => {
                timers.delete(t)
                signal?.removeEventListener('abort', onAbort)
                resolve()
            }, ms)
            timers.add(t)
            const onAbort = () => {
                clearTimeout(t)
                timers.delete(t)
                reject(new DOMException('Aborted', 'AbortError'))
            }
            signal?.addEventListener('abort', onAbort, { once: true })
        })

    return { sleep, clearAll }
}

function isAbortError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false
    if (err instanceof DOMException && err.name === 'AbortError') return true
    if (err instanceof Error && err.name === 'AbortError') return true
    if ('code' in err && (err as { code?: string }).code === 'ERR_CANCELED') return true
    if ('name' in err && (err as { name?: string }).name === 'CanceledError') return true
    return false
}

/** Warm choreography labels for the pill badge. */
export function choreographerActionLabel(action: CanvasAction | string): string {
    if (typeof action === 'string') {
        return canvasActionBadgeLabel(action)
    }
    switch (action.type) {
        case 'add_node':
            return action.label ? `Adding ${action.label}` : 'Adding Node'
        case 'connect_nodes':
            return 'Wiring Edge'
        case 'update_node':
            return action.label ? `Updating ${action.label}` : 'Updating Node'
        case 'move_node':
            return 'Moving Node'
        case 'delete_node':
            return 'Deleting Node'
        case 'run_workflow':
            return 'Running Graph'
        case 'inspect_node':
            return 'Inspecting Node'
        default:
            return canvasActionBadgeLabel(action)
    }
}

/**
 * Plays CanvasActions sequentially with a terracotta virtual cursor.
 * Speeds: 1x / 2x / Instant. Take Over aborts automation and clears motion timers.
 *
 * Viewport pan (`fitView` / `setCenter`) and graph mutations are callback-driven
 * so hosts can wire ReactFlow via `createCursorViewportCallbacks` without this
 * module owning canvas/*.
 */
export function useCursorChoreographer(options: UseCursorChoreographerOptions = {}) {
    const {
        viewport,
        onApplyAction,
        labelForAction = choreographerActionLabel,
        baseMoveMs = CURSOR_MOVE_MS,
        baseStepMs = 550,
    } = options

    const viewportRef = useRef(viewport)
    const onApplyRef = useRef(onApplyAction)
    const labelRef = useRef(labelForAction)
    const speedRef = useRef<CursorPlaybackSpeed>('1x')
    const abortRef = useRef<AbortController | null>(null)
    const takenOverRef = useRef(false)
    const baseMoveRef = useRef(baseMoveMs)
    const baseStepRef = useRef(baseStepMs)
    const motionRef = useRef(createMotionTimerRegistry())
    /** Bumps on Take Over / stop so late async setState is ignored. */
    const playGenRef = useRef(0)

    const [cursor, setCursor] = useState<CursorState>(DEFAULT_CURSOR_VISUAL)
    const [isPlaying, setIsPlaying] = useState(false)
    const [speed, setSpeedState] = useState<CursorPlaybackSpeed>('1x')
    const [statusMessage, setStatusMessage] = useState<string | null>(null)

    useEffect(() => {
        viewportRef.current = viewport
    }, [viewport])
    useEffect(() => {
        onApplyRef.current = onApplyAction
    }, [onApplyAction])
    useEffect(() => {
        labelRef.current = labelForAction
    }, [labelForAction])
    useEffect(() => {
        speedRef.current = speed
    }, [speed])
    useEffect(() => {
        baseMoveRef.current = baseMoveMs
        baseStepRef.current = baseStepMs
    }, [baseMoveMs, baseStepMs])

    const currentMoveMs = useCallback(
        () => scaleMoveMs(speedRef.current, baseMoveRef.current),
        []
    )
    const currentStepMs = useCallback(
        () => scaleStepMs(speedRef.current, baseStepRef.current),
        []
    )

    const setSpeed = useCallback((next: CursorPlaybackSpeed) => {
        speedRef.current = next
        setSpeedState(next)
    }, [])

    const resetCursor = useCallback(() => {
        setCursor(DEFAULT_CURSOR_VISUAL)
    }, [])

    const clearMotionTimers = useCallback(() => {
        motionRef.current.clearAll()
        viewportRef.current?.cancelFitView?.()
    }, [])

    const haltAutomation = useCallback(
        (opts: { takenOver: boolean; message?: string | null }) => {
            playGenRef.current += 1
            takenOverRef.current = opts.takenOver
            abortRef.current?.abort()
            abortRef.current = null
            clearMotionTimers()
            setIsPlaying(false)
            resetCursor()
            setStatusMessage(opts.message ?? null)
        },
        [clearMotionTimers, resetCursor]
    )

    const stopPlayback = useCallback(() => {
        haltAutomation({ takenOver: false, message: null })
    }, [haltAutomation])

    /** Halt automation immediately — Take Over (#B83A2D). Clears motion timers. */
    const takeOver = useCallback(() => {
        haltAutomation({
            takenOver: true,
            message: 'You took over canvas control.',
        })
    }, [haltAutomation])

    const flowToOverlay = useCallback((flowPos: CanvasPlanPosition): CanvasPlanPosition => {
        const fn = viewportRef.current?.flowToOverlay
        if (fn) return fn(flowPos)
        // Identity fallback — hosts should wire createCursorViewportCallbacks.
        return { x: flowPos.x, y: flowPos.y }
    }, [])

    const setCenterHelper = useCallback(
        async (flowPos: CanvasPlanPosition, zoom?: number, signal?: AbortSignal) => {
            const duration = currentMoveMs()
            const fn = viewportRef.current?.setCenter
            if (fn) {
                await fn(flowPos.x, flowPos.y, {
                    zoom,
                    duration: duration || undefined,
                })
                await motionRef.current.sleep(duration, signal)
            }
        },
        [currentMoveMs]
    )

    /**
     * Jitter-aware fitView: uses host coalescing when available, sleeps once
     * for the animation duration (not double-fit). Soft maxZoom defaults to 1.
     */
    const fitViewHelper = useCallback(
        async (
            opts?: { padding?: number; maxZoom?: number },
            signal?: AbortSignal
        ) => {
            if (signal?.aborted) {
                throw new DOMException('Aborted', 'AbortError')
            }
            const duration = currentMoveMs()
            const fn = viewportRef.current?.fitView
            if (!fn) return
            await fn({
                padding: opts?.padding ?? 0.2,
                duration: duration || undefined,
                maxZoom: opts?.maxZoom ?? 1,
            })
            // Wait for RF pan/zoom to settle — single sleep, no second fitView.
            await motionRef.current.sleep(duration, signal)
        },
        [currentMoveMs]
    )

    const ensureOnScreen = useCallback(
        async (flowPos: CanvasPlanPosition, signal?: AbortSignal) => {
            const vp = viewportRef.current
            try {
                const pane =
                    typeof document !== 'undefined'
                        ? document.querySelector('.react-flow__viewport')?.parentElement
                        : null
                const bounds = pane?.getBoundingClientRect()
                const screen =
                    vp?.flowToScreen?.(flowPos) ??
                    (() => {
                        // Reconstruct client coords from overlay + wrapper when possible.
                        const overlay = vp?.flowToOverlay?.(flowPos)
                        if (!overlay || !bounds) return null
                        return {
                            x: overlay.x + bounds.left,
                            y: overlay.y + bounds.top,
                        }
                    })()
                if (screen && bounds && !isScreenPointOffscreen(screen, bounds, CURSOR_OFFSCREEN_PAD)) {
                    return
                }
            } catch {
                /* soft-fail into setCenter */
            }

            const zoomFloor = Math.max(vp?.getZoom?.() ?? 0.85, 0.85)
            await setCenterHelper(flowPos, zoomFloor, signal)
        },
        [setCenterHelper]
    )

    const moveCursorTo = useCallback(
        async (
            overlayPos: CanvasPlanPosition,
            signal: AbortSignal,
            opts?: CursorMoveOptions,
            playGen?: number
        ) => {
            if (signal.aborted) {
                throw new DOMException('Aborted', 'AbortError')
            }
            const gen = playGen ?? playGenRef.current
            const label = opts?.label
            setCursor((prev) => ({
                ...prev,
                visible: true,
                x: overlayPos.x,
                y: overlayPos.y,
                actionLabel: label ?? prev.actionLabel,
                pulsing: false,
                connectWire:
                    opts && 'wire' in opts ? (opts.wire ?? null) : prev.connectWire,
            }))
            await motionRef.current.sleep(currentMoveMs(), signal)
            if (playGenRef.current !== gen || signal.aborted) {
                throw new DOMException('Aborted', 'AbortError')
            }
            if (opts?.pulse) {
                setCursor((prev) => ({ ...prev, pulsing: true }))
                await motionRef.current.sleep(
                    speedRef.current === 'instant' ? 0 : 220,
                    signal
                )
                if (playGenRef.current !== gen || signal.aborted) {
                    throw new DOMException('Aborted', 'AbortError')
                }
                setCursor((prev) => ({ ...prev, pulsing: false }))
            }
        },
        [currentMoveMs]
    )

    const buildApplyContext = useCallback(
        (signal: AbortSignal, label: string): ApplyActionContext => ({
            label,
            signal,
            speed: speedRef.current,
            moveMs: currentMoveMs(),
            stepMs: currentStepMs(),
            flowToOverlay,
            moveCursorTo: (pos, opts) =>
                moveCursorTo(pos, signal, opts, playGenRef.current),
            ensureOnScreen: (flowPos) => ensureOnScreen(flowPos, signal),
            fitView: (opts) => fitViewHelper(opts, signal),
            setCenter: (flowPos, zoom) => setCenterHelper(flowPos, zoom, signal),
        }),
        [
            currentMoveMs,
            currentStepMs,
            ensureOnScreen,
            fitViewHelper,
            flowToOverlay,
            moveCursorTo,
            setCenterHelper,
        ]
    )

    /**
     * Default visual staging when the host does not drive the cursor itself:
     * glide toward a soft target and pulse once before applying.
     */
    const stageDefaultCursor = useCallback(
        async (action: CanvasAction, ctx: ApplyActionContext) => {
            const label = ctx.label
            setCursor((prev) => ({
                ...prev,
                visible: true,
                actionLabel: label,
            }))
            if (action.type === 'run_workflow') {
                const soft = ctx.flowToOverlay({ x: 200, y: 160 })
                await ctx.moveCursorTo(soft, { pulse: true, label })
            } else {
                await motionRef.current.sleep(
                    ctx.moveMs > 0 ? Math.min(ctx.moveMs, 120) : 0,
                    ctx.signal
                )
                setCursor((prev) => ({ ...prev, pulsing: true }))
                await motionRef.current.sleep(
                    speedRef.current === 'instant' ? 0 : 180,
                    ctx.signal
                )
                setCursor((prev) => ({ ...prev, pulsing: false }))
            }
        },
        []
    )

    const playActions = useCallback(
        async (actions: CanvasAction[]): Promise<ChoreographerPlayResult> => {
            abortRef.current?.abort()
            clearMotionTimers()
            const controller = new AbortController()
            abortRef.current = controller
            takenOverRef.current = false
            const playGen = ++playGenRef.current
            setIsPlaying(true)
            setStatusMessage(null)

            let actionsPlayed = 0

            try {
                setCursor({
                    visible: true,
                    x: 64,
                    y: 64,
                    actionLabel: 'Planning',
                    pulsing: false,
                    connectWire: null,
                })

                for (const action of actions || []) {
                    if (
                        controller.signal.aborted ||
                        takenOverRef.current ||
                        playGenRef.current !== playGen
                    ) {
                        break
                    }

                    const label = labelRef.current(action)
                    const ctx = buildApplyContext(controller.signal, label)

                    setCursor((prev) => ({
                        ...prev,
                        visible: true,
                        actionLabel: label,
                        connectWire:
                            action.type === 'connect_nodes' ? prev.connectWire : null,
                    }))

                    if (onApplyRef.current) {
                        await onApplyRef.current(action, ctx)
                    } else {
                        await stageDefaultCursor(action, ctx)
                    }

                    if (
                        controller.signal.aborted ||
                        takenOverRef.current ||
                        playGenRef.current !== playGen
                    ) {
                        break
                    }

                    await motionRef.current.sleep(currentStepMs(), controller.signal)
                    actionsPlayed += 1
                }

                if (
                    !controller.signal.aborted &&
                    !takenOverRef.current &&
                    playGenRef.current === playGen
                ) {
                    try {
                        await fitViewHelper({ padding: 0.2, maxZoom: 1 }, controller.signal)
                    } catch {
                        /* ignore viewport errors */
                    }
                }

                if (playGenRef.current === playGen) {
                    resetCursor()
                    setIsPlaying(false)
                }

                return {
                    completed:
                        !takenOverRef.current &&
                        !controller.signal.aborted &&
                        playGenRef.current === playGen,
                    takenOver: takenOverRef.current,
                    aborted: controller.signal.aborted && !takenOverRef.current,
                    actionsPlayed,
                }
            } catch (err) {
                if (playGenRef.current === playGen) {
                    resetCursor()
                    setIsPlaying(false)
                }
                if (isAbortError(err) || takenOverRef.current) {
                    return {
                        completed: false,
                        takenOver: takenOverRef.current,
                        aborted: !takenOverRef.current,
                        actionsPlayed,
                    }
                }
                throw err
            } finally {
                if (abortRef.current === controller) abortRef.current = null
            }
        },
        [
            buildApplyContext,
            clearMotionTimers,
            currentStepMs,
            fitViewHelper,
            resetCursor,
            stageDefaultCursor,
        ]
    )

    const playPlan = useCallback(
        async (plan: CanvasActionPlan): Promise<ChoreographerPlayResult> => {
            return playActions(plan.actions || [])
        },
        [playActions]
    )

    useEffect(() => {
        return () => {
            playGenRef.current += 1
            abortRef.current?.abort()
            motionRef.current.clearAll()
        }
    }, [])

    return {
        /** Visual state for `<VirtualCursor />` / `<VirtualCursorFromState />`. */
        cursor,
        setCursor,
        isPlaying,
        speed,
        setSpeed,
        statusMessage,
        clearStatusMessage: () => setStatusMessage(null),
        /** Play a list of CanvasActions sequentially. */
        playActions,
        /** Play `plan.actions` from a CanvasActionPlan. */
        playPlan,
        /** Abort + hide cursor (Stop). Clears motion timers. */
        stopPlayback,
        /** Alias for stopPlayback. */
        cancel: stopPlayback,
        /** Immediate halt — Take Over. Clears motion timers. */
        takeOver,
        /** Explicit timer flush (also invoked by takeOver / stop). */
        clearMotionTimers,
        /** Scaled glide duration for the current speed (pass to VirtualCursor). */
        moveDurationMs: scaleMoveMs(speed, baseMoveMs),
        /** Imperative helpers (also available inside onApplyAction ctx). */
        moveCursorTo: (pos: CanvasPlanPosition, opts?: CursorMoveOptions) => {
            const signal = abortRef.current?.signal ?? new AbortController().signal
            return moveCursorTo(pos, signal, opts, playGenRef.current)
        },
        fitView: (opts?: { padding?: number; maxZoom?: number }) =>
            fitViewHelper(opts, abortRef.current?.signal),
        setCenter: (flowPos: CanvasPlanPosition, zoom?: number) =>
            setCenterHelper(flowPos, zoom, abortRef.current?.signal),
        ensureOnScreen: (flowPos: CanvasPlanPosition) =>
            ensureOnScreen(flowPos, abortRef.current?.signal),
        flowToOverlay,
    }
}

export type UseCursorChoreographerReturn = ReturnType<typeof useCursorChoreographer>

export default useCursorChoreographer
