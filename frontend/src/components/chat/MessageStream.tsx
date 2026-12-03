'use client'

import { Icon } from '@iconify/react'
import { AnimatePresence, motion } from 'framer-motion'
import React, { useCallback, useEffect, useRef, useState } from 'react'

import { PRIMARY_EASE } from '@/styles/motion'
import type { ChatMessage, ThinkingStep } from '@/types/agentcanva'

import MessageBubble from './MessageBubble'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

const STATUS_CYCLE = ['Planning…', 'Running…'] as const
const NEAR_BOTTOM_PX = 72

export interface MessageStreamProps {
    messages: ChatMessage[]
    isLoading?: boolean
    loadingMessage?: string | null
    liveSteps?: ThinkingStep[]
    statusMessage?: string | null
    error?: string | null
    onRegenerate?: (message: ChatMessage) => void
    onInspectRun?: (runId: string, message: ChatMessage) => void
    className?: string
}

function messageKey(message: ChatMessage, index: number): string {
    return message.id ?? `${message.role}-${index}-${message.createdAt ?? ''}`
}

/**
 * Scrollable message list — max-w-[720px], smart auto-scroll, Jump to latest.
 */
export default function MessageStream({
    messages,
    isLoading = false,
    loadingMessage,
    liveSteps,
    statusMessage,
    error,
    onRegenerate,
    onInspectRun,
    className = '',
}: MessageStreamProps) {
    const scrollRef = useRef<HTMLDivElement>(null)
    const bottomRef = useRef<HTMLDivElement>(null)
    const stickToBottomRef = useRef(true)
    const knownKeysRef = useRef<Set<string>>(new Set())
    const bootstrappedRef = useRef(false)
    const [showJump, setShowJump] = useState(false)
    const [cycleIndex, setCycleIndex] = useState(0)
    const [revealKeys, setRevealKeys] = useState<Set<string>>(() => new Set())
    const reducedMotion = usePrefersReducedMotion()

    // Mark newly arrived assistant replies for a one-shot progressive reveal.
    // First settled snapshot (history hydrate) is seeded without animation.
    useEffect(() => {
        if (!bootstrappedRef.current) {
            const id = window.setTimeout(() => {
                messages.forEach((m, i) => knownKeysRef.current.add(messageKey(m, i)))
                bootstrappedRef.current = true
            }, 0)
            return () => window.clearTimeout(id)
        }

        const newcomers: string[] = []
        messages.forEach((m, i) => {
            const key = messageKey(m, i)
            if (knownKeysRef.current.has(key)) return
            knownKeysRef.current.add(key)
            const text = (m.content ?? m.message ?? '').trim()
            if (m.role !== 'user' && text) newcomers.push(key)
        })
        if (!newcomers.length) return
        setRevealKeys((prev) => {
            const next = new Set(prev)
            newcomers.forEach((k) => next.add(k))
            return next
        })
    }, [messages])

    useEffect(() => {
        if (!isLoading) {
            setCycleIndex(0)
            return
        }
        const id = window.setInterval(() => {
            setCycleIndex((prev) => (prev + 1) % STATUS_CYCLE.length)
        }, 2000)
        return () => window.clearInterval(id)
    }, [isLoading])

    const updateStickiness = useCallback(() => {
        const el = scrollRef.current
        if (!el) return
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
        const near = distanceFromBottom <= NEAR_BOTTOM_PX
        stickToBottomRef.current = near
        setShowJump(!near)
    }, [])

    const scrollToLatest = useCallback(
        (behavior: ScrollBehavior = 'smooth') => {
            stickToBottomRef.current = true
            setShowJump(false)
            bottomRef.current?.scrollIntoView({
                behavior: reducedMotion ? 'auto' : behavior,
                block: 'end',
            })
        },
        [reducedMotion]
    )

    useEffect(() => {
        if (!stickToBottomRef.current) {
            setShowJump(true)
            return
        }
        scrollToLatest(reducedMotion ? 'auto' : 'smooth')
    }, [messages, isLoading, liveSteps, statusMessage, error, loadingMessage, scrollToLatest, reducedMotion])

    const statusLabel = loadingMessage?.trim() || STATUS_CYCLE[cycleIndex]

    return (
        <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: PRIMARY_EASE }}
            className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
            data-ac-message-stream-root
        >
            <div
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-4"
                style={{
                    background: 'linear-gradient(to bottom, #FAF9F5, transparent)',
                }}
                aria-hidden
            />

            <div
                ref={scrollRef}
                onScroll={updateStickiness}
                className={`flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 ${className}`}
                data-ac-message-stream
            >
                <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3">
                    {messages.map((message, index) => {
                        const key = messageKey(message, index)
                        return (
                            <MessageBubble
                                key={key}
                                message={message}
                                reveal={revealKeys.has(key)}
                                onRegenerate={onRegenerate}
                                onInspectRun={onInspectRun}
                            />
                        )
                    })}

                    {isLoading && (
                        <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2 px-1 py-0.5 text-[12px] font-medium text-[#6B675E]">
                                <span
                                    className="inline-block h-2 w-2 rounded-full bg-[#D97757] animate-pulse motion-reduce:animate-none"
                                    aria-hidden
                                />
                                <div className="relative h-4 overflow-hidden">
                                    <AnimatePresence mode="wait">
                                        <motion.span
                                            key={statusLabel}
                                            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                                            transition={{ duration: 0.2, ease: PRIMARY_EASE }}
                                            className="inline-block"
                                        >
                                            {statusLabel}
                                        </motion.span>
                                    </AnimatePresence>
                                </div>
                            </div>
                            {liveSteps && liveSteps.length > 0 && (
                                <MessageBubble
                                    message={{
                                        role: 'assistant',
                                        message: '',
                                        steps: liveSteps,
                                        thinking: liveSteps.map((s) => `${s.title}: ${s.status}`).join(' → '),
                                    }}
                                    status="loading"
                                    liveSteps={liveSteps}
                                />
                            )}
                        </div>
                    )}

                    {statusMessage && !isLoading && (
                        <MessageBubble
                            message={{
                                role: 'assistant',
                                message: statusMessage,
                            }}
                        />
                    )}

                    {error && !isLoading && (
                        <MessageBubble
                            message={{
                                role: 'assistant',
                                message: `Error: ${error}`,
                            }}
                            status="failed"
                        />
                    )}
                    <div ref={bottomRef} className="h-px shrink-0" aria-hidden />
                </div>
            </div>

            <div
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-4"
                style={{
                    background: 'linear-gradient(to top, #FAF9F5, transparent)',
                }}
                aria-hidden
            />

            <AnimatePresence>
                {showJump && (
                    <motion.button
                        type="button"
                        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reducedMotion ? undefined : { opacity: 0, y: 8 }}
                        transition={{ duration: 0.18, ease: PRIMARY_EASE }}
                        onClick={() => scrollToLatest()}
                        className="absolute bottom-3 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--ac-border)] bg-[var(--ac-elevated)] px-3 py-1.5 text-[12px] font-medium text-[var(--ac-ink)] shadow-[0_4px_14px_rgba(26,25,21,0.1)] transition-colors hover:border-[#D97757] hover:text-[#C46445]"
                        aria-label="Jump to latest"
                    >
                        <Icon icon="lucide:arrow-down" width={14} />
                        Jump to latest
                    </motion.button>
                )}
            </AnimatePresence>
        </motion.div>
    )
}
