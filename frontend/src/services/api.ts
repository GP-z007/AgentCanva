/**
 * Thin AgentCanva API client for the Phase 1 rebuild.
 * Paths come from `@/types/agentcanva` `API_PATHS` (see REBUILD_CONTRACT.md).
 *
 * Verified routes:
 * - POST /api/agent/canvas-plan
 * - POST /api/wf/{id}/start_run/?run_type=non_blocking
 * - GET  /api/run/{run_id}/status/  (singular `run`, not `runs`)
 */

import axios, { AxiosError } from 'axios'

import {
    API_PATHS,
    GEMINI_API_KEY_ENV,
    GEMINI_DEFAULT_MODEL,
    buildCanvasPlanRequest,
    isCanvasActionPlan,
    type CanvasActionPlan,
    type CanvasEdge,
    type CanvasNode,
    type CanvasNodeData,
    type CanvasPlanRequest,
    type ChatMessage,
    type GeminiModelId,
    type RunStatus,
    type RunStatusSnapshot,
    type StartRunRequestBody,
} from '@/types/agentcanva'
import {
    clearClientGeminiApiKey,
    geminiByokHeaders,
    getClientGeminiApiKey,
    hasClientGeminiApiKey,
    setClientGeminiApiKey,
} from '@/utils/geminiByok'
import { openaiByokHeaders } from '@/utils/openaiByok'

function byokHeaders(): Record<string, string> {
    return { ...geminiByokHeaders(), ...openaiByokHeaders() }
}

// ---------------------------------------------------------------------------
// Base URL — same-origin `/api` in the browser (Next rewrites → :6080 in dev)
// ---------------------------------------------------------------------------

export function resolveApiBaseUrl(): string {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) {
        return process.env.NEXT_PUBLIC_API_BASE_URL
    }
    if (typeof window !== 'undefined') {
        return `${window.location.protocol}//${window.location.host}/api`
    }
    const backend = (process.env.BACKEND_URL || 'http://127.0.0.1:6080').replace(/\/$/, '')
    return `${backend}/api`
}

export const API_BASE_URL = resolveApiBaseUrl()

function url(path: string): string {
    return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

// ---------------------------------------------------------------------------
// Errors + warm-red chat callouts (inline, never infinite spinner)
// ---------------------------------------------------------------------------

export class CanvasPlanUnavailableError extends Error {
    status?: number

    constructor(message: string, status?: number) {
        super(message)
        this.name = 'CanvasPlanUnavailableError'
        this.status = status
    }
}

function errorDetail(data: unknown, fallback: string): string {
    if (typeof data === 'object' && data !== null && 'detail' in data) {
        const detail = (data as { detail?: unknown }).detail
        if (typeof detail === 'string' && detail.trim()) return detail
    }
    return fallback
}

/** Warm-red (#B83A2D) inline callout kinds the chat pane can render. */
export type ChatCalloutKind =
    | 'gemini_api_key'
    | 'canvas_plan_failed'
    | 'empty_canvas'
    | 'run_cancelled'
    | 'generic'

export type ChatInlineCallout = {
    kind: ChatCalloutKind
    /** Always danger for this polish pass — maps to `--ac-danger` / #B83A2D. */
    tone: 'danger'
    message: string
}

export function missingGeminiKeyCallout(detail?: string): ChatInlineCallout {
    return {
        kind: 'gemini_api_key',
        tone: 'danger',
        message:
            detail?.trim() ||
            `Missing ${GEMINI_API_KEY_ENV}. Add it in Settings, then try again.`,
    }
}

export function canvasPlanFailedCallout(detail?: string): ChatInlineCallout {
    return {
        kind: 'canvas_plan_failed',
        tone: 'danger',
        message: detail?.trim() || 'Canvas plan failed. Check Gemini connectivity and try again.',
    }
}

export function emptyCanvasCallout(): ChatInlineCallout {
    return {
        kind: 'empty_canvas',
        tone: 'danger',
        message: 'Canvas is empty — seed a Gemini workflow before chatting, or ask the agent to add nodes.',
    }
}

export function runCancelledCallout(detail?: string): ChatInlineCallout {
    return {
        kind: 'run_cancelled',
        tone: 'danger',
        message: detail?.trim() || 'Run cancelled.',
    }
}

export function genericChatCallout(message: string): ChatInlineCallout {
    return {
        kind: 'generic',
        tone: 'danger',
        message: message.trim() || 'Something went wrong.',
    }
}

/** Classify canvas-plan / Gemini failures into a warm-red callout. */
export function chatCalloutFromError(err: unknown): ChatInlineCallout {
    if (err instanceof CanvasPlanUnavailableError) {
        const msg = err.message || ''
        if (
            err.status === 400 ||
            /GEMINI_API_KEY/i.test(msg) ||
            /api[_ ]?key/i.test(msg) ||
            /missing.*key/i.test(msg)
        ) {
            return missingGeminiKeyCallout(msg)
        }
        return canvasPlanFailedCallout(msg)
    }
    if (err instanceof Error) {
        if (/GEMINI_API_KEY/i.test(err.message) || /api[_ ]?key/i.test(err.message)) {
            return missingGeminiKeyCallout(err.message)
        }
        return genericChatCallout(err.message)
    }
    return genericChatCallout('Unexpected error')
}

// ---------------------------------------------------------------------------
// Canvas plan — POST /api/agent/canvas-plan
// ---------------------------------------------------------------------------

export type PostCanvasPlanInput = {
    message: string
    graph?: CanvasPlanRequest['graph']
    nodes?: CanvasNode[]
    edges?: CanvasEdge[]
    available_node_types?: string[] | null
    conversation?: CanvasPlanRequest['conversation'] | ChatMessage[]
}

/**
 * Ask Gemini for a CanvasActionPlan.
 * Soft-fails with CanvasPlanUnavailableError on 400 / 404 / 502 / network.
 */
export async function postCanvasPlan(input: PostCanvasPlanInput): Promise<CanvasActionPlan> {
    const payload = buildCanvasPlanRequest({
        message: input.message,
        graph: input.graph,
        nodes: input.nodes,
        edges: input.edges,
        available_node_types: input.available_node_types,
        conversation: input.conversation,
    })

    try {
        const response = await axios.post<unknown>(url(API_PATHS.canvasPlan), payload, {
            validateStatus: () => true,
            headers: geminiByokHeaders(),
        })
        const status = response.status

        if (status === 400 || status === 502) {
            throw new CanvasPlanUnavailableError(
                errorDetail(
                    response.data,
                    status === 400
                        ? 'Canvas plan rejected (check GEMINI_API_KEY).'
                        : 'Canvas plan upstream failed.'
                ),
                status
            )
        }
        if (status === 404) {
            throw new CanvasPlanUnavailableError('Canvas control endpoint is not available yet.', 404)
        }
        if (status < 200 || status >= 300) {
            throw new CanvasPlanUnavailableError(
                errorDetail(response.data, `Canvas plan failed with status ${status}`),
                status
            )
        }

        if (isCanvasActionPlan(response.data)) {
            return {
                assistant_message: response.data.assistant_message ?? '',
                actions: Array.isArray(response.data.actions) ? response.data.actions : [],
            }
        }

        const raw = response.data as Partial<CanvasActionPlan> | null
        return {
            assistant_message: raw?.assistant_message ?? '',
            actions: Array.isArray(raw?.actions) ? raw!.actions : [],
        }
    } catch (error) {
        if (error instanceof CanvasPlanUnavailableError) throw error
        // AbortController / axios cancel — rethrow so callers soft-swallow (not fatal overlay).
        if (
            (error instanceof DOMException && error.name === 'AbortError') ||
            (error instanceof Error && error.name === 'AbortError') ||
            axios.isCancel(error) ||
            (axios.isAxiosError(error) && error.code === 'ERR_CANCELED')
        ) {
            throw error
        }
        if (axios.isAxiosError(error)) {
            const status = error.response?.status
            if (
                status === 400 ||
                status === 404 ||
                status === 502 ||
                status === undefined ||
                error.code === 'ERR_NETWORK'
            ) {
                throw new CanvasPlanUnavailableError(
                    errorDetail(
                        error.response?.data,
                        'Canvas control is unavailable. Falling back to running the current graph.'
                    ),
                    status
                )
            }
            throw new Error(
                errorDetail(error.response?.data, error.message || 'Canvas plan request failed')
            )
        }
        throw error
    }
}

/** @deprecated Prefer postCanvasPlan */
export const fetchCanvasPlan = postCanvasPlan

// ---------------------------------------------------------------------------
// Runs — start + singular /run/{id}/status/ poll
// ---------------------------------------------------------------------------

export const RUN_STATUS_POLL_MS = 500

export const TERMINAL_RUN_STATUSES: ReadonlySet<string> = new Set([
    'COMPLETED',
    'FAILED',
    'CANCELLED',
])

export function isTerminalRunStatus(status: string | undefined | null): boolean {
    if (!status) return false
    return TERMINAL_RUN_STATUSES.has(String(status).toUpperCase())
}

/** POST /api/wf/{id}/start_run/?run_type=non_blocking */
export async function startNonBlockingRun(
    workflowId: string,
    body: StartRunRequestBody = {}
): Promise<RunStatusSnapshot> {
    const response = await axios.post<RunStatusSnapshot>(
        url(API_PATHS.startRun(workflowId, 'non_blocking')),
        {
            initial_inputs: body.initial_inputs ?? {},
            parent_run_id: body.parent_run_id ?? null,
        },
        { headers: byokHeaders() }
    )
    return normalizeRunSnapshot(response.data)
}

/** GET /api/run/{run_id}/status/ — singular `run` (not `runs`). */
export async function getRunStatus(
    runId: string,
    options?: { signal?: AbortSignal }
): Promise<RunStatusSnapshot> {
    const response = await axios.get<RunStatusSnapshot>(url(API_PATHS.runStatus(runId)), {
        signal: options?.signal,
    })
    return normalizeRunSnapshot(response.data, runId)
}

/** GET /api/run/{run_id}/ */
export async function getRunDetail(
    runId: string,
    options?: { signal?: AbortSignal }
): Promise<RunStatusSnapshot> {
    const response = await axios.get<RunStatusSnapshot>(url(API_PATHS.runDetail(runId)), {
        signal: options?.signal,
    })
    return normalizeRunSnapshot(response.data, runId)
}

function normalizeRunSnapshot(
    data: Partial<RunStatusSnapshot> | null | undefined,
    fallbackId?: string
): RunStatusSnapshot {
    return {
        id: String(data?.id ?? fallbackId ?? ''),
        workflow_id: data?.workflow_id,
        status: (data?.status as RunStatus | string) ?? 'PENDING',
        run_type: data?.run_type,
        percentage_complete: data?.percentage_complete,
        outputs: data?.outputs,
        tasks: Array.isArray(data?.tasks) ? data!.tasks : [],
        start_time: data?.start_time,
        end_time: data?.end_time,
    }
}

export type PollRunStatusOptions = {
    /** Poll interval in ms (default 500). */
    intervalMs?: number
    /** Called after every successful status fetch. */
    onUpdate?: (snapshot: RunStatusSnapshot) => void
    /** AbortSignal to cancel polling. */
    signal?: AbortSignal
    /** Max wait before rejecting (default: no limit). */
    timeoutMs?: number
}

/**
 * Poll GET /api/run/{run_id}/status/ every ~500ms until a terminal status.
 * Returns the final snapshot. Call `cancel()` or abort `signal` to stop early.
 * Uses recursive setTimeout (never overlapping ticks) + AbortSignal on each fetch.
 */
export function pollRunStatus(
    runId: string,
    options: PollRunStatusOptions = {}
): {
    promise: Promise<RunStatusSnapshot>
    cancel: () => void
} {
    const intervalMs = options.intervalMs ?? RUN_STATUS_POLL_MS
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let rejectIdle: ((reason?: unknown) => void) | null = null
    const localAbort = new AbortController()

    const cancel = () => {
        cancelled = true
        if (!localAbort.signal.aborted) {
            localAbort.abort()
        }
        if (timer) {
            clearTimeout(timer)
            timer = null
        }
        if (rejectIdle) {
            rejectIdle(new DOMException('Polling cancelled', 'AbortError'))
            rejectIdle = null
        }
    }

    if (options.signal) {
        if (options.signal.aborted) {
            cancel()
        } else {
            options.signal.addEventListener('abort', cancel, { once: true })
        }
    }

    const promise = new Promise<RunStatusSnapshot>((resolve, reject) => {
        rejectIdle = reject
        const started = Date.now()

        const tick = async () => {
            if (cancelled || localAbort.signal.aborted) return
            try {
                const snapshot = await getRunStatus(runId, { signal: localAbort.signal })
                if (cancelled || localAbort.signal.aborted) return
                options.onUpdate?.(snapshot)
                if (isTerminalRunStatus(snapshot.status)) {
                    resolve(snapshot)
                    return
                }
                if (options.timeoutMs != null && Date.now() - started >= options.timeoutMs) {
                    reject(new Error(`Run status poll timed out after ${options.timeoutMs}ms`))
                    return
                }
                timer = setTimeout(() => {
                    void tick()
                }, intervalMs)
            } catch (err) {
                // AbortController cleanup / axios cancel — settle as AbortError, never fatal.
                const aborted =
                    cancelled ||
                    localAbort.signal.aborted ||
                    (err instanceof DOMException && err.name === 'AbortError') ||
                    (err instanceof Error && err.name === 'AbortError') ||
                    axios.isCancel(err) ||
                    (axios.isAxiosError(err) && err.code === 'ERR_CANCELED')
                if (aborted) {
                    if (rejectIdle) {
                        reject(new DOMException('Polling cancelled', 'AbortError'))
                        rejectIdle = null
                    }
                    return
                }
                reject(err)
            }
        }

        void tick()
    }).finally(() => {
        rejectIdle = null
        if (timer) {
            clearTimeout(timer)
            timer = null
        }
    })

    return { promise, cancel }
}

/** Start a non-blocking run and poll status every 500ms. */
export async function startAndPollRun(
    workflowId: string,
    body: StartRunRequestBody = {},
    pollOptions: PollRunStatusOptions = {}
): Promise<{ run: RunStatusSnapshot; final: RunStatusSnapshot }> {
    const run = await startNonBlockingRun(workflowId, body)
    const { promise } = pollRunStatus(run.id, pollOptions)
    const final = await promise
    return { run, final }
}

// ---------------------------------------------------------------------------
// Env-mgmt — GEMINI_API_KEY only (rebuild UI)
// ---------------------------------------------------------------------------

export type EnvKeyEntry = { name: string; value?: string }

export async function listEnvKeys(): Promise<EnvKeyEntry[]> {
    const response = await axios.get<EnvKeyEntry[] | Record<string, string>>(url(API_PATHS.envMgmt))
    const data = response.data
    if (Array.isArray(data)) return data
    if (data && typeof data === 'object') {
        return Object.entries(data).map(([name, value]) => ({ name, value: String(value) }))
    }
    return []
}

export async function getEnvKey(name: string): Promise<EnvKeyEntry | null> {
    try {
        const response = await axios.get<EnvKeyEntry | { name: string; value: string }>(
            url(API_PATHS.envMgmtKey(name))
        )
        return response.data as EnvKeyEntry
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) return null
        throw error
    }
}

export async function setEnvKey(name: string, value: string): Promise<unknown> {
    const response = await axios.post(url(API_PATHS.envMgmt), { name, value })
    return response.data
}

export async function deleteEnvKey(name: string): Promise<unknown> {
    const response = await axios.delete(url(API_PATHS.envMgmtKey(name)))
    return response.data
}

/** True when this browser session has a pasted Gemini key (BYOK). */
export async function hasGeminiApiKey(): Promise<boolean> {
    return hasClientGeminiApiKey()
}

/** Persist Gemini key in sessionStorage only — never shared backend env. */
export async function setGeminiApiKey(value: string): Promise<unknown> {
    setClientGeminiApiKey(value)
    return { message: `Key '${GEMINI_API_KEY_ENV}' set in browser session` }
}

/** Clear session BYOK key; also best-effort delete leftover server-side shared key. */
export async function deleteGeminiApiKey(): Promise<unknown> {
    clearClientGeminiApiKey()
    try {
        await deleteEnvKey(GEMINI_API_KEY_ENV)
    } catch {
        // Server may already be empty — ignore.
    }
    return { message: `Key '${GEMINI_API_KEY_ENV}' cleared` }
}

/** Read session BYOK key (empty string when unset / Incognito). */
export function getSessionGeminiApiKey(): string {
    return getClientGeminiApiKey()
}

// ---------------------------------------------------------------------------
// Default Gemini multi-agent workflow seed (canvas graph)
// ---------------------------------------------------------------------------

function llmModelId(model: GeminiModelId = GEMINI_DEFAULT_MODEL): string {
    // Backend LLM registry expects provider-prefixed ids.
    return model.startsWith('gemini/') ? model : `gemini/${model}`
}

/**
 * Build the default multi-agent Gemini canvas:
 * Input → Planner → ToolRunner → Critic → Output
 */
export function buildDefaultGeminiMultiAgentGraph(
    model: GeminiModelId = GEMINI_DEFAULT_MODEL
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
    const llm = llmModelId(model)

    const chatbotInputSchema = {
        user_message: 'string',
        session_id: 'string',
        message_history: 'List[Dict[str, str]]',
        attachments: 'List[Dict[str, str]]',
    }

    const nodes: CanvasNode[] = [
        {
            id: 'input_node',
            type: 'InputNode',
            position: { x: 40, y: 180 },
            data: {
                title: 'input_node',
                label: 'Input',
                nodeType: 'InputNode',
                node_type: 'InputNode',
                category: 'IO',
                config: {
                    enforce_schema: false,
                    output_schema: chatbotInputSchema,
                },
            },
        },
        {
            id: 'Planner',
            type: 'SingleLLMCallNode',
            position: { x: 320, y: 160 },
            data: {
                title: 'Planner',
                label: 'Planner',
                nodeType: 'SingleLLMCallNode',
                node_type: 'SingleLLMCallNode',
                category: 'LLM',
                config: {
                    title: 'Planner',
                    output_schema: { plan: 'string', python_snippet: 'string' },
                    llm_info: {
                        model: llm,
                        max_tokens: 8192,
                        temperature: 0.4,
                        top_p: 0.9,
                    },
                    system_message:
                        'You are the Planner for a Gemini agent. Break the user request into clear steps. ' +
                        'If a short Python snippet would help, put it in python_snippet; otherwise leave it empty. ' +
                        'Respond with JSON fields plan and python_snippet only.',
                    user_message: '{{input_node.user_message}}',
                    enable_message_history: true,
                    message_history_variable: 'input_node.message_history',
                    // Chat injects attachments as input_node.file; empty is skipped safely.
                    url_variables: { file: 'input_node.file' },
                },
            },
        },
        {
            id: 'ToolRunner',
            type: 'PythonFuncNode',
            position: { x: 620, y: 160 },
            data: {
                title: 'ToolRunner',
                label: 'Tool Runner',
                nodeType: 'PythonFuncNode',
                node_type: 'PythonFuncNode',
                category: 'Code',
                config: {
                    title: 'ToolRunner',
                    output_schema: { result: 'string' },
                    code: [
                        'data = input_model.model_dump() if hasattr(input_model, "model_dump") else dict(input_model)',
                        'plan = str(data.get("plan", "") or "")',
                        'snippet = str(data.get("python_snippet", "") or "").strip()',
                        'result_parts = []',
                        'if plan:',
                        '    result_parts.append(f"Plan:\\n{plan}")',
                        'if snippet:',
                        '    try:',
                        '        if all(c.isalnum() or c in " +-*/()._=" for c in snippet) and len(snippet) < 200:',
                        '            value = eval(snippet, {"__builtins__": {}}, {})',
                        '            result_parts.append(f"Snippet result: {value}")',
                        '        else:',
                        '            result_parts.append(f"Snippet noted ({len(snippet)} chars); skipped unsafe eval.")',
                        '    except Exception as exc:',
                        '        result_parts.append(f"Snippet error: {exc}")',
                        'else:',
                        '    result_parts.append("No Python snippet; continuing with plan only.")',
                        'return {"result": "\\n\\n".join(result_parts)}',
                    ].join('\n'),
                },
            },
        },
        {
            id: 'Critic',
            type: 'SingleLLMCallNode',
            position: { x: 920, y: 160 },
            data: {
                title: 'Critic',
                label: 'Critic & Synthesizer',
                nodeType: 'SingleLLMCallNode',
                node_type: 'SingleLLMCallNode',
                category: 'LLM',
                config: {
                    title: 'Critic',
                    output_schema: { response: 'string' },
                    llm_info: {
                        model: llm,
                        max_tokens: 8192,
                        temperature: 0.5,
                        top_p: 0.9,
                    },
                    system_message:
                        'You are the Critic & Synthesizer. Using the user request, the plan, and the tool result, ' +
                        'produce a clear final answer. Respond with JSON field response only.',
                    user_message: [
                        'User request:\n{{input_node.user_message}}',
                        '',
                        'Plan:\n{{Planner.plan}}',
                        '',
                        'Tool result:\n{{ToolRunner.result}}',
                    ].join('\n'),
                },
            },
        },
        {
            id: 'output_node',
            type: 'OutputNode',
            position: { x: 1220, y: 180 },
            data: {
                title: 'output_node',
                label: 'Output',
                nodeType: 'OutputNode',
                node_type: 'OutputNode',
                category: 'IO',
                config: {
                    output_schema: { assistant_message: 'string' },
                    output_map: { assistant_message: 'Critic.response' },
                },
            },
        },
    ]

    const edges: CanvasEdge[] = [
        { id: 'e-input-planner', source: 'input_node', target: 'Planner' },
        { id: 'e-planner-tool', source: 'Planner', target: 'ToolRunner' },
        { id: 'e-tool-critic', source: 'ToolRunner', target: 'Critic' },
        { id: 'e-input-critic', source: 'input_node', target: 'Critic' },
        { id: 'e-planner-critic', source: 'Planner', target: 'Critic' },
        { id: 'e-critic-output', source: 'Critic', target: 'output_node' },
    ]

    return { nodes, edges }
}

/**
 * If the canvas is empty, return the seeded default Gemini multi-agent graph;
 * otherwise return the provided graph unchanged.
 */
export function seedDefaultGeminiGraphIfEmpty(
    nodes: CanvasNode[] | null | undefined,
    edges: CanvasEdge[] | null | undefined,
    model: GeminiModelId = GEMINI_DEFAULT_MODEL
): { nodes: CanvasNode[]; edges: CanvasEdge[]; seeded: boolean } {
    if (nodes && nodes.length > 0) {
        return { nodes, edges: edges ?? [], seeded: false }
    }
    const seeded = buildDefaultGeminiMultiAgentGraph(model)
    return { ...seeded, seeded: true }
}

/** Apply per-task status onto canvas node data (for live execution UI). */
export function applyTaskStatusesToNodes(
    nodes: CanvasNode[],
    tasks: RunStatusSnapshot['tasks'] | undefined
): CanvasNode[] {
    if (!tasks?.length) return nodes
    const byNodeId = new Map<string, NonNullable<RunStatusSnapshot['tasks']>[number]>()
    for (const task of tasks) {
        const key = task.node_id ?? task.id
        if (key) byNodeId.set(String(key), task)
    }
    return nodes.map((node) => {
        const task =
            byNodeId.get(node.id) ??
            byNodeId.get(String(node.data?.title ?? '')) ??
            byNodeId.get(String(node.data?.label ?? ''))
        if (!task) return node
        const status = (task.status as CanvasNodeData['taskStatus']) ?? node.data.taskStatus
        return {
            ...node,
            data: {
                ...node.data,
                taskStatus: status,
                status,
                run: task,
                error: typeof task.error === 'string' ? task.error : node.data.error,
            },
        }
    })
}

export function isAxiosNetworkError(error: unknown): boolean {
    return axios.isAxiosError(error) && (error.code === 'ERR_NETWORK' || !error.response)
}

export type { AxiosError }
