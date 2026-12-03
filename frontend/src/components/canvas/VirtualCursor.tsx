'use client'

import React, { useEffect, useState } from 'react'

import styles from './VirtualCursor.module.css'

export interface VirtualCursorWireFrom {
    x: number
    y: number
}

export interface VirtualCursorProps {
    x: number
    y: number
    label: string
    clicking?: boolean
    /** Origin of a dashed connect preview; tip follows the cursor (x, y). */
    wireFrom?: VirtualCursorWireFrom | null
    visible?: boolean
    /** Motion duration in ms. Default 480. */
    moveDurationMs?: number
}

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** Warm terracotta — Subagent 6 owns new components/cursor/*; this file may move. */
const CURSOR_ACCENT = '#D97757'

/**
 * Autonomous Gemini cursor overlay for the ReactFlow canvas wrapper.
 * pointer-events-none so it never intercepts user input after Take Over.
 */
const VirtualCursor: React.FC<VirtualCursorProps> = ({
    x,
    y,
    label,
    clicking = false,
    wireFrom = null,
    visible = true,
    moveDurationMs = 480,
}) => {
    const [pulseKey, setPulseKey] = useState(0)

    useEffect(() => {
        if (clicking) {
            setPulseKey((k) => k + 1)
        }
    }, [clicking, x, y, label])

    if (!visible) return null

    const duration = Math.max(0, moveDurationMs)

    return (
        <div className={styles.root} aria-hidden>
            {wireFrom ? (
                <svg className={styles.wire}>
                    <line
                        x1={wireFrom.x}
                        y1={wireFrom.y}
                        x2={x}
                        y2={y}
                        stroke={CURSOR_ACCENT}
                        strokeWidth={2}
                        strokeDasharray="6 4"
                        strokeLinecap="round"
                    />
                </svg>
            ) : null}

            <div
                className={styles.cursor}
                style={{
                    transform: `translate3d(${x}px, ${y}px, 0)`,
                    transition: duration > 0 ? `transform ${duration}ms ${EASE}` : 'none',
                }}
            >
                {clicking ? <span key={pulseKey} className={styles.pulse} /> : null}

                <svg
                    className={styles.pointer}
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <path
                        d="M5.5 3.2L19.2 12.1L12.4 13.6L9.9 20.8L5.5 3.2Z"
                        fill={CURSOR_ACCENT}
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                    />
                </svg>

                <div className={styles.badge}>{`Gemini · ${label}`}</div>
            </div>
        </div>
    )
}

export default VirtualCursor
