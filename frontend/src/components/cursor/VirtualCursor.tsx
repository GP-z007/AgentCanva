'use client'

import React, { useEffect, useState } from 'react'

import type { CursorState, VirtualCursorWire } from '@/types/agentcanva'

import { CURSOR_POINTER_HOTSPOT, overlayTipToCursorOrigin } from './cursorViewport'
import styles from './VirtualCursor.module.css'

export const CURSOR_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
export const CURSOR_MOVE_MS = 480
export const CURSOR_TERRACOTTA = '#D97757'

export interface VirtualCursorWireFrom {
    x: number
    y: number
}

export interface VirtualCursorProps {
    /** Tip target in overlay CSS px (wrapper-relative). Hotspot is applied internally. */
    x: number
    y: number
    /** Action fragment shown as `Gemini · {action}` */
    label: string
    clicking?: boolean
    /** Origin of a dashed connect preview; tip follows the cursor (x, y). */
    wireFrom?: VirtualCursorWireFrom | null
    /** Full wire override (from → to). Takes precedence over wireFrom. */
    connectWire?: VirtualCursorWire | null
    visible?: boolean
    /** Motion duration in ms. Default 480. Instant speed passes 0. */
    moveDurationMs?: number
    /**
     * When true (default), (x, y) are tip targets and the SVG hotspot is subtracted.
     * Set false only if the host already applied `overlayTipToCursorOrigin`.
     */
    tipAnchored?: boolean
}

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
    connectWire = null,
    visible = true,
    moveDurationMs = CURSOR_MOVE_MS,
    tipAnchored = true,
}) => {
    const [pulseKey, setPulseKey] = useState(0)

    useEffect(() => {
        if (clicking) {
            setPulseKey((k) => k + 1)
        }
    }, [clicking, x, y, label])

    if (!visible) return null

    const duration = Math.max(0, moveDurationMs)
    const origin = tipAnchored ? overlayTipToCursorOrigin({ x, y }) : { x, y }
    const wireStart = connectWire?.from ?? wireFrom
    const wireEnd = connectWire?.to ?? (wireFrom ? { x, y } : null)

    return (
        <div className={styles.root} aria-hidden>
            {wireStart && wireEnd ? (
                <svg className={styles.wire}>
                    <line
                        x1={wireStart.x}
                        y1={wireStart.y}
                        x2={wireEnd.x}
                        y2={wireEnd.y}
                        stroke={CURSOR_TERRACOTTA}
                        strokeWidth={2}
                        strokeDasharray="6 4"
                        strokeLinecap="round"
                    />
                </svg>
            ) : null}

            <div
                className={styles.cursor}
                style={{
                    transform: `translate3d(${origin.x}px, ${origin.y}px, 0)`,
                    transition: duration > 0 ? `transform ${duration}ms ${CURSOR_EASE}` : 'none',
                }}
            >
                {clicking ? (
                    <span
                        key={pulseKey}
                        className={styles.pulse}
                        style={{
                            left: CURSOR_POINTER_HOTSPOT.x - 10,
                            top: CURSOR_POINTER_HOTSPOT.y - 10,
                        }}
                    />
                ) : null}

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
                        fill={CURSOR_TERRACOTTA}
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

/** Convenience: render from a CursorState / VirtualCursorVisualState bag. */
export function VirtualCursorFromState({
    state,
    moveDurationMs,
}: {
    state: CursorState
    moveDurationMs?: number
}) {
    return (
        <VirtualCursor
            x={state.x}
            y={state.y}
            label={state.actionLabel}
            clicking={state.pulsing}
            connectWire={state.connectWire}
            visible={state.visible}
            moveDurationMs={moveDurationMs}
        />
    )
}

export default VirtualCursor
