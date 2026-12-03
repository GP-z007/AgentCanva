'use client'

import { Icon } from '@iconify/react'
import { AnimatePresence, motion } from 'framer-motion'
import React, { useCallback, useState } from 'react'

import type { ChatInlineCallout } from '@/services/api'
import { PRIMARY_EASE } from '@/styles/motion'

import {
    GEMINI_DEFAULT_MODEL,
    type ChatAttachment,
    type ChatMessage,
    type GeminiModelId,
    type ThinkingStep,
} from '@/types/agentcanva'

import ChatCallout from './ChatCallout'
import ChatEmptyState from './ChatEmptyState'
import Composer from './Composer'
import { CHAT_PANE_WIDTH } from './constants'
import MessageStream from './MessageStream'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

export interface ChatPaneProps {
    messages?: ChatMessage[]
    isLoading?: boolean
    loadingMessage?: string | null
    liveSteps?: ThinkingStep[]
    statusMessage?: string | null
    error?: string | null
    /** Structured warm-red callout (preferred over plain `error` when available). */
    callout?: ChatInlineCallout | null
    onDismissCallout?: () => void
    disabled?: boolean
    placeholder?: string
    /** Pane width — defaults to ~42% for the left chat column. */
    width?: string | number
    model?: GeminiModelId
    onModelChange?: (model: GeminiModelId) => void
    /** Primary send handler for Phase 2 store wiring. */
    onSend?: (message: string, attachments: ChatAttachment[]) => void | Promise<void>
    /** Stop / interrupt while busy. */
    onStop?: () => void
    /** Regenerate the last assistant turn. */
    onRegenerate?: (message: ChatMessage) => void
    /** Open run inspector / trace. */
    onInspectRun?: (runId: string, message: ChatMessage) => void
    /** Fired when the user picks files (before / in addition to send). */
    onAttach?: (attachments: ChatAttachment[]) => void
    onChipSelect?: (prompt: string) => void
    onClear?: () => void
    className?: string
    /** Show clear control when there are messages. */
    showClear?: boolean
    /** Collapse the chat pane (moved from canvas chrome). */
    onHideChat?: () => void
}

/**
 * Left chat panel (~42%) — Claude-like warm theme.
 * Empty → active: Newsreader greeting exits; composer stays pinned bottom.
 */
export default function ChatPane({
    messages = [],
    isLoading = false,
    loadingMessage = null,
    liveSteps,
    statusMessage = null,
    error = null,
    callout = null,
    onDismissCallout,
    disabled = false,
    placeholder = 'Message Gemini…',
    width = CHAT_PANE_WIDTH,
    model: controlledModel,
    onModelChange,
    onSend,
    onStop,
    onRegenerate,
    onInspectRun,
    onAttach,
    onChipSelect,
    onClear,
    className = '',
    showClear = true,
    onHideChat,
}: ChatPaneProps) {
    const [internalModel, setInternalModel] = useState<GeminiModelId>(GEMINI_DEFAULT_MODEL)
    const model = controlledModel ?? internalModel
    const reducedMotion = usePrefersReducedMotion()

    const handleModelChange = useCallback(
        (next: GeminiModelId) => {
            if (controlledModel === undefined) setInternalModel(next)
            onModelChange?.(next)
        },
        [controlledModel, onModelChange]
    )

    const handleChipSelect = useCallback(
        (prompt: string) => {
            if (onChipSelect) {
                onChipSelect(prompt)
                return
            }
            if (onSend) {
                void onSend(prompt, [])
            }
        },
        [onChipSelect, onSend]
    )

    const hasCallout = Boolean(callout?.message || error)
    const isEmpty =
        messages.length === 0 && !isLoading && !hasCallout && !statusMessage

    return (
        <aside
            className={`relative flex h-full min-h-0 flex-col border-r border-[var(--ac-border)] bg-[var(--ac-page)] ${className}`}
            style={{
                width: typeof width === 'number' ? `${width}px` : width,
                minWidth: 280,
                maxWidth: '100%',
                backgroundColor: '#FAF9F5',
                fontFamily: 'var(--ac-font-ui)',
            }}
            data-ac-chat-pane
            aria-label="Agent chat"
        >
            {(onHideChat || (showClear && messages.length > 0 && onClear)) && (
                <div className="flex h-9 shrink-0 items-center justify-end gap-1 border-b border-[var(--ac-border)] px-2">
                    {showClear && messages.length > 0 && onClear && (
                        <button
                            type="button"
                            onClick={onClear}
                            className="rounded-md px-2 py-1 text-[11px] font-medium text-[var(--ac-muted)] transition-colors hover:bg-[var(--ac-surface,#F5F3EC)] hover:text-[var(--ac-ink)]"
                            aria-label="Clear chat history"
                        >
                            Clear
                        </button>
                    )}
                    {onHideChat && (
                        <button
                            type="button"
                            onClick={onHideChat}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ac-muted)] transition-colors hover:bg-[var(--ac-surface,#F5F3EC)] hover:text-[var(--ac-ink)]"
                            aria-label="Hide chat"
                            title="Hide chat"
                        >
                            <Icon icon="lucide:panel-left-close" width={16} />
                        </button>
                    )}
                </div>
            )}

            {!isLoading && hasCallout && (
                <ChatCallout
                    callout={callout}
                    message={callout ? null : error}
                    onDismiss={onDismissCallout}
                />
            )}

            <div className="relative flex min-h-0 flex-1 flex-col">
                <AnimatePresence mode="wait">
                    {isEmpty ? (
                        <ChatEmptyState
                            key="empty"
                            disabled={disabled || isLoading}
                            onChipSelect={handleChipSelect}
                        />
                    ) : (
                        <MessageStream
                            key="stream"
                            messages={messages}
                            isLoading={isLoading}
                            loadingMessage={loadingMessage}
                            liveSteps={liveSteps}
                            statusMessage={statusMessage}
                            // Prefer dedicated ChatCallout strip; avoid duplicate "Error:" bubble.
                            error={hasCallout ? null : error}
                            onRegenerate={onRegenerate}
                            onInspectRun={onInspectRun}
                        />
                    )}
                </AnimatePresence>
            </div>

            <motion.div
                layout={!reducedMotion}
                transition={{ duration: 0.28, ease: PRIMARY_EASE }}
                className="shrink-0"
            >
                <Composer
                    disabled={disabled}
                    isLoading={isLoading}
                    placeholder={placeholder}
                    model={model}
                    onModelChange={handleModelChange}
                    onSend={onSend}
                    onStop={onStop}
                    onAttach={onAttach}
                />
            </motion.div>
        </aside>
    )
}
