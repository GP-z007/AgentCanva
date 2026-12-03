'use client'

import { AnimatePresence, motion } from 'framer-motion'
import React from 'react'

import { PRIMARY_EASE } from '@/styles/motion'

import type { CursorPlaybackSpeed } from '@/types/agentcanva'

export interface CursorControlBarProps {
    speed: CursorPlaybackSpeed
    onSpeedChange: (speed: CursorPlaybackSpeed) => void
    onTakeOver: () => void
    /** Optional secondary stop (same as Take Over when omitted). */
    onStop?: () => void
    visible?: boolean
    className?: string
}

const SPEEDS: CursorPlaybackSpeed[] = ['1x', '2x', 'instant']

const speedLabel = (s: CursorPlaybackSpeed) => (s === 'instant' ? 'Instant' : s)

/**
 * Floating top-center control bar shown while Gemini is driving the canvas.
 * Speed toggle (1x / 2x / Instant) + warm-red Take Over (#B83A2D).
 */
const CursorControlBar: React.FC<CursorControlBarProps> = ({
    speed,
    onSpeedChange,
    onTakeOver,
    onStop,
    visible = true,
    className,
}) => {
    return (
        <AnimatePresence>
            {visible && (
                <motion.div
                    initial={{ opacity: 0, y: -16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    transition={{ duration: 0.22, ease: PRIMARY_EASE }}
                    className={
                        className ??
                        'absolute left-1/2 top-3 z-[55] flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 px-2 py-1.5 sm:top-4 sm:gap-2 sm:px-3'
                    }
            style={{
                borderRadius: 8,
                pointerEvents: 'auto',
                background: 'var(--ac-elevated, #FFFFFF)',
                border: '1px solid var(--ac-border, #E5E0D5)',
                boxShadow: 'var(--ac-shadow-soft, 0 1px 3px rgba(26, 25, 21, 0.05))',
            }}
            role="toolbar"
            aria-label="Autonomous cursor controls"
        >
            <span
                className="text-[11px] font-medium"
                style={{
                    fontFamily: "var(--ac-font-ui, 'Inter', sans-serif)",
                    color: 'var(--ac-muted, #6B675E)',
                }}
            >
                Speed
            </span>
            <div
                className="flex items-center overflow-hidden"
                role="group"
                aria-label="Playback speed"
                style={{
                    border: '1px solid var(--ac-border, #E5E0D5)',
                    borderRadius: 8,
                }}
            >
                {SPEEDS.map((s, i) => {
                    const active = speed === s
                    return (
                        <button
                            key={s}
                            type="button"
                            onClick={() => onSpeedChange(s)}
                            aria-pressed={active}
                            className="min-h-9 px-2.5 py-1.5 text-[11px] font-medium transition-colors sm:min-h-0 sm:py-1"
                            style={{
                                borderRadius: 0,
                                fontFamily: "var(--ac-font-ui, 'Inter', sans-serif)",
                                background: active ? 'var(--ac-accent, #D97757)' : 'var(--ac-elevated, #FFFFFF)',
                                color: active ? '#FFFFFF' : 'var(--ac-ink, #1A1915)',
                                border: 'none',
                                borderRight:
                                    i < SPEEDS.length - 1
                                        ? '1px solid var(--ac-border, #E5E0D5)'
                                        : 'none',
                                cursor: 'pointer',
                            }}
                        >
                            {speedLabel(s)}
                        </button>
                    )
                })}
            </div>
            <div
                className="mx-0.5 hidden h-4 w-px sm:block"
                style={{ background: 'var(--ac-border, #E5E0D5)' }}
                aria-hidden
            />
            <button
                type="button"
                onClick={onTakeOver}
                className="min-h-9 px-2.5 py-1.5 text-[11px] font-medium transition-colors sm:min-h-0 sm:py-1"
                style={{
                    borderRadius: 8,
                    fontFamily: "var(--ac-font-ui, 'Inter', sans-serif)",
                    color: '#FFFFFF',
                    background: 'var(--ac-danger, #B83A2D)',
                    border: '1px solid var(--ac-danger, #B83A2D)',
                    cursor: 'pointer',
                }}
            >
                Take Over
            </button>
            {onStop ? (
                <button
                    type="button"
                    onClick={onStop}
                    className="min-h-9 px-2.5 py-1.5 text-[11px] font-medium transition-colors sm:min-h-0 sm:py-1"
                    style={{
                        borderRadius: 8,
                        fontFamily: "var(--ac-font-ui, 'Inter', sans-serif)",
                        color: 'var(--ac-danger, #B83A2D)',
                        background: 'var(--ac-elevated, #FFFFFF)',
                        border: '1px solid var(--ac-border, #E5E0D5)',
                        cursor: 'pointer',
                    }}
                >
                    Stop
                </button>
            ) : null}
                </motion.div>
            )}
        </AnimatePresence>
    )
}

export default CursorControlBar
