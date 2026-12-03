/**
 * Flow ↔ overlay coordinate sync for the Virtual Cursor.
 * ChatCanvas / ReactFlow hosts wire these via `createCursorViewportCallbacks`.
 */

import type { CanvasPlanPosition } from '@/types/agentcanva'

/** Tip of the terracotta SVG pointer inside its 24×24 viewBox (path starts ~5.5, 3.2). */
export const CURSOR_POINTER_HOTSPOT = { x: 5.5, y: 3.2 } as const

/** Default node size when measured/width/height are missing. */
export const CURSOR_DEFAULT_NODE_SIZE = { width: 200, height: 80 } as const

/** Edge inset (flow px) used for handle aiming. */
export const CURSOR_HANDLE_INSET = 4

/** Soft pad (screen px) before ensureOnScreen pans. */
export const CURSOR_OFFSCREEN_PAD = 80

/** Coalesce rapid fitView calls to avoid pan/zoom jitter. */
export const CURSOR_FITVIEW_COALESCE_MS = 120

export type CursorViewportTransform = {
    x: number
    y: number
    zoom: number
}

export type CursorHandleSide = 'source' | 'target' | 'left' | 'right' | 'top' | 'bottom' | 'center'

/** Minimal node shape for center / handle math (ReactFlow-compatible). */
export interface CursorFlowNodeLike {
    position: CanvasPlanPosition
    width?: number | null
    height?: number | null
    measured?: { width?: number | null; height?: number | null } | null
}

/** Minimal ReactFlow instance surface used by viewport callbacks. */
export interface CursorReactFlowLike {
    flowToScreenPosition: (pos: CanvasPlanPosition) => CanvasPlanPosition
    setCenter: (
        x: number,
        y: number,
        opts?: { zoom?: number; duration?: number }
    ) => void | Promise<void> | Promise<boolean>
    fitView: (opts?: {
        padding?: number
        duration?: number
        maxZoom?: number
    }) => void | Promise<void> | Promise<boolean>
    getZoom?: () => number
    getViewport?: () => CursorViewportTransform
}

export interface CursorViewportCallbacks {
    fitView?: (opts?: {
        padding?: number
        duration?: number
        maxZoom?: number
    }) => void | Promise<void> | Promise<boolean>
    setCenter?: (
        x: number,
        y: number,
        opts?: { zoom?: number; duration?: number }
    ) => void | Promise<void> | Promise<boolean>
    /** Convert flow coords → overlay CSS px relative to the canvas wrapper. */
    flowToOverlay?: (pos: CanvasPlanPosition) => CanvasPlanPosition
    /** Absolute client/screen px (for offscreen detection). */
    flowToScreen?: (pos: CanvasPlanPosition) => CanvasPlanPosition
    /** Optional: current RF zoom (ensureOnScreen floor). */
    getZoom?: () => number
    /** Cancel a coalesced / pending fitView (Take Over / Stop). */
    cancelFitView?: () => void
}

export interface CreateCursorViewportOptions {
    /** Soft max zoom for fitView — reduces jumpiness on sparse graphs. */
    maxZoom?: number
    /** Default padding for fitView. */
    padding?: number
    /** Coalesce window for back-to-back fitView (ms). */
    coalesceMs?: number
}

function nodeSize(node: CursorFlowNodeLike): { width: number; height: number } {
    const width =
        node.measured?.width ?? node.width ?? CURSOR_DEFAULT_NODE_SIZE.width
    const height =
        node.measured?.height ?? node.height ?? CURSOR_DEFAULT_NODE_SIZE.height
    return {
        width: typeof width === 'number' && width > 0 ? width : CURSOR_DEFAULT_NODE_SIZE.width,
        height: typeof height === 'number' && height > 0 ? height : CURSOR_DEFAULT_NODE_SIZE.height,
    }
}

/** Flow-space center of a node (uses measured size when available). */
export function getNodeCenterFlow(node: CursorFlowNodeLike): CanvasPlanPosition {
    const { width, height } = nodeSize(node)
    return {
        x: node.position.x + width / 2,
        y: node.position.y + height / 2,
    }
}

/**
 * Flow-space aim point for a handle side.
 * LR convention: source = right edge, target = left edge.
 */
export function getNodeHandleFlow(
    node: CursorFlowNodeLike,
    side: CursorHandleSide = 'center'
): CanvasPlanPosition {
    const { width, height } = nodeSize(node)
    const cx = node.position.x + width / 2
    const cy = node.position.y + height / 2
    const inset = CURSOR_HANDLE_INSET

    switch (side) {
        case 'source':
        case 'right':
            return { x: node.position.x + width - inset, y: cy }
        case 'target':
        case 'left':
            return { x: node.position.x + inset, y: cy }
        case 'top':
            return { x: cx, y: node.position.y + inset }
        case 'bottom':
            return { x: cx, y: node.position.y + height - inset }
        case 'center':
        default:
            return { x: cx, y: cy }
    }
}

/**
 * Apply ReactFlow viewport transform manually (flow → pane-local px).
 * Prefer `flowToScreenPosition` when an RF instance is available.
 */
export function transformFlowWithViewport(
    flowPos: CanvasPlanPosition,
    viewport: CursorViewportTransform
): CanvasPlanPosition {
    return {
        x: flowPos.x * viewport.zoom + viewport.x,
        y: flowPos.y * viewport.zoom + viewport.y,
    }
}

/** Absolute client/screen → overlay coords relative to wrapper. */
export function screenToOverlay(
    screen: CanvasPlanPosition,
    wrapper: HTMLElement | null | undefined
): CanvasPlanPosition {
    const rect = wrapper?.getBoundingClientRect()
    if (!rect) return { x: screen.x, y: screen.y }
    return { x: screen.x - rect.left, y: screen.y - rect.top }
}

/**
 * Flow → overlay CSS px.
 * Uses `flowToScreenPosition` when provided; otherwise viewport transform
 * (pane-local) and optional wrapper offset when `paneElement` is given.
 */
export function flowToOverlayPosition(
    flowPos: CanvasPlanPosition,
    opts: {
        flowToScreenPosition?: (pos: CanvasPlanPosition) => CanvasPlanPosition
        viewport?: CursorViewportTransform | null
        wrapper?: HTMLElement | null
        /** Pane element when using manual viewport (defaults to wrapper). */
        paneElement?: HTMLElement | null
    }
): CanvasPlanPosition {
    if (opts.flowToScreenPosition) {
        return screenToOverlay(opts.flowToScreenPosition(flowPos), opts.wrapper ?? null)
    }
    if (opts.viewport) {
        const local = transformFlowWithViewport(flowPos, opts.viewport)
        const pane = opts.paneElement ?? opts.wrapper
        const wrapper = opts.wrapper
        if (pane && wrapper && pane !== wrapper) {
            const pr = pane.getBoundingClientRect()
            const wr = wrapper.getBoundingClientRect()
            return {
                x: local.x + (pr.left - wr.left),
                y: local.y + (pr.top - wr.top),
            }
        }
        return local
    }
    return { x: flowPos.x, y: flowPos.y }
}

/** True when a screen/client point sits outside the pane with padding. */
export function isScreenPointOffscreen(
    screen: CanvasPlanPosition,
    paneBounds: DOMRect | null | undefined,
    pad = CURSOR_OFFSCREEN_PAD
): boolean {
    if (!paneBounds) return false
    return (
        screen.x < paneBounds.left + pad ||
        screen.x > paneBounds.right - pad ||
        screen.y < paneBounds.top + pad ||
        screen.y > paneBounds.bottom - pad
    )
}

/**
 * Jitter-safe fitView: coalesces rapid calls and soft-caps zoom.
 * Returns a disposer that rejects pending coalesced promises (Take Over).
 */
export function createFitViewHelper(
    fitView: CursorReactFlowLike['fitView'],
    options: CreateCursorViewportOptions = {}
): {
    fitView: (opts?: {
        padding?: number
        duration?: number
        maxZoom?: number
    }) => Promise<void>
    cancel: () => void
} {
    const coalesceMs = options.coalesceMs ?? CURSOR_FITVIEW_COALESCE_MS
    const defaultPadding = options.padding ?? 0.2
    const defaultMaxZoom = options.maxZoom ?? 1

    let timer: ReturnType<typeof setTimeout> | null = null
    let pending: {
        opts: { padding?: number; duration?: number; maxZoom?: number }
        resolve: () => void
        reject: (err: unknown) => void
    } | null = null
    let generation = 0

    const cancel = () => {
        generation += 1
        if (timer != null) {
            clearTimeout(timer)
            timer = null
        }
        if (pending) {
            const p = pending
            pending = null
            p.reject(new DOMException('Aborted', 'AbortError'))
        }
    }

    const run = async (
        opts: { padding?: number; duration?: number; maxZoom?: number },
        gen: number
    ) => {
        if (gen !== generation) return
        await fitView({
            padding: opts.padding ?? defaultPadding,
            duration: opts.duration,
            maxZoom: opts.maxZoom ?? defaultMaxZoom,
        })
    }

    return {
        cancel,
        fitView: (opts = {}) =>
            new Promise<void>((resolve, reject) => {
                if (pending) {
                    // Supersede prior coalesced call — resolve it so awaiters don't hang.
                    pending.resolve()
                }
                pending = { opts, resolve, reject }
                if (timer != null) clearTimeout(timer)
                const gen = generation
                timer = setTimeout(() => {
                    timer = null
                    const current = pending
                    pending = null
                    if (!current || gen !== generation) {
                        current?.resolve()
                        return
                    }
                    void Promise.resolve(run(current.opts, gen)).then(
                        () => {
                            if (gen === generation) current.resolve()
                            else current.resolve()
                        },
                        (err) => {
                            if (gen === generation) current.reject(err)
                            else current.resolve()
                        }
                    )
                }, coalesceMs)
            }),
    }
}

/**
 * Build host viewport callbacks for `useCursorChoreographer` / ChatCanvas.
 *
 * @example
 * const viewport = createCursorViewportCallbacks(reactFlow, () => wrapperRef.current)
 */
export function createCursorViewportCallbacks(
    rf: CursorReactFlowLike,
    getWrapper: () => HTMLElement | null | undefined,
    options: CreateCursorViewportOptions = {}
): CursorViewportCallbacks {
    const helper = createFitViewHelper(
        (opts) => rf.fitView(opts),
        options
    )

    return {
        fitView: helper.fitView,
        cancelFitView: helper.cancel,
        setCenter: (x, y, opts) => rf.setCenter(x, y, opts),
        getZoom: rf.getZoom ? () => rf.getZoom!() : undefined,
        flowToScreen: (pos) => rf.flowToScreenPosition(pos),
        flowToOverlay: (pos) =>
            flowToOverlayPosition(pos, {
                flowToScreenPosition: (p) => rf.flowToScreenPosition(p),
                wrapper: getWrapper() ?? null,
            }),
    }
}

/**
 * Shift overlay tip coords so CSS `translate(x,y)` places the SVG tip on target.
 * VirtualCursor applies this internally; hosts usually pass tip-target coords.
 */
export function overlayTipToCursorOrigin(tip: CanvasPlanPosition): CanvasPlanPosition {
    return {
        x: tip.x - CURSOR_POINTER_HOTSPOT.x,
        y: tip.y - CURSOR_POINTER_HOTSPOT.y,
    }
}
