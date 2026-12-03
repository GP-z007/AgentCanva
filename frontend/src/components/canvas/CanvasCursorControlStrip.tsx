'use client'

import React from 'react'

import type { CanvasPlaybackSpeed } from '@/types/agentcanva'

interface CanvasCursorControlStripProps {
    speed: CanvasPlaybackSpeed
    onSpeedChange: (speed: CanvasPlaybackSpeed) => void
    onTakeOver: () => void
    onStop: () => void
}

const SPEEDS: CanvasPlaybackSpeed[] = ['1x', '2x', 'instant']

const speedLabel = (s: CanvasPlaybackSpeed) => (s === 'instant' ? 'Instant' : s)

/**
 * Header control strip shown while autonomous cursor playback is active.
 * Warm clay palette — Subagent 6 may relocate cursor chrome to components/cursor.
 */
const CanvasCursorControlStrip: React.FC<CanvasCursorControlStripProps> = ({
    speed,
    onSpeedChange,
    onTakeOver,
    onStop,
}) => {
    return (
        <div
            className="absolute left-1/2 top-3 z-[55] flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 border border-[#E5E0D5] bg-[#FFFFFF] px-2 py-1.5 sm:top-4 sm:gap-2 sm:px-3"
            style={{
                borderRadius: 8,
                pointerEvents: 'auto',
                boxShadow: '0 1px 3px rgba(26, 25, 21, 0.05)',
                fontFamily: 'var(--ac-font-ui, Inter, sans-serif)',
            }}
            role="toolbar"
            aria-label="Autonomous cursor controls"
        >
            <span className="text-[11px] font-medium text-[#6B675E]">Speed</span>
            <div
                className="flex items-center"
                role="group"
                aria-label="Playback speed"
                style={{ border: '1px solid #E5E0D5', borderRadius: 6, overflow: 'hidden' }}
            >
                {SPEEDS.map((s) => {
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
                                fontFamily: 'inherit',
                                background: active ? '#D97757' : '#FFFFFF',
                                color: active ? '#FFFFFF' : '#1A1915',
                                border: 'none',
                                borderRight: s !== 'instant' ? '1px solid #E5E0D5' : 'none',
                            }}
                        >
                            {speedLabel(s)}
                        </button>
                    )
                })}
            </div>
            <div className="mx-0.5 hidden h-4 w-px bg-[#E5E0D5] sm:block" aria-hidden />
            <button
                type="button"
                onClick={onTakeOver}
                className="min-h-9 px-2.5 py-1.5 text-[11px] font-medium text-[#1A1915] transition-colors hover:bg-[#F0EEE6] sm:min-h-0 sm:py-1"
                style={{
                    borderRadius: 6,
                    fontFamily: 'inherit',
                    background: '#FFFFFF',
                    border: '1px solid #E5E0D5',
                }}
            >
                Take Over
            </button>
            <button
                type="button"
                onClick={onStop}
                className="min-h-9 px-2.5 py-1.5 text-[11px] font-medium transition-colors hover:bg-[#F7EBE6] sm:min-h-0 sm:py-1"
                style={{
                    borderRadius: 6,
                    fontFamily: 'inherit',
                    color: '#B83A2D',
                    background: '#FFFFFF',
                    border: '1px solid #E5E0D5',
                }}
            >
                Stop
            </button>
        </div>
    )
}

export default CanvasCursorControlStrip
