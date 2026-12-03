'use client'

import { Icon } from '@iconify/react'
import { AnimatePresence, motion } from 'framer-motion'
import React from 'react'

import { PRIMARY_EASE } from '@/styles/motion'
import type { ChatInlineCallout } from '@/services/api'

import { usePrefersReducedMotion } from './usePrefersReducedMotion'

export interface ChatCalloutProps {
    callout?: ChatInlineCallout | null
    /** Plain string fallback when host only has `error`. */
    message?: string | null
    onDismiss?: () => void
}

/**
 * Warm-red (#B83A2D / `--ac-danger`) inline chat callout.
 * Surfaces GEMINI_API_KEY / canvas-plan / empty-canvas failures without a spinner.
 */
export default function ChatCallout({ callout, message, onDismiss }: ChatCalloutProps) {
    const reducedMotion = usePrefersReducedMotion()
    const text = (callout?.message || message || '').trim()
    if (!text) return null

    return (
        <AnimatePresence>
            <motion.div
                key={callout?.kind ?? text.slice(0, 48)}
                role="alert"
                initial={reducedMotion ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: PRIMARY_EASE }}
                className="mx-4 mt-3 flex items-start gap-2.5 rounded-[var(--ac-radius)] border px-3 py-2.5 text-[13px] leading-snug"
                style={{
                    background: 'rgba(184, 58, 45, 0.08)',
                    borderColor: 'rgba(184, 58, 45, 0.35)',
                    color: 'var(--ac-danger, #B83A2D)',
                }}
                data-ac-chat-callout={callout?.kind ?? 'generic'}
            >
                <Icon
                    icon="lucide:alert-circle"
                    width={16}
                    className="mt-0.5 shrink-0"
                    aria-hidden
                />
                <p className="min-w-0 flex-1 font-medium">{text}</p>
                {onDismiss && (
                    <button
                        type="button"
                        onClick={onDismiss}
                        className="shrink-0 rounded p-0.5 text-[var(--ac-danger,#B83A2D)]/70 transition-colors hover:text-[var(--ac-danger,#B83A2D)]"
                        aria-label="Dismiss"
                    >
                        <Icon icon="lucide:x" width={14} />
                    </button>
                )}
            </motion.div>
        </AnimatePresence>
    )
}
