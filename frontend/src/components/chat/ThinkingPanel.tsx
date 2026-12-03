'use client'

import { Icon } from '@iconify/react'
import { AnimatePresence, motion } from 'framer-motion'
import React, { useEffect, useState } from 'react'

import { PRIMARY_EASE } from '@/styles/motion'

import {
    canvasActionBadgeLabel,
    type ThinkingStep,
} from '@/types/agentcanva'

import { usePrefersReducedMotion } from './usePrefersReducedMotion'

export interface ThinkingPanelProps {
    thinking?: string
    steps?: ThinkingStep[]
    /** Default collapsed. */
    defaultOpen?: boolean
    className?: string
}

function statusDotClass(status: string): string {
    const s = status.toLowerCase()
    if (s === 'running' || s === 'pending') return 'bg-[var(--ac-accent)] animate-pulse motion-reduce:animate-none'
    if (s === 'completed' || s === 'success') return 'bg-[var(--ac-success)]'
    if (s === 'failed' || s === 'error' || s === 'cancelled') return 'bg-[var(--ac-danger)]'
    return 'bg-[var(--ac-muted-soft)]'
}

function stepLabel(step: ThinkingStep): string {
    if (step.actionType) {
        return canvasActionBadgeLabel(step.actionType)
    }
    return step.title
}

/**
 * Collapsible "Thinking & Canvas Actions" accordion with animated height.
 */
export default function ThinkingPanel({
    thinking,
    steps,
    defaultOpen = false,
    className = '',
}: ThinkingPanelProps) {
    const [open, setOpen] = useState(defaultOpen)
    const reducedMotion = usePrefersReducedMotion()
    const hasThinking = Boolean(thinking?.trim())
    const hasSteps = Boolean(steps && steps.length > 0)

    useEffect(() => {
        if (defaultOpen) setOpen(true)
    }, [defaultOpen])

    if (!hasThinking && !hasSteps) return null

    const stepCount = steps?.length ?? 0
    const running = steps?.some((s) => {
        const st = s.status.toLowerCase()
        return st === 'running' || st === 'pending'
    })

    return (
        <div
            className={`mb-2 border-b border-[var(--ac-border)] pb-2 ${className}`}
            data-ac-thinking-panel
        >
            <button
                type="button"
                className="flex w-full items-center gap-1.5 text-left text-[12px] font-medium text-[var(--ac-muted)] transition-colors hover:text-[var(--ac-ink)]"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
            >
                <motion.span
                    animate={reducedMotion ? undefined : { rotate: open ? 90 : 0 }}
                    transition={{ duration: 0.2, ease: PRIMARY_EASE }}
                    className="inline-flex shrink-0"
                    style={reducedMotion ? { transform: open ? 'rotate(90deg)' : undefined } : undefined}
                >
                    <Icon icon="lucide:chevron-right" width={14} />
                </motion.span>
                <span>Thinking &amp; Canvas Actions</span>
                {running && (
                    <span className="text-[11px] font-normal text-[#D97757]">
                        {statusHint(steps)}
                    </span>
                )}
                {stepCount > 0 && (
                    <span className="ml-auto tabular-nums text-[11px] text-[var(--ac-muted-soft)]">
                        {stepCount}
                    </span>
                )}
            </button>

            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={reducedMotion ? undefined : { height: 0, opacity: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 0.24, ease: PRIMARY_EASE }}
                        className="overflow-hidden"
                    >
                        <div className="mt-2 space-y-2">
                            {hasThinking && (
                                <pre
                                    className="whitespace-pre-wrap rounded-[var(--ac-radius)] border border-[var(--ac-border)] bg-[var(--ac-elevated)] p-2 font-[family-name:var(--ac-font-mono)] text-[11px] leading-relaxed text-[var(--ac-muted)]"
                                    style={{ fontFamily: 'var(--ac-font-mono)' }}
                                >
                                    {thinking}
                                </pre>
                            )}

                            {hasSteps && (
                                <ul className="space-y-1">
                                    {steps!.map((step, index) => {
                                        const isDone =
                                            step.status.toLowerCase() === 'completed' ||
                                            step.status.toLowerCase() === 'success'
                                        return (
                                            <motion.li
                                                key={step.id ?? `${step.title}-${index}`}
                                                initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                transition={{
                                                    duration: 0.18,
                                                    delay: reducedMotion ? 0 : index * 0.035,
                                                    ease: PRIMARY_EASE,
                                                }}
                                                className="flex items-start gap-2 rounded-[var(--ac-radius)] border border-[var(--ac-border)] bg-[var(--ac-elevated)] px-2 py-1.5 text-[11px] text-[var(--ac-muted)]"
                                            >
                                                {isDone ? (
                                                    <motion.span
                                                        initial={reducedMotion ? false : { scale: 0.8, opacity: 0 }}
                                                        animate={{ scale: 1, opacity: 1 }}
                                                        transition={{ duration: 0.18, ease: PRIMARY_EASE }}
                                                        className="mt-0.5 inline-flex shrink-0 text-[#2E7D5B]"
                                                        aria-hidden
                                                    >
                                                        <Icon icon="lucide:check" width={12} />
                                                    </motion.span>
                                                ) : (
                                                    <span
                                                        className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass(step.status)}`}
                                                        aria-hidden
                                                    />
                                                )}
                                                <span className="min-w-0 flex-1">
                                                    <span className="font-medium text-[var(--ac-ink)]">
                                                        {stepLabel(step)}
                                                    </span>{' '}
                                                    <span className="uppercase tracking-wide opacity-70">
                                                        {step.status}
                                                    </span>
                                                    {step.detail && (
                                                        <div className="mt-0.5 line-clamp-2 opacity-70">
                                                            {step.detail}
                                                        </div>
                                                    )}
                                                </span>
                                            </motion.li>
                                        )
                                    })}
                                </ul>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    )
}

function statusHint(steps?: ThinkingStep[]): string {
    if (!steps?.length) return 'Planning…'
    const active = steps.find((s) => s.status.toLowerCase() === 'running')
    if (active) return 'Running…'
    const pending = steps.find((s) => s.status.toLowerCase() === 'pending')
    if (pending) return 'Planning…'
    return 'Running…'
}
