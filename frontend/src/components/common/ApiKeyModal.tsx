import { AnimatePresence, motion } from 'framer-motion'
import React, { useCallback, useEffect, useId, useState } from 'react'

import { modalScaleVariants, popoverScaleVariants, PRIMARY_EASE } from '@/styles/motion'
import { GEMINI_API_KEY_ENV } from '@/types/agentcanva'

import styles from './ApiKeyModal.module.css'

export type ApiKeyPresentation = 'popover' | 'modal'

export interface ApiKeyModalProps {
    /**
     * Controlled open state. When omitted, the compact status trigger
     * manages open/close internally (useful as a top-bar control).
     */
    isOpen?: boolean
    onOpenChange?: (open: boolean) => void
    /** Whether a GEMINI_API_KEY is already configured (masked or present). */
    hasKey?: boolean
    /** Masked / placeholder value from env-mgmt (e.g. `sk-***`). */
    maskedValue?: string
    /** Controlled draft value; omit for internal draft state. */
    value?: string
    onChange?: (value: string) => void
    /** Persist key — Phase 2 wires to env-mgmt / services/api. */
    onSave?: (value: string) => void | Promise<void>
    /** Clear key — Phase 2 wires to DELETE /env-mgmt/GEMINI_API_KEY. */
    onClear?: () => void | Promise<void>
    isSaving?: boolean
    error?: string | null
    /** Show the compact top-bar status chip (default true). */
    showTrigger?: boolean
    /** `popover` anchors under the trigger; `modal` centers on screen. */
    presentation?: ApiKeyPresentation
    className?: string
    triggerClassName?: string
}

function resolveHasKey(hasKey: boolean | undefined, maskedValue?: string, value?: string): boolean {
    if (typeof hasKey === 'boolean') return hasKey
    if (value && value.trim()) return true
    if (maskedValue && maskedValue.trim()) return true
    return false
}

/**
 * Compact GEMINI_API_KEY status indicator + popover/modal.
 * Gemini only — no OpenAI / Anthropic fields. Prop-wired for Phase 2.
 */
export function ApiKeyModal({
    isOpen: controlledOpen,
    onOpenChange,
    hasKey,
    maskedValue = '',
    value: controlledValue,
    onChange,
    onSave,
    onClear,
    isSaving = false,
    error = null,
    showTrigger = true,
    presentation = 'popover',
    className,
    triggerClassName,
}: ApiKeyModalProps) {
    const titleId = useId()
    const [internalOpen, setInternalOpen] = useState(false)
    const [internalValue, setInternalValue] = useState('')
    const [busy, setBusy] = useState(false)

    const isOpen = controlledOpen ?? internalOpen
    const draft = controlledValue ?? internalValue
    const keyPresent = resolveHasKey(hasKey, maskedValue, controlledValue)
    const saving = isSaving || busy

    const setOpen = useCallback(
        (open: boolean) => {
            if (controlledOpen === undefined) setInternalOpen(open)
            onOpenChange?.(open)
        },
        [controlledOpen, onOpenChange]
    )

    const setDraft = (next: string) => {
        if (controlledValue === undefined) setInternalValue(next)
        onChange?.(next)
    }

    useEffect(() => {
        if (!isOpen) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [isOpen, setOpen])

    useEffect(() => {
        if (isOpen && controlledValue === undefined && !internalValue && maskedValue.includes('*')) {
            // Leave draft empty so user pastes a fresh key over a masked value.
            setInternalValue('')
        }
    }, [isOpen, controlledValue, internalValue, maskedValue])

    const handleSave = async () => {
        const trimmed = draft.trim()
        if (!onSave || !trimmed || saving) return
        try {
            setBusy(true)
            await onSave(trimmed)
            setOpen(false)
        } finally {
            setBusy(false)
        }
    }

    const handleClear = async () => {
        if (!onClear || saving) return
        try {
            setBusy(true)
            await onClear()
            setDraft('')
        } finally {
            setBusy(false)
        }
    }

    const form = (
        <>
            <h3 id={titleId} className={styles.popoverTitle}>
                Gemini API key
            </h3>
            <p className={styles.popoverHint}>
                Required for canvas planning and LLM nodes. Stored in this browser session only
                (not shared across Incognito or other browsers) — Gemini only.
            </p>
            <span className={styles.envBadge}>{GEMINI_API_KEY_ENV}</span>
            <label className={styles.fieldLabel} htmlFor={`${titleId}-input`}>
                API key
            </label>
            <input
                id={`${titleId}-input`}
                className={styles.input}
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={keyPresent ? 'Paste a new key to replace…' : 'Paste GEMINI_API_KEY…'}
                value={draft}
                disabled={saving}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleSave()
                    }
                }}
            />
            {error ? <p className={styles.error}>{error}</p> : null}
            <div className={styles.actions}>
                {keyPresent && onClear ? (
                    <button
                        type="button"
                        className={`${styles.btn} ${styles.btnGhost}`}
                        disabled={saving}
                        onClick={() => void handleClear()}
                    >
                        Clear
                    </button>
                ) : (
                    <button
                        type="button"
                        className={`${styles.btn} ${styles.btnGhost}`}
                        disabled={saving}
                        onClick={() => setOpen(false)}
                    >
                        Cancel
                    </button>
                )}
                <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={saving || !draft.trim() || !onSave}
                    onClick={() => void handleSave()}
                >
                    {saving ? 'Saving…' : 'Save'}
                </button>
            </div>
        </>
    )

    return (
        <div className={[styles.anchor, className].filter(Boolean).join(' ')}>
            {showTrigger ? (
                <button
                    type="button"
                    className={[
                        styles.trigger,
                        isOpen ? styles.triggerOpen : '',
                        triggerClassName,
                    ]
                        .filter(Boolean)
                        .join(' ')}
                    aria-expanded={isOpen}
                    aria-haspopup="dialog"
                    onClick={() => setOpen(!isOpen)}
                >
                    <span
                        className={[styles.dot, keyPresent ? styles.dotReady : styles.dotMissing].join(
                            ' '
                        )}
                        aria-hidden
                    />
                    <span className={styles.triggerLabel}>
                        {keyPresent ? 'Gemini key set' : 'Add Gemini key'}
                    </span>
                    <span className={styles.triggerEnv}>{GEMINI_API_KEY_ENV}</span>
                </button>
            ) : null}

            <AnimatePresence>
                {isOpen && presentation === 'popover' ? (
                    <motion.button
                        key="api-key-popover-backdrop"
                        type="button"
                        className={styles.backdrop}
                        aria-label="Dismiss"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.12, ease: PRIMARY_EASE }}
                        onClick={() => setOpen(false)}
                    />
                ) : null}
            </AnimatePresence>
            <AnimatePresence>
                {isOpen && presentation === 'popover' ? (
                    <motion.div
                        key="api-key-popover"
                        className={styles.popover}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        variants={popoverScaleVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                    >
                        {form}
                    </motion.div>
                ) : null}
            </AnimatePresence>

            <AnimatePresence>
                {isOpen && presentation === 'modal' ? (
                    <motion.div
                        key="api-key-modal-root"
                        className={styles.modalRoot}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18, ease: PRIMARY_EASE }}
                    >
                        <button
                            type="button"
                            className={styles.modalBackdrop}
                            aria-label="Dismiss"
                            onClick={() => setOpen(false)}
                        />
                        <motion.div
                            className={styles.modalPanel}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby={titleId}
                            variants={modalScaleVariants}
                            initial="initial"
                            animate="animate"
                            exit="exit"
                        >
                            {form}
                        </motion.div>
                    </motion.div>
                ) : null}
            </AnimatePresence>
        </div>
    )
}

export default ApiKeyModal
