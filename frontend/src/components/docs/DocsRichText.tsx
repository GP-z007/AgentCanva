import React from 'react'

import styles from './DocsLayout.module.css'

export type DocsRichTextProps = {
    children: string
    className?: string
    /** Render as a block paragraph when set (default: fragment / inline). */
    as?: 'p' | 'span'
}

/**
 * Light Markdown for docs body copy: `code`, **bold**, *italic*.
 * Code spans are parsed first so `{{paths}}` and nested markers stay literal.
 */
export function DocsRichText({ children, className, as }: DocsRichTextProps) {
    const nodes = parseDocsMarkdown(children)

    if (as === 'p') {
        return <p className={className}>{nodes}</p>
    }
    if (as === 'span') {
        return <span className={className}>{nodes}</span>
    }
    if (className) {
        return <span className={className}>{nodes}</span>
    }
    return <>{nodes}</>
}

function parseDocsMarkdown(text: string): React.ReactNode[] {
    if (!text) return []

    const nodes: React.ReactNode[] = []
    // Split on backtick code spans; odd chunks after split are code when matched.
    const parts = text.split(/(`[^`]+`)/g)

    parts.forEach((part, i) => {
        if (!part) return
        if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
            nodes.push(
                <code key={`c-${i}`} className={styles.inlineCode}>
                    {part.slice(1, -1)}
                </code>
            )
            return
        }
        nodes.push(...parseEmphasis(part, `t-${i}`))
    })

    return nodes
}

/** Parse **bold** then *italic* within a non-code segment. */
function parseEmphasis(text: string, keyPrefix: string): React.ReactNode[] {
    const nodes: React.ReactNode[] = []
    const boldParts = text.split(/(\*\*[^*]+\*\*)/g)

    boldParts.forEach((chunk, i) => {
        if (!chunk) return
        const key = `${keyPrefix}-b${i}`
        if (chunk.startsWith('**') && chunk.endsWith('**') && chunk.length >= 4) {
            nodes.push(<strong key={key}>{parseItalic(chunk.slice(2, -2), `${key}-i`)}</strong>)
            return
        }
        nodes.push(...parseItalic(chunk, key))
    })

    return nodes
}

function parseItalic(text: string, keyPrefix: string): React.ReactNode[] {
    const nodes: React.ReactNode[] = []
    // Single *...* — avoid matching ** leftovers; require non-empty inner.
    const parts = text.split(/(\*[^*]+\*)/g)

    parts.forEach((chunk, i) => {
        if (!chunk) return
        const key = `${keyPrefix}-${i}`
        if (
            chunk.startsWith('*') &&
            chunk.endsWith('*') &&
            !chunk.startsWith('**') &&
            chunk.length >= 3
        ) {
            nodes.push(<em key={key}>{chunk.slice(1, -1)}</em>)
            return
        }
        nodes.push(chunk)
    })

    return nodes
}
