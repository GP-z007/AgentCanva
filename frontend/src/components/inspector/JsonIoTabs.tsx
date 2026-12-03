import React, { useMemo, useState } from 'react'

import styles from './NodeInspector.module.css'

export type JsonIoTab = 'input' | 'output'

export interface JsonIoTabsProps {
    input?: unknown
    output?: unknown
    /** Controlled tab; omit for internal state. */
    activeTab?: JsonIoTab
    onTabChange?: (tab: JsonIoTab) => void
    className?: string
}

function formatJson(value: unknown): string {
    if (value === undefined || value === null) {
        return '—'
    }
    if (typeof value === 'string') {
        const trimmed = value.trim()
        if (!trimmed) return '—'
        try {
            return JSON.stringify(JSON.parse(trimmed), null, 2)
        } catch {
            return value
        }
    }
    try {
        return JSON.stringify(value, null, 2)
    } catch {
        return String(value)
    }
}

/**
 * Input / Output JSON tabs rendered in JetBrains Mono (--ac-font-mono).
 */
export function JsonIoTabs({
    input,
    output,
    activeTab: controlledTab,
    onTabChange,
    className,
}: JsonIoTabsProps) {
    const [internalTab, setInternalTab] = useState<JsonIoTab>('input')
    const activeTab = controlledTab ?? internalTab

    const setTab = (tab: JsonIoTab) => {
        if (controlledTab === undefined) setInternalTab(tab)
        onTabChange?.(tab)
    }

    const pretty = useMemo(
        () => ({
            input: formatJson(input),
            output: formatJson(output),
        }),
        [input, output]
    )

    return (
        <div className={className}>
            <div className={styles.tabs} role="tablist" aria-label="Node JSON">
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'input'}
                    className={[styles.tab, activeTab === 'input' ? styles.tabActive : ''].join(' ')}
                    onClick={() => setTab('input')}
                >
                    Input
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'output'}
                    className={[styles.tab, activeTab === 'output' ? styles.tabActive : ''].join(' ')}
                    onClick={() => setTab('output')}
                >
                    Output
                </button>
            </div>
            <pre
                className={styles.jsonPane}
                role="tabpanel"
                aria-label={activeTab === 'input' ? 'Input JSON' : 'Output JSON'}
            >
                {activeTab === 'input' ? pretty.input : pretty.output}
            </pre>
        </div>
    )
}

export default JsonIoTabs
