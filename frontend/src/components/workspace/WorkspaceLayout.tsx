'use client'

import { motion } from 'framer-motion'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { PersistGate } from 'redux-persist/integration/react'
import { useDispatch, useSelector } from 'react-redux'

import { NodeInspector } from '@/components/inspector'
import { useAgentStore } from '@/store/useAgentStore'
import { PRIMARY_EASE, routePageVariants } from '@/styles/motion'
import type { CanvasNode, GeminiModelId } from '@/types/agentcanva'
import { WorkflowCreateRequest, WorkflowResponse } from '@/types/api_types/workflowSchemas'
import {
    buildDefaultGeminiAgentWorkflow,
    WORKSPACE_WORKFLOW_STORAGE_KEY,
} from '@/utils/defaultGeminiAgentWorkflow'
import { createWorkflow, getWorkflow, getWorkflows, isPersistedWorkflowId } from '@/utils/api'

import Header, { SettingsOpenRequest } from '../Header'
import LoadingSpinner from '../LoadingSpinner'
import { setSelectedNode, setTestInputs, setWorkflowID, updateNodeConfigOnly } from '../../store/flowSlice'
import { fetchNodeTypes } from '../../store/nodeTypesSlice'
import { AppDispatch, persistor, RootState } from '../../store/store'

const ChatCanvas = dynamic(() => import('../canvas/ChatCanvas'), {
    ssr: false,
})

const LOCAL_DRAFT_WORKFLOW_ID = 'local-draft'

function buildLocalDraftWorkflow(): WorkflowResponse {
    const seeded = buildDefaultGeminiAgentWorkflow()
    const now = new Date().toISOString()
    return {
        id: LOCAL_DRAFT_WORKFLOW_ID,
        name: seeded.name,
        description: seeded.description,
        definition: seeded.definition!,
        created_at: now,
        updated_at: now,
    }
}

function isNetworkFailure(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false
    const e = err as { code?: string; message?: string }
    return e.code === 'ERR_NETWORK' || e.message === 'Network Error'
}

function isWorkflowMissing(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false
    const e = err as { code?: string; response?: { status?: number } }
    if (e.code === 'ERR_INVALID_WORKFLOW_ID') return true
    if (e.response?.status === 404) return true
    return false
}

function toCanvasNode(
    node: RootState['flow']['nodes'][number] | undefined,
    nodeConfigs: RootState['flow']['nodeConfigs']
): CanvasNode | null {
    if (!node) return null
    const config = nodeConfigs[node.id]
    return {
        id: node.id,
        type: node.type,
        position: node.position ?? { x: 0, y: 0 },
        data: {
            ...(node.data as Record<string, unknown>),
            title: (node.data as { title?: string })?.title ?? node.id,
            config: config ?? (node.data as { config?: Record<string, unknown> })?.config,
        },
    }
}

export interface WorkspaceLayoutProps {
    /** Optional prompt from `/workspace?prompt=` — auto-sent once chat is ready. */
    initialPrompt?: string | null
}

/**
 * Unified workspace shell: Header + ChatPane (~42%) / warm canvas (~58%)
 * via ChatCanvas, VirtualCursor/CursorControlBar (cursor/*), and NodeInspector.
 * Gemini key via Header Settings. Redux/ChatCanvas run path preserved;
 * useAgentStore synced for workflow id + inspector.
 */
export default function WorkspaceLayout({ initialPrompt = null }: WorkspaceLayoutProps) {
    const router = useRouter()
    const dispatch = useDispatch<AppDispatch>()

    const [workflowData, setWorkflowData] = useState<WorkflowResponse | null>(null)
    const [workflowId, setWorkflowId] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [warning, setWarning] = useState<string | null>(null)
    const [handleDownloadImage, setHandleDownloadImage] = useState<(() => void) | undefined>()
    const [settingsOpenRequest, setSettingsOpenRequest] = useState<SettingsOpenRequest | null>(null)

    const selectedNodeID = useSelector((state: RootState) => state.flow.selectedNode)
    const nodes = useSelector((state: RootState) => state.flow.nodes)
    const nodeConfigs = useSelector((state: RootState) => state.flow.nodeConfigs)

    const setStoreWorkflowId = useAgentStore((s) => s.setWorkflowId)
    const seedDefaultIfEmpty = useAgentStore((s) => s.seedDefaultIfEmpty)
    const inspectedNodeId = useAgentStore((s) => s.inspectedNodeId)
    const setInspectedNodeId = useAgentStore((s) => s.setInspectedNodeId)
    const storeModel = useAgentStore((s) => s.model)
    const setStoreModel = useAgentStore((s) => s.setModel)

    const openGeminiSettings = useCallback(() => {
        setSettingsOpenRequest((prev) => ({
            requestId: (prev?.requestId ?? 0) + 1,
            focusProviderId: 'gemini',
        }))
    }, [])

    // Keep Zustand workflow id in sync; seed default Gemini graph when store canvas is empty.
    useEffect(() => {
        if (!workflowId) return
        setStoreWorkflowId(workflowId === LOCAL_DRAFT_WORKFLOW_ID ? null : workflowId)
        seedDefaultIfEmpty()
    }, [workflowId, setStoreWorkflowId, seedDefaultIfEmpty])

    // Bridge Redux selection ↔ store inspector id.
    useEffect(() => {
        setInspectedNodeId(selectedNodeID)
    }, [selectedNodeID, setInspectedNodeId])

    const inspectorNodeId = inspectedNodeId ?? selectedNodeID
    const inspectorNode = useMemo(() => {
        if (!inspectorNodeId) return null
        const node = nodes.find((n) => n.id === inspectorNodeId)
        return toCanvasNode(node, nodeConfigs)
    }, [inspectorNodeId, nodes, nodeConfigs])

    const closeInspector = useCallback(() => {
        setInspectedNodeId(null)
        dispatch(setSelectedNode({ nodeId: null }))
    }, [dispatch, setInspectedNodeId])

    const handleSystemPromptChange = useCallback(
        (value: string) => {
            if (!inspectorNodeId) return
            const existing = nodeConfigs[inspectorNodeId] || {}
            dispatch(
                updateNodeConfigOnly({
                    id: inspectorNodeId,
                    data: { ...existing, system_message: value },
                })
            )
        },
        [dispatch, inspectorNodeId, nodeConfigs]
    )

    const handleInspectorModelChange = useCallback(
        (model: GeminiModelId) => {
            setStoreModel(model)
            if (!inspectorNodeId) return
            const existing = nodeConfigs[inspectorNodeId] || {}
            const llmInfo =
                existing.llm_info && typeof existing.llm_info === 'object'
                    ? { ...(existing.llm_info as Record<string, unknown>) }
                    : {}
            dispatch(
                updateNodeConfigOnly({
                    id: inspectorNodeId,
                    data: {
                        ...existing,
                        llm_info: {
                            ...llmInfo,
                            model: model.startsWith('gemini/') ? model : `gemini/${model}`,
                        },
                    },
                })
            )
        },
        [dispatch, inspectorNodeId, nodeConfigs, setStoreModel]
    )

    useEffect(() => {
        if (!router.isReady) return

        dispatch(fetchNodeTypes())

        const bootstrap = async () => {
            try {
                setError(null)
                setWarning(null)

                const queryId = typeof router.query.id === 'string' ? router.query.id : null

                const loadWorkflow = async (id: string) => {
                    const existing = await getWorkflow(id)
                    setWorkflowData(existing)
                    setWorkflowId(existing.id)
                    dispatch(setWorkflowID(existing.id))
                    window.localStorage.setItem(WORKSPACE_WORKFLOW_STORAGE_KEY, existing.id)
                    if (existing.definition?.test_inputs) {
                        dispatch(setTestInputs(existing.definition.test_inputs))
                    }
                }

                // Soft-fail missing/stale/null/local ids — never crash the workspace overlay.
                if (isPersistedWorkflowId(queryId)) {
                    try {
                        await loadWorkflow(queryId!)
                        return
                    } catch (err) {
                        if (!isWorkflowMissing(err) && !isNetworkFailure(err)) {
                            console.warn('Workspace bootstrap: query workflow load failed, seeding', err)
                        }
                        // Fall through to list / create default Gemini agent
                    }
                } else if (queryId && queryId !== LOCAL_DRAFT_WORKFLOW_ID) {
                    // Clear stale ?id=null / local-* from the URL on the way to seed.
                    console.warn('Workspace bootstrap: ignoring non-persisted query id', queryId)
                }

                const storedId =
                    typeof window !== 'undefined'
                        ? window.localStorage.getItem(WORKSPACE_WORKFLOW_STORAGE_KEY)
                        : null

                if (isPersistedWorkflowId(storedId)) {
                    try {
                        await loadWorkflow(storedId!)
                        if (!isPersistedWorkflowId(queryId)) {
                            void router.replace(
                                {
                                    pathname: '/workspace',
                                    query: {
                                        id: storedId!,
                                        ...(typeof router.query.prompt === 'string'
                                            ? { prompt: router.query.prompt }
                                            : {}),
                                    },
                                },
                                undefined,
                                { shallow: true }
                            )
                        }
                        return
                    } catch (err) {
                        if (!isWorkflowMissing(err)) {
                            console.warn('Workspace bootstrap: stored workflow missing, clearing', err)
                        }
                        window.localStorage.removeItem(WORKSPACE_WORKFLOW_STORAGE_KEY)
                    }
                } else if (storedId) {
                    window.localStorage.removeItem(WORKSPACE_WORKFLOW_STORAGE_KEY)
                }

                const workflows = await getWorkflows(1, 50)
                const geminiAgent =
                    workflows.find((w) => w.name === 'Gemini Agent') ||
                    workflows.find(
                        (w) =>
                            w.definition?.spur_type === 'chatbot' &&
                            (w.name || '').toLowerCase().includes('gemini')
                    )

                if (geminiAgent) {
                    setWorkflowData(geminiAgent)
                    setWorkflowId(geminiAgent.id)
                    dispatch(setWorkflowID(geminiAgent.id))
                    window.localStorage.setItem(WORKSPACE_WORKFLOW_STORAGE_KEY, geminiAgent.id)
                    if (geminiAgent.definition?.test_inputs) {
                        dispatch(setTestInputs(geminiAgent.definition.test_inputs))
                    }
                    void router.replace(
                        {
                            pathname: '/workspace',
                            query: {
                                id: geminiAgent.id,
                                ...(typeof router.query.prompt === 'string'
                                    ? { prompt: router.query.prompt }
                                    : {}),
                            },
                        },
                        undefined,
                        { shallow: true }
                    )
                    return
                }

                const seeded = await createWorkflow(buildDefaultGeminiAgentWorkflow())
                setWorkflowData(seeded)
                setWorkflowId(seeded.id)
                dispatch(setWorkflowID(seeded.id))
                window.localStorage.setItem(WORKSPACE_WORKFLOW_STORAGE_KEY, seeded.id)
                void router.replace(
                    {
                        pathname: '/workspace',
                        query: {
                            id: seeded.id,
                            ...(typeof router.query.prompt === 'string'
                                ? { prompt: router.query.prompt }
                                : {}),
                        },
                    },
                    undefined,
                    { shallow: true }
                )
            } catch (err: unknown) {
                // Soft-fail: missing workflow / network → local Gemini draft, not overlay crash.
                if (isNetworkFailure(err) || isWorkflowMissing(err)) {
                    console.warn('Failed to bootstrap workspace; using local draft:', err)
                    const draft = buildLocalDraftWorkflow()
                    setWorkflowData(draft)
                    setWorkflowId(draft.id)
                    dispatch(setWorkflowID(draft.id))
                    setWarning(
                        isNetworkFailure(err)
                            ? 'Backend unreachable via /api — showing a local draft. Run ./start.sh (or acanva serve --sqlite) and refresh.'
                            : 'Could not load that workflow — showing a local Gemini Agent draft. Save to persist it.'
                    )
                    return
                }
                console.error('Failed to bootstrap workspace:', err)
                const msg =
                    err instanceof Error
                        ? err.message
                        : 'Failed to load workspace. Is the backend running on :6080?'
                setError(msg)
            }
        }

        void bootstrap()
        // Intentionally depend on query.id only — prompt is handled separately.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatch, router.isReady, router.query.id])

    // Fill locked App shell (h-full) with 100dvh/h-screen fallbacks; page never scrolls.
    // One motion shell for loading / error / ready — Landing→Workspace fade+scale
    // stays continuous and ?prompt= auto-send never flashes white mid-bootstrap.
    return (
        <motion.div
            variants={routePageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex h-full min-h-0 h-[100dvh] h-screen flex-col overflow-hidden text-[var(--ac-ink,#1A1915)]"
            style={{ background: 'var(--ac-page, #FAF9F5)' }}
        >
            {error ? (
                <>
                    <Header activePage="workspace" settingsOpenRequest={settingsOpenRequest} />
                    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-6 text-center">
                        <p className="text-danger">{error}</p>
                        <button
                            type="button"
                            className="acanva-btn-primary px-4 py-2 text-sm"
                            onClick={openGeminiSettings}
                        >
                            Open Gemini Settings
                        </button>
                        <p className="text-xs text-[var(--ac-muted,#6B675E)]">
                            Start the API with <code>acanva serve --sqlite</code> then refresh.
                        </p>
                    </div>
                </>
            ) : !workflowData || !workflowId ? (
                <div className="flex min-h-0 flex-1 items-center justify-center">
                    <LoadingSpinner />
                </div>
            ) : (
                <PersistGate
                    loading={
                        <div className="flex min-h-0 flex-1 items-center justify-center">
                            <LoadingSpinner />
                        </div>
                    }
                    persistor={persistor}
                >
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                        <motion.div
                            className="shrink-0"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.18, ease: PRIMARY_EASE }}
                        >
                            <Header
                                activePage="workspace"
                                handleDownloadImage={handleDownloadImage}
                                settingsOpenRequest={settingsOpenRequest}
                            />
                        </motion.div>

                        {warning ? (
                            <div
                                className="shrink-0 border-b px-4 py-2 text-sm"
                                style={{
                                    borderColor: 'var(--ac-border, #E5E0D5)',
                                    background: 'var(--ac-surface, #F5F3EC)',
                                    color: 'var(--ac-ink, #1A1915)',
                                }}
                            >
                                {warning}{' '}
                                <button
                                    type="button"
                                    className="underline"
                                    style={{ color: 'var(--ac-accent, #D97757)' }}
                                    onClick={() => window.location.reload()}
                                >
                                    Retry
                                </button>
                            </div>
                        ) : null}

                        <div className="min-h-0 flex-1 overflow-hidden">
                            <ChatCanvas
                                workflowData={workflowData as WorkflowCreateRequest}
                                workflowID={workflowId}
                                onDownloadImageInit={(handler) => setHandleDownloadImage(() => handler)}
                                defaultChatPercent={42}
                                chatOnLeft
                                hideNodeSidebar
                                initialPrompt={initialPrompt}
                            />
                        </div>

                        <NodeInspector
                            isOpen={Boolean(inspectorNodeId)}
                            onClose={closeInspector}
                            node={inspectorNode}
                            model={storeModel}
                            onModelChange={handleInspectorModelChange}
                            onSystemPromptChange={handleSystemPromptChange}
                        />
                    </div>
                </PersistGate>
            )}
        </motion.div>
    )
}
