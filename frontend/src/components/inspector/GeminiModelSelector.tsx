import React from 'react'

import {
    GEMINI_DEFAULT_MODEL,
    GEMINI_MODELS,
    type GeminiModelId,
} from '@/types/agentcanva'

import styles from './NodeInspector.module.css'

export interface GeminiModelSelectorProps {
    value?: GeminiModelId | string | null
    onChange?: (model: GeminiModelId) => void
    disabled?: boolean
    className?: string
}

/** Normalize legacy `gemini/...` ids and unknown strings to a GeminiModelId. */
export function normalizeGeminiModelId(raw?: string | null): GeminiModelId {
    if (!raw) return GEMINI_DEFAULT_MODEL
    const stripped = raw.includes('/') ? raw.split('/').pop() || raw : raw
    if ((GEMINI_MODELS as readonly string[]).includes(stripped)) {
        return stripped as GeminiModelId
    }
    return GEMINI_DEFAULT_MODEL
}

/**
 * Gemini-only model pills (`gemini-2.5-flash` | `gemini-2.5-pro`).
 * Prop-wired for Phase 2; no OpenAI/Anthropic options.
 */
export function GeminiModelSelector({
    value,
    onChange,
    disabled = false,
    className,
}: GeminiModelSelectorProps) {
    const selected = normalizeGeminiModelId(value)

    return (
        <div className={[styles.modelRow, className].filter(Boolean).join(' ')} role="radiogroup" aria-label="Gemini model">
            {GEMINI_MODELS.map((model) => {
                const active = model === selected
                return (
                    <button
                        key={model}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={disabled}
                        className={[styles.modelPill, active ? styles.modelPillActive : ''].join(' ')}
                        onClick={() => {
                            if (!disabled && onChange) onChange(model)
                        }}
                    >
                        {model}
                    </button>
                )
            })}
        </div>
    )
}

export default GeminiModelSelector
