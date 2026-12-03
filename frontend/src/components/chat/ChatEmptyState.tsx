'use client'

import { motion } from 'framer-motion'
import React from 'react'

import { PRIMARY_EASE } from '@/styles/motion'

import {
    CHAT_EMPTY_GREETING,
    CHAT_STARTER_CHIPS,
    type ChatStarterChip,
} from './constants'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

export interface ChatEmptyStateProps {
    greeting?: string
    chips?: readonly string[]
    disabled?: boolean
    onChipSelect?: (prompt: string) => void
    className?: string
}

/**
 * Newsreader empty-state greeting + warm-stone starter chips.
 * Exits upward when the thread becomes active.
 */
export default function ChatEmptyState({
    greeting = CHAT_EMPTY_GREETING,
    chips = CHAT_STARTER_CHIPS,
    disabled = false,
    onChipSelect,
    className = '',
}: ChatEmptyStateProps) {
    const reducedMotion = usePrefersReducedMotion()

    return (
        <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={
                reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -18, filter: 'blur(2px)', transition: { duration: 0.22, ease: PRIMARY_EASE } }
            }
            transition={{ duration: 0.28, ease: PRIMARY_EASE }}
            className={`flex h-full min-h-[220px] flex-col items-center justify-center px-5 py-8 text-center ${className}`}
            data-ac-chat-empty
        >
            <h2
                className="max-w-[18rem] text-[1.35rem] font-normal leading-snug tracking-[-0.01em] text-[var(--ac-ink)] sm:max-w-[22rem] sm:text-[1.5rem]"
                style={{ fontFamily: 'var(--ac-font-display)' }}
            >
                {greeting}
            </h2>

            <div className="mt-6 flex max-w-md flex-wrap items-center justify-center gap-2">
                {chips.map((chip, index) => (
                    <motion.button
                        key={chip}
                        type="button"
                        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                            duration: 0.22,
                            delay: reducedMotion ? 0 : index * 0.05,
                            ease: PRIMARY_EASE,
                        }}
                        whileHover={reducedMotion ? undefined : { y: -1 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                        disabled={disabled || !onChipSelect}
                        onClick={() => onChipSelect?.(chip)}
                        className="max-w-full rounded-full border border-[#E5E0D5] bg-[#F0EEE6] px-3 py-1.5 text-left text-[12px] leading-snug text-[var(--ac-ink)] shadow-[0_2px_8px_rgba(26,25,21,0.04),0_1px_2px_rgba(26,25,21,0.06)] transition-colors hover:border-[#D4CEC1] hover:bg-[var(--ac-accent-tint)] disabled:cursor-not-allowed disabled:opacity-50"
                        style={{
                            fontFamily: 'var(--ac-font-ui)',
                        }}
                        aria-label={`Use starter: ${chip}`}
                    >
                        <span className="line-clamp-2">{chip}</span>
                    </motion.button>
                ))}
            </div>
        </motion.div>
    )
}

export type { ChatStarterChip }
