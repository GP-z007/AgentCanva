import { GetStaticPaths, GetStaticProps } from 'next'
import React from 'react'

import { DocsViewport } from '@/components/docs/DocsViewport'
import { DOCS_NODES, DocsNodeEntry, getDocsNodeByType } from '@/components/docs/docsRegistry'

interface Props {
    nodeType: string
}

/**
 * Per-node docs article — scrollable explanatory page with sticky nav.
 */
const DocsNodeTypePage: React.FC<Props> = ({ nodeType }) => (
    <DocsViewport initialNodeType={nodeType} />
)

export const getStaticPaths: GetStaticPaths = async () => ({
    paths: DOCS_NODES.map((node) => ({ params: { nodeType: node.nodeType } })),
    fallback: false,
})

export const getStaticProps: GetStaticProps<Props> = async (ctx) => {
    const nodeType = String(ctx.params?.nodeType || '')
    const node: DocsNodeEntry | undefined = getDocsNodeByType(nodeType)
    if (!node) {
        return { notFound: true }
    }
    return { props: { nodeType: node.nodeType } }
}

export default DocsNodeTypePage
