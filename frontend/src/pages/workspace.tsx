import { useRouter } from 'next/router'
import React, { useMemo } from 'react'

import WorkspaceLayout from '@/components/workspace/WorkspaceLayout'

/**
 * Chat + Canvas workspace. Supports `?id=` (workflow) and `?prompt=` (landing deep-link).
 * Prompt is passed through as soon as the router is ready so Landing→Workspace
 * auto-send can start without an extra navigation flash.
 */
const WorkspacePage: React.FC = () => {
    const router = useRouter()
    const initialPrompt = useMemo(() => {
        if (!router.isReady) return null
        return typeof router.query.prompt === 'string' ? router.query.prompt : null
    }, [router.isReady, router.query.prompt])

    return <WorkspaceLayout initialPrompt={initialPrompt} />
}

export default WorkspacePage
