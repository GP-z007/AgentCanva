'use client'

import { Icon } from '@iconify/react'
import { motion } from 'framer-motion'
import React, { useCallback, useState } from 'react'

import { assistantMessageVariants, userMessageVariants } from '@/styles/motion'

import type { ChatMessage, ThinkingStep } from '@/types/agentcanva'

import MarkdownBody, { CopyButton } from './MarkdownBody'
import ProgressiveText from './ProgressiveText'
import ThinkingPanel from './ThinkingPanel'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

export interface MessageBubbleProps {
    message: ChatMessage
    /** Override body text (useful for loading placeholders). */
    body?: string
    status?: 'idle' | 'loading' | 'failed'
    liveSteps?: ThinkingStep[]
    /** Progressive reveal for complete assistant replies. */
    reveal?: boolean
    onRegenerate?: (message: ChatMessage) => void
    onInspectRun?: (runId: string, message: ChatMessage) => void
    className?: string
}

function messageBody(message: ChatMessage, body?: string): string {
    if (typeof body === 'string') return body
    return message.content ?? message.message ?? ''
}

/**
 * Single chat turn — user on warm stone (#F0EEE6), assistant on page cream (#FAF9F5).
 * Hover actions: Copy, Regenerate, Inspect Run.
 */
export default function MessageBubble({
    message,
    body,
    status = 'idle',
    liveSteps,
    reveal = false,
    onRegenerate,
    onInspectRun,
    className = '',
}: MessageBubbleProps) {
    const role = message.role
    const isUser = role === 'user'
    const isLoading = status === 'loading'
    const isFailed = status === 'failed'
    const text = messageBody(message, body)
    const steps = liveSteps ?? message.steps
    const thinking = message.thinking
    const reducedMotion = usePrefersReducedMotion()
    const [hovered, setHovered] = useState(false)

    const surface = isUser
        ? 'bg-[var(--ac-surface)] text-[var(--ac-ink)]'
        : 'bg-[var(--ac-page)] text-[var(--ac-ink)]'
    const border = isFailed ? 'border-[var(--ac-danger)]/40' : 'border-[var(--ac-border)]'

    const messageKey = message.id ?? `${role}-${text.slice(0, 48)}`

    const handleInspect = useCallback(() => {
        if (!message.runId) return
        if (onInspectRun) {
            onInspectRun(message.runId, message)
            return
        }
        window.open(`/trace/${message.runId}`, '_blank', 'noopener,noreferrer')
    }, [message, onInspectRun])

    const showActions = !isUser && !isLoading && !isFailed && Boolean(text.trim())
    const variants = reducedMotion
        ? undefined
        : isUser
          ? userMessageVariants
          : assistantMessageVariants

    const renderBody = (visible: string, meta?: { done: boolean; skip: () => void }) => (
        <div
            onClick={meta && !meta.done ? meta.skip : undefined}
            className={meta && !meta.done ? 'cursor-default' : undefined}
            title={meta && !meta.done ? 'Click to show full reply' : undefined}
        >
            {isLoading ? (
                <div className="flex items-center gap-2 text-[var(--ac-muted)]">
                    <span
                        className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--ac-border)] border-t-[var(--ac-accent)] motion-reduce:animate-none"
                        aria-hidden
                    />
                    <span>{visible.trim() || 'Thinking…'}</span>
                </div>
            ) : isFailed ? (
                <p className="text-[var(--ac-danger)]">{visible || 'Something went wrong.'}</p>
            ) : (
                <MarkdownBody text={visible} />
            )}
            {meta && !meta.done && (
                <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-[#D97757] align-middle motion-reduce:animate-none" aria-hidden />
            )}
        </div>
    )

    return (
        <motion.div
            variants={variants}
            initial={variants ? 'initial' : false}
            animate={variants ? 'animate' : undefined}
            className={`group relative flex w-full min-w-0 ${isUser ? 'justify-end' : 'justify-start'} ${className}`}
            data-role={role}
            data-ac-message
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
        >
            <div
                className={`w-full max-w-[68ch] rounded-[var(--ac-radius)] border px-3.5 py-3 text-[13.5px] leading-[1.6] sm:px-4 ${surface} ${border}`}
                style={{
                    backgroundColor: isUser ? '#F0EEE6' : '#FAF9F5',
                }}
            >
                {!isUser && (
                    <ThinkingPanel
                        thinking={thinking}
                        steps={steps}
                        defaultOpen={isLoading && Boolean(steps?.length)}
                    />
                )}

                {reveal && !isUser && !isLoading && !isFailed ? (
                    <ProgressiveText text={text} enabled messageKey={messageKey}>
                        {(visible, meta) => renderBody(visible, meta)}
                    </ProgressiveText>
                ) : (
                    renderBody(text)
                )}

                {showActions && (
                    <div
                        className={`mt-2 flex flex-wrap items-center gap-1 transition-opacity duration-150 ${
                            hovered ? 'opacity-100' : 'opacity-0 group-focus-within:opacity-100'
                        }`}
                    >
                        <CopyButton text={text} label="Copy" />
                        {onRegenerate && (
                            <button
                                type="button"
                                onClick={() => onRegenerate(message)}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--ac-border)] bg-[var(--ac-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ac-muted)] transition-colors hover:border-[var(--ac-border-hover)] hover:text-[var(--ac-ink)]"
                                aria-label="Regenerate"
                            >
                                <Icon icon="solar:restart-linear" width={11} />
                                <span>Regenerate</span>
                            </button>
                        )}
                        {message.runId && (
                            <button
                                type="button"
                                onClick={handleInspect}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--ac-border)] bg-[var(--ac-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ac-muted)] transition-colors hover:border-[var(--ac-border-hover)] hover:text-[var(--ac-ink)]"
                                aria-label="Inspect Run"
                            >
                                <Icon icon="lucide:scan-search" width={11} />
                                <span>Inspect Run</span>
                            </button>
                        )}
                    </div>
                )}
            </div>
        </motion.div>
    )
}
