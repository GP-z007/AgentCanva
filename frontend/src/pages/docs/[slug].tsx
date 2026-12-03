import { GetStaticPaths, GetStaticProps } from 'next'
import React from 'react'

import { DocsViewport } from '@/components/docs/DocsViewport'
import { DOCS_NODES, DocsNodeEntry, getDocsNodeBySlug } from '@/components/docs/docsRegistry'

interface Props {
    nodeType: string
}

/**
 * Legacy slug routes (`/docs/input-node`) → same article as `/docs/nodes/InputNode`.
 */
const DocsSlugPage: React.FC<Props> = ({ nodeType }) => (
    <DocsViewport initialNodeType={nodeType} />
)

export const getStaticPaths: GetStaticPaths = async () => ({
    paths: DOCS_NODES.map((node) => ({ params: { slug: node.slug } })),
    fallback: false,
})

export const getStaticProps: GetStaticProps<Props> = async (ctx) => {
    const slug = String(ctx.params?.slug || '')
    const node: DocsNodeEntry | undefined = getDocsNodeBySlug(slug)
    if (!node) {
        return { notFound: true }
    }
    return { props: { nodeType: node.nodeType } }
}

export default DocsSlugPage
