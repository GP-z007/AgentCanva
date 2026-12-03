'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'

import { usePrefersReducedMotion } from './usePrefersReducedMotion'

export interface ProgressiveTextProps {
    text: string
    /** When false, show full text immediately. */
    enabled?: boolean
    /** Stable id so remounts of the same message don't re-animate. */
    messageKey?: string
    /** ms between word chunks. */
    chunkIntervalMs?: number
    /** Words revealed per tick. */
    wordsPerChunk?: number
    className?: string
    children: (visibleText: string, meta: { done: boolean; skip: () => void }) => React.ReactNode
}

/**
 * Progressive word/chunk reveal for full-string assistant replies.
 * Interruptible via `skip()` (e.g. click, Stop, or reduced motion).
 */
export default function ProgressiveText({
    text,
    enabled = true,
    messageKey,
    chunkIntervalMs = 28,
    wordsPerChunk = 3,
    className,
    children,
}: ProgressiveTextProps) {
    const reducedMotion = usePrefersReducedMotion()
    const shouldAnimate = enabled && !reducedMotion && text.length > 0
    const [visibleCount, setVisibleCount] = useState(shouldAnimate ? 0 : Number.POSITIVE_INFINITY)
    const [done, setDone] = useState(!shouldAnimate)
    const wordsRef = useRef<string[]>([])
    const skipRef = useRef(false)

    const words = React.useMemo(() => {
        if (!text) return []
        return text.match(/\S+\s*|\s+/g) ?? [text]
    }, [text])

    wordsRef.current = words

    const skip = useCallback(() => {
        skipRef.current = true
        setVisibleCount(Number.POSITIVE_INFINITY)
        setDone(true)
    }, [])

    useEffect(() => {
        skipRef.current = false
        if (!shouldAnimate) {
            setVisibleCount(Number.POSITIVE_INFINITY)
            setDone(true)
            return
        }
        setVisibleCount(0)
        setDone(false)

        let index = 0
        const id = window.setInterval(() => {
            if (skipRef.current) {
                window.clearInterval(id)
                return
            }
            index = Math.min(index + wordsPerChunk, wordsRef.current.length)
            setVisibleCount(index)
            if (index >= wordsRef.current.length) {
                setDone(true)
                window.clearInterval(id)
            }
        }, chunkIntervalMs)

        return () => window.clearInterval(id)
        // Re-run when the message identity or full text changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [messageKey, text, shouldAnimate, chunkIntervalMs, wordsPerChunk])

    const visibleText =
        visibleCount >= words.length ? text : words.slice(0, Math.max(0, visibleCount)).join('')

    return (
        <div className={className} data-ac-progressive={done ? 'done' : 'revealing'}>
            {children(visibleText, { done, skip })}
        </div>
    )
}
