import Link from 'next/link'
import React, { useEffect, useMemo } from 'react'

import { DocsShell } from './DocsLayout'
import styles from './DocsLayout.module.css'
import { DocsRichText } from './DocsRichText'
import {
    DOCS_CATEGORIES,
    DOCS_NODES,
    DocsNodeCategory,
    DocsNodeEntry,
    docsHref,
    getDocsNodeByType,
} from './docsRegistry'
import { fieldHasContent, NODE_DOC_FIELDS, NodeDocFieldDef } from './nodeDocFields'
import { getNodeDoc, NodeDocContent } from './nodeDocsContent'
import { LinearNodeDiagram } from './NodeDiagram'

function nodesByCategory(category: DocsNodeCategory): DocsNodeEntry[] {
    return DOCS_NODES.filter((n) => n.category === category)
}

function ListBlock({ items }: { items: string[] }) {
    if (items.length === 0) {
        return <p className={styles.sectionBody}>—</p>
    }
    return (
        <ul className={styles.sectionList}>
            {items.map((item) => (
                <li key={item}>
                    <DocsRichText>{item}</DocsRichText>
                </li>
            ))}
        </ul>
    )
}

function ArticleSection({
    field,
    doc,
    node,
}: {
    field: NodeDocFieldDef
    doc?: NodeDocContent
    node: DocsNodeEntry
}) {
    if (field.kind === 'diagram') {
        const diagram =
            doc?.diagram ??
            (
                <LinearNodeDiagram
                    title={`${node.title} node`}
                    left="Upstream"
                    center={node.title}
                    right="Downstream"
                />
            )
        return (
            <section className={styles.section} aria-labelledby={`doc-field-${field.key}`}>
                <h2 id={`doc-field-${field.key}`} className={styles.sectionTitle}>
                    {field.label}
                </h2>
                {diagram}
            </section>
        )
    }

    if (field.kind === 'handles') {
        return (
            <section className={styles.section} aria-labelledby="doc-field-handles">
                <h2 id="doc-field-handles" className={styles.sectionTitle}>
                    {field.label}
                </h2>
                <div className={styles.handlesGrid}>
                    <div>
                        <p className={styles.handlesLabel}>Inputs</p>
                        <ListBlock items={doc?.inputs ?? []} />
                    </div>
                    <div>
                        <p className={styles.handlesLabel}>Outputs</p>
                        <ListBlock items={doc?.outputs ?? []} />
                    </div>
                </div>
            </section>
        )
    }

    if (field.kind === 'prose') {
        const text =
            doc && typeof doc[field.key as keyof NodeDocContent] === 'string'
                ? (doc[field.key as keyof NodeDocContent] as string)
                : field.key === 'purpose'
                  ? node.blurb
                  : ''
        return (
            <section className={styles.section} aria-labelledby={`doc-field-${field.key}`}>
                <h2 id={`doc-field-${field.key}`} className={styles.sectionTitle}>
                    {field.label}
                </h2>
                {text ? (
                    <DocsRichText as="p" className={styles.sectionBody}>
                        {text}
                    </DocsRichText>
                ) : (
                    <p className={styles.sectionBody}>—</p>
                )}
            </section>
        )
    }

    const items =
        doc && Array.isArray(doc[field.key as keyof NodeDocContent])
            ? (doc[field.key as keyof NodeDocContent] as string[])
            : ([] as string[])

    return (
        <section className={styles.section} aria-labelledby={`doc-field-${field.key}`}>
            <h2 id={`doc-field-${field.key}`} className={styles.sectionTitle}>
                {field.label}
            </h2>
            <ListBlock items={items} />
        </section>
    )
}

export interface DocsViewportProps {
    /** Pre-selected nodeType from deep link */
    initialNodeType?: string
}

/**
 * Scrollable per-node docs article with sticky left nav.
 * Used by `/docs/nodes/[nodeType]` and legacy `/docs/[slug]`.
 */
export function DocsViewport({ initialNodeType }: DocsViewportProps) {
    const selected = useMemo(
        () => (initialNodeType ? getDocsNodeByType(initialNodeType) : undefined) ?? DOCS_NODES[0],
        [initialNodeType]
    )

    const doc = selected ? getNodeDoc(selected.nodeType) : undefined

    useEffect(() => {
        if (!selected) return
        document.title = `${selected.title} — Docs — AgentCanva`
    }, [selected])

    if (!selected) {
        return (
            <DocsShell variant="article">
                <div className={styles.emptyState}>No nodes in registry.</div>
            </DocsShell>
        )
    }

    return (
        <DocsShell variant="article" activeNodeType={selected.nodeType}>
            <Link href="/docs" className={styles.backLink}>
                ← All nodes
            </Link>
            <header className={styles.mainHeader}>
                <p className={styles.eyebrow}>{selected.category}</p>
                <h1 className={styles.title}>
                    {selected.title}
                    <span className={styles.codePill}>{selected.nodeType}</span>
                </h1>
                <p className={styles.lede}>{selected.blurb}</p>
            </header>
            <article className={styles.article}>
                {NODE_DOC_FIELDS.filter((field) => fieldHasContent(field, doc)).map((field) => (
                    <ArticleSection key={field.key} field={field} doc={doc} node={selected} />
                ))}
            </article>
        </DocsShell>
    )
}

/**
 * Readable docs index at `/docs` — cards/list linking to node articles.
 */
export function DocsIndex() {
    useEffect(() => {
        document.title = 'Docs — AgentCanva'
    }, [])

    return (
        <DocsShell variant="index">
            <header className={styles.indexHero}>
                <p className={styles.indexEyebrow}>Documentation</p>
                <h1 className={styles.indexTitle}>Node reference</h1>
                <p className={styles.indexLede}>
                    How each canvas node works — purpose, handles, connections, config, and
                    caveats — so you can wire graphs with confidence.
                </p>
            </header>

            {DOCS_CATEGORIES.map((category) => {
                const nodes = nodesByCategory(category)
                if (nodes.length === 0) return null
                return (
                    <section key={category} aria-labelledby={`docs-cat-${category}`}>
                        <h2 id={`docs-cat-${category}`} className={styles.indexCategory}>
                            {category}
                        </h2>
                        <ul className={styles.indexList}>
                            {nodes.map((node) => (
                                <li key={node.nodeType}>
                                    <Link href={docsHref(node.nodeType)} className={styles.indexCard}>
                                        <h3 className={styles.indexCardTitle}>
                                            {node.title}
                                            <span className={styles.indexCardMeta}>{node.nodeType}</span>
                                        </h3>
                                        <p className={styles.indexCardBlurb}>{node.blurb}</p>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                )
            })}
        </DocsShell>
    )
}

export { styles as docsStyles }
