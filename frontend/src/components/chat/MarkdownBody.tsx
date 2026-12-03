'use client'

import { Icon } from '@iconify/react'
import React, { useCallback, useState } from 'react'
import ReactMarkdown from 'react-markdown'

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
    const [copied, setCopied] = useState(false)

    const handleCopy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1400)
        } catch {
            // ignore
        }
    }, [text])

    return (
        <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--ac-border)] bg-[var(--ac-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ac-muted)] transition-colors hover:border-[var(--ac-border-hover)] hover:text-[var(--ac-ink)]"
            aria-label={copied ? 'Copied' : label}
        >
            <Icon icon={copied ? 'lucide:check' : 'lucide:copy'} width={11} />
            <span>{copied ? 'Copied' : label}</span>
        </button>
    )
}

function CodeBlock({ children, className }: { children?: React.ReactNode; className?: string }) {
    const codeText = String(children ?? '').replace(/\n$/, '')
    const lang = /language-(\w+)/.exec(className || '')?.[1]

    return (
        <div className="group/code relative my-2 overflow-hidden rounded-[var(--ac-radius)] border border-[var(--ac-border)] bg-[var(--ac-elevated)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--ac-border)] px-2.5 py-1">
                <span className="text-[10px] uppercase tracking-wide text-[var(--ac-muted-soft)]">
                    {lang || 'code'}
                </span>
                <CopyButton text={codeText} label="Copy" />
            </div>
            <pre className="overflow-x-auto p-2.5 text-[12px] leading-relaxed" style={{ fontFamily: 'var(--ac-font-mono)' }}>
                <code className={className}>{children}</code>
            </pre>
        </div>
    )
}

export interface MarkdownBodyProps {
    text: string
    className?: string
}

/**
 * Warm-theme markdown with per-code-block Copy.
 */
export default function MarkdownBody({ text, className = '' }: MarkdownBodyProps) {
    return (
        <div
            className={`ac-markdown break-words [&_a]:text-[var(--ac-accent)] [&_a]:underline [&_li]:my-0.5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 ${className}`}
            style={{ fontFamily: 'var(--ac-font-ui)' }}
        >
            <ReactMarkdown
                components={{
                    code({ className: codeClass, children, ...props }) {
                        const isBlock = Boolean(codeClass) || String(children).includes('\n')
                        if (!isBlock) {
                            return (
                                <code
                                    className="rounded bg-[var(--ac-surface)] px-1 py-0.5 text-[12px]"
                                    style={{ fontFamily: 'var(--ac-font-mono)' }}
                                    {...props}
                                >
                                    {children}
                                </code>
                            )
                        }
                        return <CodeBlock className={codeClass}>{children}</CodeBlock>
                    },
                    pre({ children }) {
                        return <>{children}</>
                    },
                }}
            >
                {text}
            </ReactMarkdown>
        </div>
    )
}

export { CopyButton }
