import Link from 'next/link'
import { useRouter } from 'next/router'
import React from 'react'

import Header from '@/components/Header'

import {
    DOCS_CATEGORIES,
    DOCS_NODES,
    DocsNodeCategory,
    DocsNodeEntry,
    docsHref,
} from './docsRegistry'
import styles from './DocsLayout.module.css'

function nodesByCategory(category: DocsNodeCategory): DocsNodeEntry[] {
    return DOCS_NODES.filter((n) => n.category === category)
}

export interface DocsNavProps {
    activeNodeType?: string
}

/** Desktop sticky left nav of node types. */
export function DocsSidebarNav({ activeNodeType }: DocsNavProps) {
    return (
        <aside className={styles.sidebar} aria-label="Node types">
            <p className={styles.sidebarTitle}>Nodes</p>
            <ul className={styles.navList}>
                <li>
                    <Link
                        href="/docs"
                        className={`${styles.navLink} ${!activeNodeType ? styles.navLinkActive : ''}`}
                        aria-current={!activeNodeType ? 'page' : undefined}
                    >
                        Overview
                    </Link>
                </li>
            </ul>
            {DOCS_CATEGORIES.map((category) => {
                const nodes = nodesByCategory(category)
                if (nodes.length === 0) return null
                return (
                    <React.Fragment key={category}>
                        <p className={styles.categoryLabel}>{category}</p>
                        <ul className={styles.navList}>
                            {nodes.map((node) => {
                                const active = activeNodeType === node.nodeType
                                return (
                                    <li key={node.nodeType}>
                                        <Link
                                            href={docsHref(node.nodeType)}
                                            className={`${styles.navLink} ${
                                                active ? styles.navLinkActive : ''
                                            }`}
                                            aria-current={active ? 'page' : undefined}
                                        >
                                            {node.title}
                                        </Link>
                                    </li>
                                )
                            })}
                        </ul>
                    </React.Fragment>
                )
            })}
        </aside>
    )
}

/** Mobile jump-to-node control (shown above article). */
export function DocsMobileNav({ activeNodeType }: DocsNavProps) {
    const router = useRouter()

    const onChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const value = e.target.value
        if (!value) {
            void router.push('/docs')
            return
        }
        void router.push(docsHref(value))
    }

    return (
        <div className={styles.mobileNav}>
            <p className={styles.mobileNavLabel}>Jump to node</p>
            <select
                className={styles.mobileNavSelect}
                aria-label="Jump to node"
                value={activeNodeType ?? ''}
                onChange={onChange}
            >
                <option value="">Overview</option>
                {DOCS_CATEGORIES.map((category) => {
                    const nodes = nodesByCategory(category)
                    if (nodes.length === 0) return null
                    return (
                        <optgroup key={category} label={category}>
                            {nodes.map((node) => (
                                <option key={node.nodeType} value={node.nodeType}>
                                    {node.title}
                                </option>
                            ))}
                        </optgroup>
                    )
                })}
            </select>
        </div>
    )
}

export interface DocsShellProps {
    children: React.ReactNode
    /** When set (article pages), highlights that node in the sticky nav */
    activeNodeType?: string
    /** Index landing — single column, no sidebar */
    variant?: 'index' | 'article'
}

/**
 * Shared docs chrome: sticky Header + optional sticky node nav + scrollable main.
 */
export function DocsShell({ children, activeNodeType, variant = 'article' }: DocsShellProps) {
    const isIndex = variant === 'index'

    return (
        <div className={styles.page}>
            <Header activePage="docs" />
            <div className={`${styles.shell}${isIndex ? ` ${styles.shellIndex}` : ''}`}>
                {!isIndex && <DocsSidebarNav activeNodeType={activeNodeType} />}
                <div className={styles.main}>
                    {!isIndex && <DocsMobileNav activeNodeType={activeNodeType} />}
                    {children}
                </div>
            </div>
        </div>
    )
}

export { styles as docsStyles }
