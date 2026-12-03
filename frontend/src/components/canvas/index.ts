/** Live execution canvas — warm Claude-like rebuild (Phase 1 Agent 5). */
export { default as EditorCanvas, AlertContext } from './EditorCanvas'
// AlertContext is a named export alongside default EditorCanvas
export { CANVAS_FIT_VIEW_OPTS } from './canvasFit'
export { default as ChatCanvas } from './ChatCanvas'
export type { ChatCanvasProps } from './ChatCanvas'
export { default as TraceCanvas } from './TraceCanvas'
export { default as CustomEdge } from './Edge'
export { default as CanvasToolbar } from './CanvasToolbar'
export type { CanvasToolbarProps } from './CanvasToolbar'
export { default as WarmNodeCard } from './WarmNodeCard'
export type { WarmNodeCardProps } from './WarmNodeCard'
/** Prefer `@/components/cursor` — thin re-exports keep legacy canvas imports working. */
export { default as VirtualCursor } from '../cursor/VirtualCursor'
export type { VirtualCursorProps, VirtualCursorWireFrom } from '../cursor/VirtualCursor'
export { default as CanvasCursorControlStrip } from '../cursor/CursorControlBar'
