import { AnimatePresence, motion } from 'framer-motion'
import React, { useEffect, useMemo, useState } from 'react'

import {
    drawerSlideVariants,
    inspectorCrossfadeVariants,
    PRIMARY_EASE,
} from '@/styles/motion'

import type { CanvasNode, CanvasNodeData, GeminiModelId } from '@/types/agentcanva'

import { GeminiModelSelector, normalizeGeminiModelId } from './GeminiModelSelector'
import { JsonIoTabs } from './JsonIoTabs'
import styles from './NodeInspector.module.css'

export interface NodeInspectorProps {
    /** Whether the slide-over is visible. */
    isOpen: boolean
    onClose: () => void
    /** Selected canvas node (from inspect_node / click). */
    node?: CanvasNode | null
    /** Optional overrides — fall back to node.data / node.data.config. */
    systemPrompt?: string
    onSystemPromptChange?: (value: string) => void
    model?: GeminiModelId | string | null
    onModelChange?: (model: GeminiModelId) => void
    inputJson?: unknown
    outputJson?: unknown
    latencyMs?: number | null
    readOnly?: boolean
    /** Close when backdrop is clicked (default true). */
    closeOnBackdrop?: boolean
}

const NARROW_MQ = '(max-width: 768px)'

function asRecord(value: unknown): Record<string, unknown> | null {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
        return value as Record<string, unknown>
    }
    return null
}

function readSystemPrompt(data?: CanvasNodeData | null, config?: Record<string, unknown> | null): string {
    if (!data && !config) return ''
    const cfg = config ?? asRecord(data?.config) ?? {}
    const candidates = [
        cfg.system_message,
        cfg.system_prompt,
        data?.system_message,
        data?.system_prompt,
    ]
    for (const c of candidates) {
        if (typeof c === 'string') return c
    }
    return ''
}

function readModel(data?: CanvasNodeData | null, config?: Record<string, unknown> | null): string | null {
    const cfg = config ?? asRecord(data?.config) ?? {}
    const llm = asRecord(cfg.llm_info)
    const raw =
        (typeof llm?.model === 'string' && llm.model) ||
        (typeof cfg.model === 'string' && cfg.model) ||
        (typeof data?.model === 'string' && data.model) ||
        null
    return raw
}

function readLatencyMs(
    explicit: number | null | undefined,
    data?: CanvasNodeData | null
): number | null {
    if (typeof explicit === 'number' && Number.isFinite(explicit)) return explicit
    if (typeof data?.latencyMs === 'number' && Number.isFinite(data.latencyMs)) return data.latencyMs
    const run = asRecord(data?.run)
    if (run && typeof run.latency_ms === 'number') return run.latency_ms as number
    if (run && typeof run.latencyMs === 'number') return run.latencyMs as number
    return null
}

function readIoPayload(
    explicit: unknown,
    data: CanvasNodeData | undefined | null,
    keys: string[]
): unknown {
    if (explicit !== undefined) return explicit
    if (!data) return undefined
    for (const key of keys) {
        if (data[key] !== undefined) return data[key]
    }
    const run = asRecord(data.run)
    if (run) {
        for (const key of keys) {
            if (run[key] !== undefined) return run[key]
        }
    }
    return undefined
}

function formatLatency(ms: number | null): string {
    if (ms === null) return '—'
    if (ms < 1000) return `${Math.round(ms)} ms`
    return `${(ms / 1000).toFixed(ms >= 10_000 ? 1 : 2)} s`
}

/**
 * Right-edge slide-over inspector for `inspect_node` / node selection.
 * Prop-wired for Phase 2 — no store or page coupling.
 */
export function NodeInspector({
    isOpen,
    onClose,
    node = null,
    systemPrompt: systemPromptProp,
    onSystemPromptChange,
    model: modelProp,
    onModelChange,
    inputJson,
    outputJson,
    latencyMs: latencyProp,
    readOnly = false,
    closeOnBackdrop = true,
}: NodeInspectorProps) {
    const data = node?.data ?? null
    const config = useMemo(() => asRecord(data?.config), [data])
    const [isNarrow, setIsNarrow] = useState(false)

    const systemPrompt =
        systemPromptProp !== undefined ? systemPromptProp : readSystemPrompt(data, config)
    const model = normalizeGeminiModelId(
        modelProp !== undefined && modelProp !== null ? String(modelProp) : readModel(data, config)
    )
    const latencyMs = readLatencyMs(latencyProp, data)
    const input = readIoPayload(inputJson, data, ['input', 'inputs', 'inputPreview'])
    const output = readIoPayload(outputJson, data, [
        'output',
        'outputs',
        'outputPreview',
        'result',
    ])

    const title = data?.title || data?.label || node?.id || 'Node'
    const nodeType = data?.nodeType || data?.node_type || node?.type || '—'

    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
        const mq = window.matchMedia(NARROW_MQ)
        const sync = () => setIsNarrow(mq.matches)
        sync()
        mq.addEventListener('change', sync)
        return () => mq.removeEventListener('change', sync)
    }, [])

    useEffect(() => {
        if (!isOpen) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [isOpen, onClose])

    return (
        <>
            <AnimatePresence>
                {isOpen && isNarrow ? (
                    <motion.button
                        key="inspector-backdrop"
                        type="button"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2, ease: PRIMARY_EASE }}
                        className={styles.backdrop}
                        aria-label="Close inspector"
                        onClick={() => {
                            if (closeOnBackdrop) onClose()
                        }}
                    />
                ) : null}
            </AnimatePresence>
            <AnimatePresence>
                {isOpen ? (
                    <motion.aside
                        key="inspector-panel"
                        variants={drawerSlideVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        className={styles.panel}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="ac-node-inspector-title"
                    >
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={node?.id ?? 'empty-node'}
                                variants={inspectorCrossfadeVariants}
                                initial="initial"
                                animate="animate"
                                exit="exit"
                                className={styles.crossfade}
                            >
                                <header className={styles.header}>
                                    <div className={styles.headerMeta}>
                                        <p className={styles.eyebrow}>Inspector</p>
                                        <h2 id="ac-node-inspector-title" className={styles.title}>
                                            {title}
                                        </h2>
                                        <p className={styles.subtitle}>{String(nodeType)}</p>
                                    </div>
                                    <button
                                        type="button"
                                        className={styles.closeBtn}
                                        onClick={onClose}
                                        aria-label="Close"
                                    >
                                        ✕
                                    </button>
                                </header>

                                <div className={styles.body}>
                                    {!node ? (
                                        <div className={styles.empty}>Select a node to inspect.</div>
                                    ) : (
                                        <>
                                            <section className={styles.section}>
                                                <div className={styles.sectionHead}>
                                                    <p className={styles.label}>Latency</p>
                                                    <span
                                                        className={[
                                                            styles.latency,
                                                            latencyMs === null ? styles.latencyMuted : '',
                                                        ].join(' ')}
                                                    >
                                                        {formatLatency(latencyMs)}
                                                    </span>
                                                </div>
                                            </section>

                                            <section className={styles.section}>
                                                <p className={styles.label}>System prompt</p>
                                                <textarea
                                                    className={styles.prompt}
                                                    value={systemPrompt}
                                                    readOnly={readOnly || !onSystemPromptChange}
                                                    disabled={readOnly && !onSystemPromptChange}
                                                    placeholder="System message for this node…"
                                                    onChange={(e) => onSystemPromptChange?.(e.target.value)}
                                                    spellCheck={false}
                                                />
                                            </section>

                                            <section className={styles.section}>
                                                <p className={styles.label}>Gemini model</p>
                                                <GeminiModelSelector
                                                    value={model}
                                                    onChange={onModelChange}
                                                    disabled={readOnly || !onModelChange}
                                                />
                                            </section>

                                            <section className={styles.section}>
                                                <p className={styles.label}>Structured I/O</p>
                                                <JsonIoTabs input={input} output={output} />
                                            </section>
                                        </>
                                    )}
                                </div>
                            </motion.div>
                        </AnimatePresence>
                    </motion.aside>
                ) : null}
            </AnimatePresence>
        </>
    )
}

export default NodeInspector
