/**
 * AgentCanva Phase 1 Zustand store — chat, ReactFlow graph, Gemini model, runs.
 * API calls go through `@/services/api` (verified paths from `@/types/agentcanva`).
 */

import axios from 'axios'
import { create } from 'zustand'

import {
    applyTaskStatusesToNodes,
    buildDefaultGeminiMultiAgentGraph,
    chatCalloutFromError,
    emptyCanvasCallout,
    getRunStatus,
    pollRunStatus,
    postCanvasPlan,
    RUN_STATUS_POLL_MS,
    seedDefaultGeminiGraphIfEmpty,
    startNonBlockingRun,
    type ChatInlineCallout,
    type PollRunStatusOptions,
    type PostCanvasPlanInput,
} from '@/services/api'
import {
    conversationFromMessages,
    GEMINI_DEFAULT_MODEL,
    GEMINI_MODELS,
    thinkingStepsFromActions,
    type CanvasActionPlan,
    type CanvasEdge,
    type CanvasNode,
    type ChatMessage,
    type CursorPlaybackSpeed,
    type GeminiModelId,
    type RunStatusSnapshot,
    type StartRunRequestBody,
    type ThinkingStep,
} from '@/types/agentcanva'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let messageSeq = 0
function nextMessageId(prefix = 'msg'): string {
    messageSeq += 1
    return `${prefix}-${Date.now()}-${messageSeq}`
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

function normalizeMessage(partial: Partial<ChatMessage> & Pick<ChatMessage, 'role'>): ChatMessage {
    const text = partial.message ?? partial.content ?? ''
    return {
        id: partial.id ?? nextMessageId(),
        role: partial.role,
        message: text,
        content: partial.content ?? text,
        runId: partial.runId,
        steps: partial.steps,
        thinking: partial.thinking,
        createdAt: partial.createdAt ?? new Date().toISOString(),
        attachments: partial.attachments,
    }
}

function isGeminiModelId(value: string): value is GeminiModelId {
    return (GEMINI_MODELS as readonly string[]).includes(value)
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export type AgentStoreState = {
    /** Chat thread */
    messages: ChatMessage[]
    /** ReactFlow graph */
    nodes: CanvasNode[]
    edges: CanvasEdge[]
    /** Gemini-only model pill */
    model: GeminiModelId
    /** Persisted / active workflow id (null = local draft) */
    workflowId: string | null
    /** Active run */
    runId: string | null
    runStatus: RunStatusSnapshot | null
    /** UI flags */
    isPlanning: boolean
    isRunning: boolean
    isPolling: boolean
    error: string | null
    /** Warm-red chat callout (GEMINI_API_KEY / canvas-plan / empty canvas). */
    callout: ChatInlineCallout | null
    /** Cursor choreography speed (shared with Agent 6) */
    cursorSpeed: CursorPlaybackSpeed
    /** Node currently open in inspector */
    inspectedNodeId: string | null
    /** Whether the default Gemini multi-agent graph was auto-seeded */
    didSeedDefault: boolean
}

/** Marker on ChatMessage.thinking for canvas UX notices mirrored into the Agent Chat pane. */
export const CHAT_NOTICE_THINKING = 'chat-notice'

export type AgentStoreActions = {
    // Chat
    setMessages: (messages: ChatMessage[]) => void
    addMessage: (message: Partial<ChatMessage> & Pick<ChatMessage, 'role'>) => ChatMessage
    appendAssistantMessage: (
        text: string,
        extras?: Partial<Pick<ChatMessage, 'steps' | 'runId' | 'thinking' | 'attachments'>>
    ) => ChatMessage
    /**
     * Stable, non-throwing append for canvas UX feedback (invalid connections, etc.).
     * Chat pane mirrors messages tagged with {@link CHAT_NOTICE_THINKING}.
     */
    appendChatNotice: (text: string) => ChatMessage
    updateMessage: (id: string, patch: Partial<ChatMessage>) => void
    clearMessages: () => void

    // Graph
    setNodes: (nodes: CanvasNode[]) => void
    setEdges: (edges: CanvasEdge[]) => void
    setGraph: (nodes: CanvasNode[], edges: CanvasEdge[]) => void
    updateNodeData: (nodeId: string, data: Partial<CanvasNode['data']>) => void
    resetNodeRunStatuses: () => void

    // Model (Gemini-only)
    setModel: (model: GeminiModelId | string) => void

    // Workflow / meta
    setWorkflowId: (id: string | null) => void
    setCursorSpeed: (speed: CursorPlaybackSpeed) => void
    setInspectedNodeId: (id: string | null) => void
    setError: (error: string | null) => void
    clearError: () => void
    setCallout: (callout: ChatInlineCallout | null) => void
    clearCallout: () => void

    /**
     * Seed the default Gemini multi-agent workflow (Input→Planner→Tool→Critic→Output)
     * when the canvas has no nodes. No-op if a graph already exists.
     */
    seedDefaultIfEmpty: (model?: GeminiModelId) => boolean

    /** Force-replace the canvas with the default Gemini multi-agent graph. */
    resetToDefaultGeminiWorkflow: (model?: GeminiModelId) => void

    // API orchestration
    requestCanvasPlan: (
        message: string,
        opts?: Omit<PostCanvasPlanInput, 'message' | 'nodes' | 'edges' | 'conversation'> & {
            includeConversation?: boolean
            conversation?: PostCanvasPlanInput['conversation']
        }
    ) => Promise<CanvasActionPlan>

    startRun: (
        workflowId?: string | null,
        body?: StartRunRequestBody
    ) => Promise<RunStatusSnapshot>

    /**
     * Poll GET /api/run/{run_id}/status/ every 500ms (singular `run`).
     * Updates `runStatus` + per-node taskStatus until terminal.
     */
    pollRun: (
        runId?: string | null,
        options?: PollRunStatusOptions
    ) => Promise<RunStatusSnapshot>

    startRunAndPoll: (
        workflowId?: string | null,
        body?: StartRunRequestBody,
        pollOptions?: PollRunStatusOptions
    ) => Promise<RunStatusSnapshot>

    /** Stop in-flight poll (AbortController). */
    cancelPolling: () => void

    /** Apply a status snapshot to store + node task statuses. */
    applyRunSnapshot: (snapshot: RunStatusSnapshot) => void

    reset: () => void
}

export type AgentStore = AgentStoreState & AgentStoreActions

const initialState: AgentStoreState = {
    messages: [],
    nodes: [],
    edges: [],
    model: GEMINI_DEFAULT_MODEL,
    workflowId: null,
    runId: null,
    runStatus: null,
    isPlanning: false,
    isRunning: false,
    isPolling: false,
    error: null,
    callout: null,
    cursorSpeed: '1x',
    inspectedNodeId: null,
    didSeedDefault: false,
}

/** Module-level abort for the active poll loop. */
let activePollAbort: AbortController | null = null
/** Bumped on cancel / new poll so stale onUpdate snapshots are ignored. */
let activePollGeneration = 0

export const useAgentStore = create<AgentStore>((set, get) => ({
    ...initialState,

    // ----- Chat -----
    setMessages: (messages) => set({ messages }),

    addMessage: (message) => {
        const next = normalizeMessage(message)
        set((s) => ({ messages: [...s.messages, next] }))
        return next
    },

    appendAssistantMessage: (text, extras) => {
        const next = normalizeMessage({
            role: 'assistant',
            message: text,
            ...extras,
        })
        set((s) => ({ messages: [...s.messages, next] }))
        return next
    },

    appendChatNotice: (text) => {
        const trimmed = text.trim()
        if (!trimmed) {
            return normalizeMessage({ role: 'assistant', message: '', thinking: CHAT_NOTICE_THINKING })
        }
        // Deduplicate identical notices that arrive within a short window (connect drag spam).
        const recent = get().messages.slice(-6)
        const dup = recent.find(
            (m) =>
                m.thinking === CHAT_NOTICE_THINKING &&
                (m.message === trimmed || m.content === trimmed) &&
                m.createdAt &&
                Date.now() - Date.parse(m.createdAt) < 2500
        )
        if (dup) return dup

        const next = normalizeMessage({
            role: 'assistant',
            message: trimmed,
            thinking: CHAT_NOTICE_THINKING,
        })
        set((s) => ({ messages: [...s.messages, next] }))
        return next
    },

    updateMessage: (id, patch) =>
        set((s) => ({
            messages: s.messages.map((m) =>
                m.id === id
                    ? {
                          ...m,
                          ...patch,
                          message: patch.message ?? patch.content ?? m.message,
                          content: patch.content ?? patch.message ?? m.content,
                      }
                    : m
            ),
        })),

    clearMessages: () => set({ messages: [] }),

    // ----- Graph -----
    setNodes: (nodes) => set({ nodes }),
    setEdges: (edges) => set({ edges }),
    setGraph: (nodes, edges) => set({ nodes, edges }),

    updateNodeData: (nodeId, data) =>
        set((s) => ({
            nodes: s.nodes.map((n) =>
                n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n
            ),
        })),

    resetNodeRunStatuses: () =>
        set((s) => ({
            nodes: s.nodes.map((n) => ({
                ...n,
                data: {
                    ...n.data,
                    taskStatus: undefined,
                    status: undefined,
                    run: undefined,
                    error: undefined,
                    outputPreview: undefined,
                    latencyMs: undefined,
                },
            })),
        })),

    // ----- Model -----
    setModel: (model) => {
        if (isGeminiModelId(model)) {
            set({ model })
            return
        }
        // Strip provider prefix if callers pass gemini/gemini-2.5-flash
        const stripped = model.replace(/^gemini\//, '')
        if (isGeminiModelId(stripped)) {
            set({ model: stripped })
            return
        }
        set({ model: GEMINI_DEFAULT_MODEL })
    },

    // ----- Meta -----
    setWorkflowId: (workflowId) => set({ workflowId }),
    setCursorSpeed: (cursorSpeed) => set({ cursorSpeed }),
    setInspectedNodeId: (inspectedNodeId) => set({ inspectedNodeId }),
    setError: (error) => set({ error }),
    clearError: () => set({ error: null, callout: null }),
    setCallout: (callout) =>
        set({
            callout,
            error: callout?.message ?? null,
        }),
    clearCallout: () => set({ callout: null, error: null }),

    // ----- Seed -----
    seedDefaultIfEmpty: (model) => {
        const state = get()
        const result = seedDefaultGeminiGraphIfEmpty(
            state.nodes,
            state.edges,
            model ?? state.model
        )
        if (!result.seeded) return false
        set({
            nodes: result.nodes,
            edges: result.edges,
            didSeedDefault: true,
        })
        return true
    },

    resetToDefaultGeminiWorkflow: (model) => {
        const m = model ?? get().model
        const { nodes, edges } = buildDefaultGeminiMultiAgentGraph(m)
        set({
            nodes,
            edges,
            didSeedDefault: true,
            runId: null,
            runStatus: null,
            isRunning: false,
            isPolling: false,
            error: null,
        })
    },

    // ----- Canvas plan -----
    requestCanvasPlan: async (message, opts = {}) => {
        const state = get()
        state.seedDefaultIfEmpty()

        if (!get().nodes.length) {
            const callout = emptyCanvasCallout()
            set({ isPlanning: false, callout, error: callout.message })
            throw new Error(callout.message)
        }

        set({ isPlanning: true, error: null, callout: null })
        try {
            const includeConversation = opts.includeConversation !== false
            const conversation =
                opts.conversation ??
                (includeConversation ? conversationFromMessages(get().messages) : undefined)

            const plan = await postCanvasPlan({
                message,
                nodes: get().nodes,
                edges: get().edges,
                available_node_types: opts.available_node_types,
                graph: opts.graph,
                conversation,
            })

            const steps: ThinkingStep[] = thinkingStepsFromActions(plan.actions)
            get().appendAssistantMessage(plan.assistant_message || 'Updated the canvas.', {
                steps,
            })

            return plan
        } catch (err) {
            const callout = chatCalloutFromError(err)
            set({ error: callout.message, callout })
            throw err
        } finally {
            set({ isPlanning: false })
        }
    },

    // ----- Runs -----
    applyRunSnapshot: (snapshot) => {
        set((s) => ({
            runId: snapshot.id || s.runId,
            runStatus: snapshot,
            nodes: applyTaskStatusesToNodes(s.nodes, snapshot.tasks),
            isRunning:
                snapshot.status === 'PENDING' ||
                snapshot.status === 'RUNNING' ||
                snapshot.status === 'PAUSED',
        }))
    },

    startRun: async (workflowId, body = {}) => {
        const id = workflowId ?? get().workflowId
        if (!id) {
            const msg = 'No workflow id — cannot start run'
            set({ error: msg, callout: null })
            throw new Error(msg)
        }

        get().seedDefaultIfEmpty()
        get().cancelPolling()
        get().resetNodeRunStatuses()
        set({ isRunning: true, error: null, callout: null, runStatus: null })

        try {
            const snapshot = await startNonBlockingRun(id, body)
            get().applyRunSnapshot(snapshot)
            set({ runId: snapshot.id })
            return snapshot
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to start run'
            set({ error: msg, isRunning: false })
            throw err
        }
    },

    pollRun: async (runId, options = {}) => {
        const id = runId ?? get().runId
        if (!id) {
            const msg = 'No run id — cannot poll status'
            set({ error: msg })
            throw new Error(msg)
        }

        get().cancelPolling()
        const abort = new AbortController()
        activePollAbort = abort
        const generation = ++activePollGeneration

        set({ isPolling: true, error: null })

        const { promise } = pollRunStatus(id, {
            intervalMs: options.intervalMs ?? RUN_STATUS_POLL_MS,
            signal: abort.signal,
            timeoutMs: options.timeoutMs,
            onUpdate: (snapshot) => {
                // Ignore stale polls after Take Over / Stop / new send.
                if (generation !== activePollGeneration || abort.signal.aborted) return
                get().applyRunSnapshot(snapshot)
                options.onUpdate?.(snapshot)
            },
        })

        try {
            // Prime with an immediate fetch if poller hasn't landed yet
            try {
                const first = await getRunStatus(id, { signal: abort.signal })
                if (generation === activePollGeneration && !abort.signal.aborted) {
                    get().applyRunSnapshot(first)
                }
            } catch {
                // poller will retry / surface error
            }

            const final = await promise
            if (generation === activePollGeneration && !abort.signal.aborted) {
                get().applyRunSnapshot(final)
            }
            return final
        } catch (err) {
            if (isAbortError(err)) {
                // AbortController cleanup / Take Over / Stop — not a fatal overlay error.
                return (
                    get().runStatus ?? {
                        id,
                        status: 'CANCELLED',
                        tasks: [],
                    }
                )
            }
            const msg = err instanceof Error ? err.message : 'Run status poll failed'
            set({ error: msg })
            throw err
        } finally {
            if (activePollAbort === abort) activePollAbort = null
            if (generation === activePollGeneration) {
                set({ isPolling: false, isRunning: false })
            }
        }
    },

    startRunAndPoll: async (workflowId, body = {}, pollOptions = {}) => {
        const started = await get().startRun(workflowId, body)
        return get().pollRun(started.id, pollOptions)
    },

    cancelPolling: () => {
        activePollGeneration += 1
        if (activePollAbort) {
            activePollAbort.abort()
            activePollAbort = null
        }
        set({ isPolling: false, isRunning: false })
    },

    reset: () => {
        get().cancelPolling()
        set({ ...initialState })
    },
}))

// ---------------------------------------------------------------------------
// Selectors (stable helpers for components)
// ---------------------------------------------------------------------------

export const selectMessages = (s: AgentStore) => s.messages
export const selectNodes = (s: AgentStore) => s.nodes
export const selectEdges = (s: AgentStore) => s.edges
export const selectModel = (s: AgentStore) => s.model
export const selectIsBusy = (s: AgentStore) => s.isPlanning || s.isRunning || s.isPolling
export const selectRunStatus = (s: AgentStore) => s.runStatus

export { GEMINI_DEFAULT_MODEL, GEMINI_MODELS }
export {
    RUN_STATUS_POLL_MS,
    chatCalloutFromError,
    emptyCanvasCallout,
    missingGeminiKeyCallout,
    canvasPlanFailedCallout,
    genericChatCallout,
    runCancelledCallout,
} from '@/services/api'
export type { ChatInlineCallout, ChatCalloutKind } from '@/services/api'
