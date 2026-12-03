'use client'

import React, { useMemo } from 'react'

import type { CanvasNodeData, NodeRunStatus } from '@/types/agentcanva'

import styles from './WarmNodeCard.module.css'

export interface WarmNodeCardProps {
    title?: string
    /** Short type label shown in the terracotta/stone badge */
    badge?: string
    /** Badge tone — terracotta for AI, stone for logic/IO */
    badgeTone?: 'terracotta' | 'stone'
    status?: NodeRunStatus
    outputPreview?: string
    error?: string
    latencyMs?: number
    selected?: boolean
    children?: React.ReactNode
    className?: string
    style?: React.CSSProperties
    /** Optional full node data bag (agentcanva CanvasNodeData) */
    data?: CanvasNodeData
}

function normalizeStatus(status?: NodeRunStatus): string {
    return String(status || '').toUpperCase()
}

function statusDotColor(status: string): string {
    switch (status) {
        case 'RUNNING':
            return 'var(--ac-accent, #D97757)'
        case 'COMPLETED':
            return 'var(--ac-success, #2E7D5B)'
        case 'FAILED':
            return 'var(--ac-danger, #B83A2D)'
        case 'PENDING':
        case 'PAUSED':
            return '#C4A35A'
        case 'CANCELLED':
        case 'CANCELED':
            return 'var(--ac-stone, #8C877B)'
        default:
            return 'var(--ac-border, #E5E0D5)'
    }
}

function borderForStatus(status: string, selected?: boolean): { color: string; width: number } {
    switch (status) {
        case 'RUNNING':
            return { color: 'var(--ac-accent, #D97757)', width: 2 }
        case 'COMPLETED':
            return { color: 'var(--ac-success, #2E7D5B)', width: 2 }
        case 'FAILED':
            return { color: 'var(--ac-danger, #B83A2D)', width: 2 }
        default:
            if (selected) return { color: 'var(--ac-accent, #D97757)', width: 2 }
            return { color: 'var(--ac-border, #E5E0D5)', width: 1 }
    }
}

/**
 * Presentational warm node card for the live execution canvas.
 * Used by canvas chrome / Phase 2 wrappers; existing ReactFlow nodes
 * pick up the same visual language via canvasWarm.module.css.
 */
const WarmNodeCard: React.FC<WarmNodeCardProps> = ({
    title,
    badge,
    badgeTone = 'terracotta',
    status,
    outputPreview,
    error,
    latencyMs,
    selected,
    children,
    className,
    style,
    data,
}) => {
    const resolvedTitle = title ?? data?.title ?? data?.label ?? 'Node'
    const resolvedBadge = badge ?? data?.acronym ?? data?.category ?? data?.nodeType ?? data?.node_type ?? 'NODE'
    const resolvedStatus = normalizeStatus(status ?? data?.taskStatus ?? data?.status)
    const resolvedPreview =
        outputPreview ??
        data?.outputPreview ??
        (typeof data?.run === 'string'
            ? data.run
            : data?.run != null
              ? JSON.stringify(data.run, null, 2)
              : undefined)
    const resolvedError = error ?? data?.error
    const resolvedLatency = latencyMs ?? data?.latencyMs
    const border = borderForStatus(resolvedStatus, selected)
    const tone = badgeTone === 'stone' ? 'stone' : 'terracotta'

    const cardStyle = useMemo(
        () =>
            ({
                background: 'var(--ac-elevated, #FFFFFF)',
                borderStyle: 'solid',
                borderWidth: border.width,
                borderColor: border.color,
                borderRadius: 'var(--ac-radius, 8px)',
                boxShadow: 'var(--ac-shadow-soft, 0 1px 3px rgba(26, 25, 21, 0.05))',
                color: 'var(--ac-ink, #1A1915)',
                minWidth: 200,
                maxWidth: 320,
                overflow: 'hidden',
                ...style,
            }) as React.CSSProperties,
        [border.color, border.width, style]
    )

    const badgeStyle: React.CSSProperties =
        tone === 'stone'
            ? {
                  background: 'var(--ac-stone-tint, #F0EEE6)',
                  color: 'var(--ac-muted, #6B675E)',
                  border: '1px solid var(--ac-border, #E5E0D5)',
              }
            : {
                  background: 'var(--ac-accent-tint, #F7EBE6)',
                  color: 'var(--ac-accent-hover, #C46445)',
                  border: '1px solid transparent',
              }

    return (
        <div
            className={[styles.card, className].filter(Boolean).join(' ')}
            data-warm-node-card
            data-status={resolvedStatus || undefined}
            style={cardStyle}
        >
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 12px 8px',
                }}
            >
                <span
                    aria-hidden
                    title={resolvedStatus || 'idle'}
                    className={[
                        styles.statusDot,
                        resolvedStatus === 'RUNNING' ? styles.statusDotRunning : '',
                    ]
                        .filter(Boolean)
                        .join(' ')}
                    style={{
                        background: statusDotColor(resolvedStatus),
                    }}
                />
                <span
                    style={{
                        ...badgeStyle,
                        fontSize: 10,
                        fontWeight: 600,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        padding: '2px 7px',
                        borderRadius: 6,
                        flexShrink: 0,
                        fontFamily: 'var(--ac-font-ui, Inter, sans-serif)',
                    }}
                >
                    {String(resolvedBadge).slice(0, 12)}
                </span>
                <span
                    style={{
                        flex: 1,
                        fontSize: 13,
                        fontWeight: 600,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontFamily: 'var(--ac-font-ui, Inter, sans-serif)',
                    }}
                >
                    {resolvedTitle}
                </span>
                {resolvedLatency != null && Number.isFinite(resolvedLatency) ? (
                    <span
                        style={{
                            fontSize: 10,
                            color: 'var(--ac-muted, #6B675E)',
                            fontFamily: 'var(--ac-font-mono, monospace)',
                        }}
                    >
                        {Math.round(resolvedLatency)}ms
                    </span>
                ) : null}
            </div>

            {children ? <div style={{ padding: '0 12px 10px' }}>{children}</div> : null}

            {resolvedError ? (
                <div
                    style={{
                        margin: '0 12px 10px',
                        padding: '6px 8px',
                        borderRadius: 6,
                        background: 'rgba(184, 58, 45, 0.08)',
                        color: 'var(--ac-danger, #B83A2D)',
                        fontSize: 11,
                        lineHeight: 1.4,
                        fontFamily: 'var(--ac-font-mono, monospace)',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                    }}
                >
                    {resolvedError}
                </div>
            ) : null}

            {resolvedPreview && !resolvedError ? (
                <div
                    className={styles.outputPreview}
                    data-live-output-preview
                    title={resolvedPreview}
                >
                    {resolvedPreview}
                </div>
            ) : null}
        </div>
    )
}

export default WarmNodeCard
