import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'

import {
    connect,
    deleteNode,
    resetRun,
    updateNodeConfigOnly,
    updateNodeDataOnly,
} from '../store/flowSlice'
import store, { RootState } from '../store/store'
import { getRunStatus, startRun } from '../utils/api'
import { persistWorkflowFromStore } from './useSaveWorkflow'

export interface ChatAttachment {
    name: string
    mime_type: string
    data_url: string
}

interface UseChatWorkflowExecutionProps {
    workflowID?: string
    sessionId?: string | null
}

export interface ExecutionStep {
    nodeId: string
    title: string
    status: string
    detail?: string
}

interface ChatMessage {
    role: string
    message: string
    runId?: string
    steps?: ExecutionStep[]
    thinking?: string
}

const POLL_MS = 750

/** Collapse executor tracebacks into a single clear chat line. */
function formatRunErrorForChat(raw: string): string {
    if (!raw) return 'Workflow execution failed'
    const unconnected = raw.match(/UnconnectedNodeError:\s*(.+)/)
    if (unconnected?.[1]) {
        return unconnected[1].split('\n')[0].trim()
    }
    if (/vector_index_id/i.test(raw) && /RetrieverNodeConfig|ValidationError/i.test(raw)) {
        return (
            'Retriever needs a ready Vector Index (vector_index_id). ' +
            'Select one in the node sidebar, or remove the Retriever and use chat file attachments.'
        )
    }
    const noInput = raw.match(/Node .+ has no input/)
    if (noInput) return noInput[0]
    if (raw.includes('Traceback')) {
        const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean)
        const last = lines[lines.length - 1]
        if (last && !last.startsWith('File ') && !last.startsWith('Traceback')) {
            return last
        }
    }
    return raw.length > 400 ? `${raw.slice(0, 400)}…` : raw
}

function isAbortError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false
    if (err instanceof DOMException && err.name === 'AbortError') return true
    if (err instanceof Error && err.name === 'AbortError') return true
    if (axios.isCancel(err)) return true
    if (axios.isAxiosError(err) && err.code === 'ERR_CANCELED') return true
    if ('code' in err && (err as { code?: string }).code === 'ERR_CANCELED') return true
    return false
}

export const useChatWorkflowExecution = ({
    workflowID,
    sessionId: providedSessionId,
}: UseChatWorkflowExecutionProps) => {
    const dispatch = useDispatch()
    const nodeConfigs = useSelector((state: RootState) => state.flow.nodeConfigs)
    const [isLoading, setIsLoading] = useState<boolean>(false)
    const [error, setError] = useState<string | null>(null)
    const [liveSteps, setLiveSteps] = useState<ExecutionStep[]>([])

    /** Monotonic generation — bumps on new send / stop / unmount so stale polls cannot write. */
    const runGenerationRef = useRef(0)
    const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const pollAbortRef = useRef<AbortController | null>(null)
    const mountedRef = useRef(true)

    const [sessionId, setSessionId] = useState<string>(() => {
        if (providedSessionId) return providedSessionId
        if (typeof window !== 'undefined' && workflowID) {
            const key = `agentcanva_chat_session_${workflowID}`
            const existing = window.localStorage.getItem(key)
            if (existing) return existing
            const created = `chat_session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
            try {
                window.localStorage.setItem(key, created)
            } catch {
                // ignore
            }
            return created
        }
        return `chat_session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
    })

    useEffect(() => {
        if (providedSessionId) {
            setSessionId(providedSessionId)
            return
        }
        if (!workflowID || typeof window === 'undefined') return
        const key = `agentcanva_chat_session_${workflowID}`
        let existing = window.localStorage.getItem(key)
        if (!existing) {
            existing = `chat_session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
            try {
                window.localStorage.setItem(key, existing)
            } catch {
                // ignore
            }
        }
        setSessionId(existing)
    }, [providedSessionId, workflowID])

    const clearPollTimer = useCallback(() => {
        if (pollTimerRef.current != null) {
            clearTimeout(pollTimerRef.current)
            pollTimerRef.current = null
        }
    }, [])

    /**
     * Abort in-flight status fetches + clear scheduled poll ticks.
     * Bumps generation so any late async tick cannot dispatch stale node/edge updates.
     */
    const stopExecution = useCallback(
        (opts?: { clearError?: boolean }) => {
            runGenerationRef.current += 1
            clearPollTimer()
            if (pollAbortRef.current) {
                pollAbortRef.current.abort()
                pollAbortRef.current = null
            }
            if (mountedRef.current) {
                setIsLoading(false)
                setLiveSteps([])
                if (opts?.clearError) setError(null)
            }
        },
        [clearPollTimer]
    )

    /** Alias kept for ChatCanvas / Chat unmount cleanup. */
    const cleanup = stopExecution

    useEffect(() => {
        mountedRef.current = true
        return () => {
            mountedRef.current = false
            stopExecution()
        }
    }, [stopExecution])

    const updateNodeStatuses = useCallback(
        (tasks: any[], generation: number) => {
            // Drop stale updates from an aborted or superseded run.
            if (generation !== runGenerationRef.current || !mountedRef.current) return []

            if (tasks.length === 0) return []

            const steps: ExecutionStep[] = []
            const latestNodes = store.getState().flow.nodes

            tasks.forEach((task) => {
                if (generation !== runGenerationRef.current) return

                const nodeId = task.node_id
                let node = latestNodes.find((n) => n.id === nodeId || n.data.title === nodeId)

                if (!node) {
                    const state = store.getState()
                    const correspondingNodeId = Object.keys(state.flow.nodeConfigs).find(
                        (key) => state.flow.nodeConfigs[key].title === nodeId
                    )
                    if (correspondingNodeId) {
                        node = latestNodes.find((n) => n.id === correspondingNodeId)
                    }
                }

                const title = node?.data?.title || nodeId
                const detail =
                    task.error ||
                    (task.outputs
                        ? typeof task.outputs === 'string'
                            ? task.outputs
                            : JSON.stringify(task.outputs).slice(0, 280)
                        : undefined)

                steps.push({
                    nodeId,
                    title: String(title),
                    status: task.status,
                    detail,
                })

                if (!node) return

                if (task.subworkflow_output) {
                    Object.entries(task.subworkflow_output).forEach(([subNodeId, outputs]) => {
                        const subNode = latestNodes.find(
                            (n) => n.id === subNodeId || n.data.title === subNodeId
                        )
                        if (subNode) {
                            dispatch(
                                updateNodeDataOnly({
                                    id: subNode.id,
                                    data: {
                                        run: outputs,
                                        taskStatus: 'COMPLETED',
                                    },
                                })
                            )
                        }
                    })
                }

                dispatch(
                    updateNodeDataOnly({
                        id: node.id,
                        data: {
                            run: { ...(task.outputs || {}) },
                            error: task.error || null,
                            taskStatus: task.status,
                        },
                    })
                )
            })

            if (generation === runGenerationRef.current && mountedRef.current) {
                setLiveSteps(steps)
            }
            return steps
        },
        [dispatch]
    )

    const executeWorkflow = useCallback(
        async (
            message: string,
            attachments: ChatAttachment[] = [],
            priorMessages: Array<{ role: string; message: string }> = [],
            inputOverride?: Record<string, unknown>
        ): Promise<ChatMessage | null> => {
            if (!workflowID) {
                setError('No workflow connected')
                return null
            }

            // Cancel any prior poll so duplicate intervals never fight.
            stopExecution({ clearError: true })
            const generation = runGenerationRef.current
            const abort = new AbortController()
            pollAbortRef.current = abort

            try {
                if (mountedRef.current) {
                    setIsLoading(true)
                    setError(null)
                    setLiveSteps([])
                }

                dispatch(resetRun())

                // Accumulated chat context for the canvas input node / LLM history.
                const message_history = priorMessages
                    .filter((m) => m.role === 'user' || m.role === 'assistant')
                    .map((m) => ({
                        role: m.role,
                        content: m.message.replace(/\n\n_Attached:[\s\S]*$/, ''),
                    }))

                const conversation_context =
                    message_history.length > 0
                        ? message_history
                              .slice(-20)
                              .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
                              .join('\n')
                        : ''

                // If any LLM node already consumes message_history, keep user_message
                // as the latest turn only. Otherwise fold prior turns into user_message
                // so graphs that only template {{input_node.user_message}} still get context.
                const graphUsesMessageHistory = Object.values(nodeConfigs || {}).some(
                    (cfg: any) => cfg?.enable_message_history
                )
                const user_message =
                    !graphUsesMessageHistory && conversation_context
                        ? `Prior conversation:\n${conversation_context}\n\nCurrent message:\n${message}`
                        : message

                const flowState = store.getState().flow
                const inputNode =
                    flowState.nodes.find(
                        (n) => n.type === 'InputNode' && !n.parentId
                    ) || flowState.nodes.find((n) => n.type === 'InputNode')
                const inputNodeId = inputNode?.id || 'input_node'
                const inputTitle =
                    (inputNode &&
                        (flowState.nodeConfigs[inputNode.id]?.title ||
                            inputNode.data?.title)) ||
                    'input_node'

                const inputPayload: Record<string, any> = {
                    user_message,
                    latest_user_message: message,
                    session_id: sessionId,
                    message_history,
                    conversation_context,
                    ...(inputOverride || {}),
                }
                if (attachments.length > 0) {
                    inputPayload.attachments = attachments
                    // Prefer first image/PDF/file for Gemini multimodal url_variables
                    const media =
                        attachments.find(
                            (a) =>
                                a.mime_type.startsWith('image/') ||
                                a.mime_type === 'application/pdf' ||
                                !!a.data_url
                        ) || attachments[0]
                    if (media?.data_url) {
                        inputPayload.file = media.data_url
                        inputPayload.image_url = media.data_url
                    }

                    // Existing graphs often have url_variables: null on Planner.
                    // Wire file into the first Gemini LLM so PDF/image chat works
                    // without requiring canvas-plan to add an orphan Retriever.
                    const fileRef = `${inputTitle}.file`
                    for (const node of flowState.nodes) {
                        if (
                            node.type !== 'SingleLLMCallNode' &&
                            node.type !== 'AgentNode'
                        ) {
                            continue
                        }
                        const cfg = flowState.nodeConfigs[node.id] || {}
                        if (cfg?.url_variables?.file) continue
                        dispatch(
                            updateNodeConfigOnly({
                                id: node.id,
                                data: {
                                    url_variables: {
                                        ...(cfg.url_variables || {}),
                                        file: fileRef,
                                    },
                                },
                            })
                        )
                        // Only need one multimodal consumer for chat attachments.
                        break
                    }
                }

                // Remove Retrievers with empty vector_index_id and bridge their edges.
                // Canvas-plan often inserts "Document Retriever" for chat PDFs with
                // vector_index_id=null, which crashes NodeFactory validation.
                {
                    const live = store.getState().flow
                    const broken = live.nodes.filter((n) => {
                        if (n.type !== 'RetrieverNode' || n.parentId) return false
                        const vid = live.nodeConfigs[n.id]?.vector_index_id
                        return typeof vid !== 'string' || !vid.trim()
                    })
                    for (const retriever of broken) {
                        const inbound = live.edges.filter((e) => e.target === retriever.id)
                        const outbound = live.edges.filter((e) => e.source === retriever.id)
                        for (const inn of inbound) {
                            for (const out of outbound) {
                                const already = live.edges.some(
                                    (e) => e.source === inn.source && e.target === out.target
                                )
                                if (already) continue
                                dispatch(
                                    connect({
                                        connection: {
                                            source: inn.source,
                                            target: out.target,
                                            sourceHandle: inn.sourceHandle || undefined,
                                            targetHandle: out.targetHandle || undefined,
                                        },
                                    })
                                )
                            }
                        }
                        dispatch(deleteNode({ nodeId: retriever.id }))
                    }
                }

                // Flush canvas (including any url_variables / plan edges) before start_run.
                await persistWorkflowFromStore(workflowID)

                // Always run the live canvas graph via start_run with full input context.
                const result = await startRun(
                    workflowID,
                    {
                        [inputNodeId]: inputPayload,
                    },
                    null,
                    'non_blocking'
                )

                if (abort.signal.aborted || generation !== runGenerationRef.current) {
                    if (mountedRef.current) setIsLoading(false)
                    return {
                        role: 'assistant',
                        message: 'Run cancelled.',
                    }
                }

                const runID = result.id

                return await new Promise<ChatMessage | null>((resolve) => {
                    const finish = (payload: ChatMessage | null) => {
                        clearPollTimer()
                        if (pollAbortRef.current === abort) {
                            pollAbortRef.current = null
                        }
                        if (mountedRef.current && generation === runGenerationRef.current) {
                            setIsLoading(false)
                        }
                        resolve(payload)
                    }

                    const onAbort = () => {
                        clearPollTimer()
                        finish({
                            role: 'assistant',
                            message: 'Run cancelled.',
                            runId: runID,
                        })
                    }
                    abort.signal.addEventListener('abort', onAbort, { once: true })

                    const tick = async () => {
                        if (abort.signal.aborted || generation !== runGenerationRef.current) {
                            // onAbort / generation bump settles the promise; avoid uncaught work.
                            return
                        }
                        try {
                            // Singular GET /api/run/{id}/status/ via utils/api.getRunStatus
                            const statusResponse = await getRunStatus(runID)
                            if (abort.signal.aborted || generation !== runGenerationRef.current) {
                                // Aborted mid-request — onAbort handles settle; don't throw.
                                return
                            }

                            const tasks = statusResponse.tasks || []
                            const steps = updateNodeStatuses(tasks, generation) || []

                            if (
                                statusResponse.status === 'COMPLETED' ||
                                statusResponse.status === 'FAILED'
                            ) {
                                abort.signal.removeEventListener('abort', onAbort)

                                const definition = statusResponse.workflow_version?.definition
                                const outputNode = definition?.nodes?.find(
                                    (node: any) => node.node_type === 'OutputNode'
                                )

                                if (!outputNode) {
                                    if (mountedRef.current && generation === runGenerationRef.current) {
                                        setError('No output node found in workflow')
                                    }
                                    finish({
                                        role: 'assistant',
                                        message: 'Error: No output node found in workflow',
                                        steps,
                                    })
                                    return
                                }

                                const outputTask = tasks.find(
                                    (task: any) =>
                                        task.status === 'COMPLETED' &&
                                        (task.node_id === outputNode.id ||
                                            task.node_id === outputNode.title) &&
                                        task.outputs
                                )

                                const thinking = steps
                                    .map((s) => `${s.title}: ${s.status}`)
                                    .join(' → ')

                                if (outputTask?.outputs) {
                                    const outputContent =
                                        outputTask.outputs.assistant_message ||
                                        outputTask.outputs.response ||
                                        JSON.stringify(outputTask.outputs)

                                    finish({
                                        role: 'assistant',
                                        message:
                                            typeof outputContent === 'string'
                                                ? outputContent
                                                : JSON.stringify(outputContent),
                                        runId: runID,
                                        steps,
                                        thinking,
                                    })
                                } else if (statusResponse.status === 'FAILED') {
                                    const failedTask = tasks.find((task: any) => task.status === 'FAILED')
                                    const rawError = failedTask?.error || 'Workflow execution failed'
                                    // Prefer a short user-facing line over a Python traceback.
                                    const errorMessage = formatRunErrorForChat(rawError)
                                    if (mountedRef.current && generation === runGenerationRef.current) {
                                        setError(errorMessage)
                                    }
                                    finish({
                                        role: 'assistant',
                                        message: `Error: ${errorMessage}`,
                                        runId: runID,
                                        steps,
                                        thinking,
                                    })
                                } else {
                                    if (mountedRef.current && generation === runGenerationRef.current) {
                                        setError('Workflow completed but no response was generated')
                                    }
                                    finish({
                                        role: 'assistant',
                                        message: "Sorry, I couldn't generate a response.",
                                        runId: runID,
                                        steps,
                                        thinking,
                                    })
                                }
                                return
                            }

                            // Schedule next tick only after this one finishes (no overlapping polls).
                            pollTimerRef.current = setTimeout(() => {
                                void tick()
                            }, POLL_MS)
                        } catch (err) {
                            if (abort.signal.aborted || isAbortError(err)) {
                                return
                            }
                            console.error('Error checking workflow status:', err)
                            abort.signal.removeEventListener('abort', onAbort)
                            if (mountedRef.current && generation === runGenerationRef.current) {
                                setError('Error checking workflow status')
                            }
                            finish({
                                role: 'assistant',
                                message: 'Sorry, an error occurred while processing your message.',
                            })
                        }
                    }

                    void tick()
                })
            } catch (err: any) {
                if (isAbortError(err) || generation !== runGenerationRef.current) {
                    if (mountedRef.current) setIsLoading(false)
                    return {
                        role: 'assistant',
                        message: 'Run cancelled.',
                    }
                }
                console.error('Error executing chat workflow:', err)
                if (mountedRef.current) {
                    setIsLoading(false)
                    setError(err?.message || 'Failed to execute workflow')
                }
                return {
                    role: 'assistant',
                    message: 'Sorry, an error occurred while processing your message.',
                }
            }
        },
        [
            workflowID,
            sessionId,
            dispatch,
            updateNodeStatuses,
            nodeConfigs,
            stopExecution,
            clearPollTimer,
        ]
    )

    return {
        isLoading,
        error,
        executeWorkflow,
        /** Abort polls + clear loading (unmount, Take Over, Stop, new send). */
        stopExecution,
        cleanup,
        sessionId,
        liveSteps,
        clearError: () => setError(null),
    }
}
