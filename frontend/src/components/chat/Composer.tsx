'use client'

import { Icon } from '@iconify/react'
import { AnimatePresence, motion } from 'framer-motion'
import React, { useCallback, useEffect, useRef, useState } from 'react'

import { MICRO_SPRING, PRIMARY_EASE } from '@/styles/motion'

import {
    GEMINI_DEFAULT_MODEL,
    GEMINI_MODELS,
    type ChatAttachment,
    type GeminiModelId,
} from '@/types/agentcanva'

import { usePrefersReducedMotion } from './usePrefersReducedMotion'

const TEXTAREA_MAX_PX = 200
/** One line including textarea vertical padding (border-box). */
const TEXTAREA_MIN_PX = 44

export interface ComposerProps {
    /** Controlled draft text (optional — unmanaged if omitted). */
    value?: string
    onChange?: (value: string) => void
    placeholder?: string
    disabled?: boolean
    isLoading?: boolean
    model?: GeminiModelId
    onModelChange?: (model: GeminiModelId) => void
    /** Fired when the user submits text (+ optional pending attachments). */
    onSend?: (message: string, attachments: ChatAttachment[]) => void | Promise<void>
    /** Stop / interrupt while a run is busy. */
    onStop?: () => void
    /** Fired when files are picked (Phase 2 may sync store separately). */
    onAttach?: (attachments: ChatAttachment[]) => void
    /** Seed attachments from parent (controlled). */
    attachments?: ChatAttachment[]
    onAttachmentsChange?: (attachments: ChatAttachment[]) => void
    className?: string
}

function modelShortLabel(model: GeminiModelId): 'Flash' | 'Pro' {
    return model.includes('pro') ? 'Pro' : 'Flash'
}

async function readFilesAsAttachments(files: FileList | File[] | null): Promise<ChatAttachment[]> {
    if (!files || (files as FileList).length === 0) return []
    const list = Array.from(files as FileList | File[])
    const next: ChatAttachment[] = []
    for (const file of list) {
        const data_url = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result || ''))
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(file)
        })
        next.push({
            name: file.name,
            mime_type: file.type || 'application/octet-stream',
            data_url,
        })
    }
    return next
}

/**
 * Floating white composer — auto-expand, DnD chips, terracotta focus, Stop while busy.
 */
export default function Composer({
    value,
    onChange,
    placeholder = 'Message Gemini…',
    disabled = false,
    isLoading = false,
    model = GEMINI_DEFAULT_MODEL,
    onModelChange,
    onSend,
    onStop,
    onAttach,
    attachments: controlledAttachments,
    onAttachmentsChange,
    className = '',
}: ComposerProps) {
    const [internalPrompt, setInternalPrompt] = useState('')
    const [internalAttachments, setInternalAttachments] = useState<ChatAttachment[]>([])
    const [modelMenuOpen, setModelMenuOpen] = useState(false)
    const [isFocused, setIsFocused] = useState(false)
    const [isDragging, setIsDragging] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const dragDepthRef = useRef(0)
    const reducedMotion = usePrefersReducedMotion()

    const prompt = value !== undefined ? value : internalPrompt
    const setPrompt = (next: string) => {
        if (value === undefined) setInternalPrompt(next)
        onChange?.(next)
    }

    const attachments = controlledAttachments ?? internalAttachments
    const setAttachments = (next: ChatAttachment[]) => {
        if (controlledAttachments === undefined) setInternalAttachments(next)
        onAttachmentsChange?.(next)
    }

    const canSend = Boolean(prompt.trim()) && !isLoading && !disabled

    const resizeTextarea = useCallback(() => {
        const el = textareaRef.current
        if (!el) return
        el.style.height = 'auto'
        const next = Math.min(Math.max(el.scrollHeight, TEXTAREA_MIN_PX), TEXTAREA_MAX_PX)
        el.style.height = `${next}px`
        el.style.overflowY = el.scrollHeight > TEXTAREA_MAX_PX ? 'auto' : 'hidden'
    }, [])

    useEffect(() => {
        resizeTextarea()
    }, [prompt, resizeTextarea])

    const handleSend = () => {
        if (!canSend || !onSend) return
        const text = prompt.trim()
        const files = attachments
        void onSend(text, files)
        setPrompt('')
        setAttachments([])
        setModelMenuOpen(false)
        requestAnimationFrame(() => {
            if (textareaRef.current) {
                textareaRef.current.style.height = `${TEXTAREA_MIN_PX}px`
            }
        })
    }

    const handleStop = () => {
        onStop?.()
    }

    const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            if (isLoading) return
            handleSend()
        }
    }

    const handleFiles = async (files: FileList | File[] | null) => {
        const next = await readFilesAsAttachments(files)
        if (!next.length) return
        const merged = [...attachments, ...next].slice(0, 6)
        setAttachments(merged)
        onAttach?.(next)
    }

    const toggleModel = (next: GeminiModelId) => {
        onModelChange?.(next)
        setModelMenuOpen(false)
    }

    const onDragEnter = (e: React.DragEvent) => {
        e.preventDefault()
        e.stopPropagation()
        dragDepthRef.current += 1
        if (e.dataTransfer?.types?.includes('Files')) setIsDragging(true)
    }

    const onDragLeave = (e: React.DragEvent) => {
        e.preventDefault()
        e.stopPropagation()
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
        if (dragDepthRef.current === 0) setIsDragging(false)
    }

    const onDragOver = (e: React.DragEvent) => {
        e.preventDefault()
        e.stopPropagation()
    }

    const onDrop = (e: React.DragEvent) => {
        e.preventDefault()
        e.stopPropagation()
        dragDepthRef.current = 0
        setIsDragging(false)
        if (disabled || isLoading) return
        void handleFiles(e.dataTransfer?.files ?? null)
    }

    const chipMotion = reducedMotion
        ? undefined
        : {
              initial: { opacity: 0, scale: 0.9 },
              animate: { opacity: 1, scale: 1 },
              exit: { opacity: 0, scale: 0.9 },
              transition: { duration: 0.16, ease: PRIMARY_EASE },
          }

    return (
        <div
            className={`mx-auto w-full max-w-[720px] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 ${className}`}
            data-ac-composer
            onDragEnter={onDragEnter}
            onDragLeave={onDragLeave}
            onDragOver={onDragOver}
            onDrop={onDrop}
        >
            <AnimatePresence>
                {attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5 px-1">
                        {attachments.map((file) => (
                            <motion.span
                                key={`${file.name}-${file.data_url.slice(0, 24)}`}
                                {...(chipMotion ?? {})}
                                className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--ac-border)] bg-[var(--ac-elevated)] px-2.5 py-1 text-[11px] text-[var(--ac-ink)]"
                            >
                                <Icon icon="solar:file-linear" width={12} className="shrink-0 text-[var(--ac-muted)]" />
                                <span className="truncate">{file.name}</span>
                                <button
                                    type="button"
                                    className="ml-0.5 text-[var(--ac-muted)] hover:text-[var(--ac-ink)]"
                                    aria-label={`Remove ${file.name}`}
                                    onClick={() =>
                                        setAttachments(attachments.filter((a) => a.data_url !== file.data_url))
                                    }
                                >
                                    <Icon icon="lucide:x" width={12} />
                                </button>
                            </motion.span>
                        ))}
                    </div>
                )}
            </AnimatePresence>

            <form
                className={`relative flex w-full flex-col rounded-[var(--ac-radius-composer)] border bg-[var(--ac-elevated)] transition-[box-shadow,border-color] duration-200 ${
                    isFocused || isDragging
                        ? 'ring-2 ring-[#D97757]/25 shadow-[0_4px_16px_rgba(26,25,21,0.06),0_1px_3px_rgba(26,25,21,0.08)]'
                        : 'shadow-[0_2px_8px_rgba(26,25,21,0.04),0_1px_2px_rgba(26,25,21,0.06)]'
                }`}
                style={{
                    borderColor: isFocused || isDragging ? '#D97757' : '#D8D3C8',
                    borderWidth: 'var(--ac-border-width)',
                    backgroundColor: '#FFFFFF',
                }}
                onSubmit={(e) => {
                    e.preventDefault()
                    if (isLoading) {
                        handleStop()
                        return
                    }
                    handleSend()
                }}
            >
                {isDragging && (
                    <div
                        className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[var(--ac-radius-composer)] bg-[#F7EBE6]/90 text-[12px] font-medium text-[#C46445]"
                        aria-hidden
                    >
                        Drop files to attach
                    </div>
                )}

                <textarea
                    ref={textareaRef}
                    rows={1}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    disabled={disabled}
                    aria-label="Message"
                    className="w-full resize-none bg-transparent px-4 pb-2 pt-3.5 text-[14px] leading-relaxed text-[var(--ac-ink)] outline-none placeholder:text-[var(--ac-muted-soft)] disabled:opacity-60"
                    style={{
                        fontFamily: 'var(--ac-font-ui)',
                        minHeight: TEXTAREA_MIN_PX,
                        maxHeight: TEXTAREA_MAX_PX,
                        height: TEXTAREA_MIN_PX,
                    }}
                />

                <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-0.5">
                    <div className="relative flex items-center gap-1">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*,.pdf,.txt,.md,.csv,.json"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                                void handleFiles(e.target.files)
                                e.target.value = ''
                            }}
                        />
                        <button
                            type="button"
                            disabled={disabled || isLoading}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--ac-radius)] text-[var(--ac-muted)] transition-colors hover:bg-[var(--ac-surface)] hover:text-[var(--ac-ink)] disabled:opacity-40"
                            aria-label="Attach file"
                        >
                            <Icon icon="solar:paperclip-linear" width={18} />
                        </button>

                        <div className="relative">
                            <button
                                type="button"
                                disabled={disabled}
                                onClick={() => setModelMenuOpen((v) => !v)}
                                className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--ac-border)] bg-[var(--ac-page)] px-2.5 text-[11px] font-medium text-[var(--ac-ink)] transition-colors hover:border-[var(--ac-border-hover)] disabled:opacity-40"
                                aria-haspopup="listbox"
                                aria-expanded={modelMenuOpen}
                                aria-label={`Gemini model: ${modelShortLabel(model)}`}
                            >
                                <span className="text-[var(--ac-muted)]">Gemini</span>
                                <span>{modelShortLabel(model)}</span>
                                <Icon icon="lucide:chevron-down" width={12} className="text-[var(--ac-muted-soft)]" />
                            </button>

                            {modelMenuOpen && (
                                <ul
                                    role="listbox"
                                    className="absolute bottom-full left-0 z-20 mb-1 min-w-[9rem] overflow-hidden rounded-[var(--ac-radius)] border border-[var(--ac-border)] bg-[var(--ac-elevated)] py-1 shadow-[var(--ac-shadow-soft)]"
                                >
                                    {GEMINI_MODELS.map((id) => (
                                        <li key={id}>
                                            <button
                                                type="button"
                                                role="option"
                                                aria-selected={model === id}
                                                className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[var(--ac-surface)] ${
                                                    model === id
                                                        ? 'font-medium text-[var(--ac-accent)]'
                                                        : 'text-[var(--ac-ink)]'
                                                }`}
                                                onClick={() => toggleModel(id)}
                                            >
                                                <span>{modelShortLabel(id)}</span>
                                                {model === id && <Icon icon="lucide:check" width={14} />}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    <motion.button
                        type={isLoading ? 'button' : 'submit'}
                        disabled={isLoading ? !onStop : !canSend}
                        aria-label={isLoading ? 'Stop' : 'Send'}
                        whileTap={!reducedMotion && (canSend || isLoading) ? { scale: 0.93 } : undefined}
                        transition={MICRO_SPRING}
                        onClick={isLoading ? handleStop : undefined}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                        style={{
                            backgroundColor: canSend || isLoading ? 'var(--ac-accent)' : 'var(--ac-border-hover)',
                        }}
                        onMouseEnter={(e) => {
                            if (canSend || isLoading) e.currentTarget.style.backgroundColor = 'var(--ac-accent-hover)'
                        }}
                        onMouseLeave={(e) => {
                            if (canSend || isLoading) e.currentTarget.style.backgroundColor = 'var(--ac-accent)'
                        }}
                    >
                        <AnimatePresence mode="wait">
                            {isLoading ? (
                                <motion.span
                                    key="stop"
                                    initial={reducedMotion ? false : { opacity: 0, scale: 0.75 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={reducedMotion ? undefined : { opacity: 0, scale: 0.75 }}
                                    transition={{ duration: 0.14 }}
                                    className="inline-block h-2.5 w-2.5 rounded-[2px] bg-white"
                                    aria-hidden
                                />
                            ) : (
                                <motion.span
                                    key="send"
                                    initial={reducedMotion ? false : { opacity: 0, scale: 0.75 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={reducedMotion ? undefined : { opacity: 0, scale: 0.75 }}
                                    transition={{ duration: 0.14 }}
                                    className="inline-flex items-center justify-center"
                                >
                                    <Icon icon="solar:arrow-up-linear" width={16} />
                                </motion.span>
                            )}
                        </AnimatePresence>
                    </motion.button>
                </div>
            </form>
        </div>
    )
}
