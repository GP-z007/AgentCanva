/**
 * AgentCanva chat pane — Claude / ChatGPT-like left column.
 * Prefer `ChatPane` + callbacks over the legacy `Chat` wrapper when wiring new hosts.
 */

export { default as ChatPane } from './ChatPane'
export type { ChatPaneProps } from './ChatPane'

export { default as ChatCallout } from './ChatCallout'
export type { ChatCalloutProps } from './ChatCallout'

export { default as Composer } from './Composer'
export type { ComposerProps } from './Composer'

export { default as ChatEmptyState } from './ChatEmptyState'
export type { ChatEmptyStateProps } from './ChatEmptyState'

export { default as MessageBubble } from './MessageBubble'
export type { MessageBubbleProps } from './MessageBubble'

export { default as MessageStream } from './MessageStream'
export type { MessageStreamProps } from './MessageStream'

export { default as ThinkingPanel } from './ThinkingPanel'
export type { ThinkingPanelProps } from './ThinkingPanel'

export { default as MarkdownBody } from './MarkdownBody'
export { default as ProgressiveText } from './ProgressiveText'
export { usePrefersReducedMotion } from './usePrefersReducedMotion'

export {
    CHAT_EMPTY_GREETING,
    CHAT_PANE_WIDTH,
    CHAT_STARTER_CHIPS,
} from './constants'
export type { ChatStarterChip } from './constants'

export { default as Chat } from './Chat'
export type { ChatCanvasControl } from './Chat'

/** Legacy exports kept for existing imports. */
export { default as MessageCard } from './MessageCard'
export { default as PromptInput } from './PromptInput'
export { default as PromptInputWithRegenerateButton } from './PromptInputWithRegenerateButton'
