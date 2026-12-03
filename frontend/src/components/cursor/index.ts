/**
 * Autonomous Virtual Cursor & Action Choreographer
 * Exclusive `components/cursor/*` — ChatCanvas wires viewport via exports below.
 */

export { default as VirtualCursor, VirtualCursorFromState } from './VirtualCursor'
export type { VirtualCursorProps, VirtualCursorWireFrom } from './VirtualCursor'
export {
    CURSOR_EASE,
    CURSOR_MOVE_MS,
    CURSOR_TERRACOTTA,
} from './VirtualCursor'

export { default as CursorControlBar } from './CursorControlBar'
export type { CursorControlBarProps } from './CursorControlBar'

export {
    default as useCursorChoreographer,
    choreographerActionLabel,
} from './useCursorChoreographer'
export type {
    ApplyActionContext,
    ChoreographerPlayResult,
    CursorMoveOptions,
    UseCursorChoreographerOptions,
    UseCursorChoreographerReturn,
} from './useCursorChoreographer'

/** Viewport sync — prefer these for ChatCanvas / ReactFlow wiring. */
export {
    CURSOR_DEFAULT_NODE_SIZE,
    CURSOR_FITVIEW_COALESCE_MS,
    CURSOR_HANDLE_INSET,
    CURSOR_OFFSCREEN_PAD,
    CURSOR_POINTER_HOTSPOT,
    createCursorViewportCallbacks,
    createFitViewHelper,
    flowToOverlayPosition,
    getNodeCenterFlow,
    getNodeHandleFlow,
    isScreenPointOffscreen,
    overlayTipToCursorOrigin,
    screenToOverlay,
    transformFlowWithViewport,
} from './cursorViewport'
export type {
    CreateCursorViewportOptions,
    CursorFlowNodeLike,
    CursorHandleSide,
    CursorReactFlowLike,
    CursorViewportCallbacks,
    CursorViewportTransform,
} from './cursorViewport'
