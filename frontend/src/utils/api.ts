import axios from 'axios'

import {
    MessageGenerationRequest,
    MessageGenerationResponse,
    SchemaGenerationResponse,
} from '@/types/api_types/aiGenerationSchemas'
import { DatasetListResponse, DatasetResponse } from '@/types/api_types/datasetSchemas'
import { EvalRunRequest, EvalRunResponse } from '@/types/api_types/evalSchemas'
import { NodeTypeSchema } from '@/types/api_types/nodeTypeSchemas'
import { OutputFileResponse } from '@/types/api_types/outputFileSchemas'
import {
    PauseHistoryResponse,
    PausedWorkflowResponse,
    ResumeActionRequest,
} from '@/types/api_types/pausedWorkflowSchemas'
import {
    ChunkPreviewResponseSchema,
    ChunkTemplateSchema,
    DocumentCollectionCreateRequestSchema,
    DocumentCollectionResponseSchema,
    DocumentWithChunksSchema,
    ProcessingProgressSchema,
    VectorIndexCreateRequestSchema,
    VectorIndexResponseSchema,
} from '@/types/api_types/ragSchemas'
import { RunResponse, RunStatus } from '@/types/api_types/runSchemas'
import { SessionCreate, SessionListResponse, SessionResponse } from '@/types/api_types/sessionSchemas'
import { UserCreate, UserListResponse, UserResponse, UserUpdate } from '@/types/api_types/userSchemas'
import {
    SpurType,
    WorkflowCreateRequest,
    WorkflowDefinition,
    WorkflowResponse,
    WorkflowVersionResponse,
} from '@/types/api_types/workflowSchemas'
import { CanvasActionPlan, CanvasPlanRequest } from '@/types/canvasPlan'

import JSPydanticModel from './JSPydanticModel'
import {
    clearClientGeminiApiKey,
    geminiByokHeaders,
    getClientGeminiApiKey,
    setClientGeminiApiKey,
} from './geminiByok'
import {
    clearClientOpenAIApiKey,
    getClientOpenAIApiKey,
    openaiByokHeaders,
    setClientOpenAIApiKey,
} from './openaiByok'

/** Merge Gemini + OpenAI session BYOK headers for backend calls. */
function byokHeaders(): Record<string, string> {
    return { ...geminiByokHeaders(), ...openaiByokHeaders() }
}

// Import the JSPydanticModel class

// Always prefer same-origin `/api`:
// - Production static UI is served by FastAPI on the same host.
// - Next `next.dev` rewrites `/api/*` → FastAPI on :6080 (see next.config.ts).
// Hitting `:6080` from the browser fails in remote/devcontainers where only :3000
// is forwarded. Override with NEXT_PUBLIC_API_BASE_URL when needed.
function resolveApiBaseUrl(): string {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) {
        return process.env.NEXT_PUBLIC_API_BASE_URL
    }
    if (typeof window !== 'undefined') {
        return `${window.location.protocol}//${window.location.host}/api`
    }
    const backend = (process.env.BACKEND_URL || 'http://127.0.0.1:6080').replace(/\/$/, '')
    return `${backend}/api`
}

const API_BASE_URL = resolveApiBaseUrl()

function emptyOnNotFound<T>(error: unknown, fallback: T, label: string): T {
    if (axios.isAxiosError(error)) {
        const status = error.response?.status
        if (status === 404 || status === undefined || error.code === 'ERR_NETWORK') {
            console.warn(`${label} unavailable; using empty fallback:`, error.message)
            return fallback
        }
    }
    throw error
}

export interface ApiKey {
    name: string
    value: string
    configured?: boolean
}

export const getNodeTypes = async (): Promise<{
    schema: Record<string, NodeTypeSchema>
    metadata: Record<string, any>
}> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/node/supported_types/`)

        const model = new JSPydanticModel(response.data)
        const schema = model.createObjectFromSchema()
        const metadata = model.getAllMetadata()

        return {
            schema,
            metadata,
        }
    } catch (error) {
        return emptyOnNotFound(error, { schema: {}, metadata: {} }, 'Error getting node types')
    }
}

export const runWorkflow = async (workflowData: WorkflowDefinition): Promise<any> => {
    try {
        // Save the workflow data to a file
        const blob = new Blob([JSON.stringify(workflowData, null, 2)], {
            type: 'application/json',
        })
        const url = URL.createObjectURL(blob)

        const a = document.createElement('a')
        a.href = url
        a.download = 'workflowData.json'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        const response = await axios.post(`${API_BASE_URL}/run_workflow/`, workflowData)
        return response.data
    } catch (error) {
        console.error('Error running workflow:', error)
        throw error
    }
}

export const getRunStatus = async (runID: string): Promise<RunResponse> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/run/${runID}/status/`)
        return response.data
    } catch (error) {
        console.error('Error getting run status:', error)
        throw error
    }
}

export const getRun = async (runID) => {
    try {
        const response = await axios.get(`${API_BASE_URL}/run/${runID}/`)
        return response.data
    } catch (error) {
        console.error('Error getting run:', error)
        throw error
    }
}

function normalizeWorkflowList(data: unknown): WorkflowResponse[] {
    if (Array.isArray(data)) return data
    if (data && typeof data === 'object') {
        const obj = data as Record<string, unknown>
        for (const key of ['items', 'results', 'workflows', 'data']) {
            if (Array.isArray(obj[key])) return obj[key] as WorkflowResponse[]
        }
    }
    console.warn('getWorkflows: unexpected response shape', data)
    return []
}

/**
 * List workflows for Dashboard Recent Canvas.
 *
 * Running backend (no restart): only `/api/wf/` works — `/api/wf` is 404 until
 * dual-route registration is loaded. Some browsers also cache an old trailing-slash
 * 308 for the exact axios default `?page=1&page_size=10`, which strips `/wf/` → `/wf`
 * and then soft-fails to []. Avoid that by putting `page_size` first and cache-busting.
 */
export const getWorkflows = async (page: number = 1, pageSize: number = 10): Promise<WorkflowResponse[]> => {
    // page_size before page — avoids a known cached slash-strip on `page=1&page_size=10`.
    const paramsSerializer = (params: Record<string, string | number>) => {
        const sp = new URLSearchParams()
        sp.set('page_size', String(params.page_size))
        sp.set('page', String(params.page))
        sp.set('_ts', String(params._ts))
        return sp.toString()
    }
    const params = { page_size: pageSize, page, _ts: Date.now() }
    // Prefer trailing-slash path (works on currently running :6080). Slashless is a
    // fallback once backend dual-route code is loaded after a single user restart.
    const urls = [`${API_BASE_URL}/wf/`, `${API_BASE_URL}/wf`]
    let lastError: unknown
    for (const url of urls) {
        try {
            const response = await axios.get(url, {
                params,
                paramsSerializer,
                headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
            })
            return normalizeWorkflowList(response.data)
        } catch (error) {
            lastError = error
            if (axios.isAxiosError(error) && error.response?.status === 404) {
                continue
            }
            return emptyOnNotFound(error, [], 'Error getting workflows')
        }
    }
    // Last resort: truly bare `/wf/` (no query) — trailing slash survives in browsers
    // and returns page-1 defaults on the currently running backend.
    try {
        const response = await axios.get(`${API_BASE_URL}/wf/`, {
            headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
        })
        const listed = normalizeWorkflowList(response.data)
        // Client-side page window when server ignored pagination (bare URL).
        if (page > 1 || pageSize !== 10) {
            const start = (page - 1) * pageSize
            return listed.slice(start, start + pageSize)
        }
        return listed
    } catch (error) {
        return emptyOnNotFound(lastError ?? error, [], 'Error getting workflows')
    }
}

export const createWorkflow = async (workflowData: WorkflowCreateRequest): Promise<WorkflowResponse> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/wf/`, workflowData)
        return response.data
    } catch (error) {
        console.error('Error creating workflow:', error)
        throw error
    }
}

export const updateWorkflow = async (
    workflowId: string,
    workflowData: WorkflowCreateRequest
): Promise<WorkflowResponse> => {
    if (!workflowId || workflowId.startsWith('local-') || workflowId === 'null' || workflowId === 'undefined') {
        throw new Error(`Cannot update workflow with non-persisted id: ${workflowId}`)
    }
    try {
        // Trailing slash matches FastAPI route /wf/{id}/ (redirect_slashes=False).
        const response = await axios.put(`${API_BASE_URL}/wf/${workflowId}/`, workflowData)
        return response.data
    } catch (error) {
        console.error('Error updating workflow:', error)
        throw error
    }
}

export const resetWorkflow = async (workflowId: string): Promise<any> => {
    try {
        const response = await axios.put(`${API_BASE_URL}/wf/${workflowId}/reset/`)
        return response.data
    } catch (error) {
        console.error('Error resetting workflow:', error)
        throw error
    }
}

export const startRun = async (
    workflowID: string,
    initialInputs: Record<string, any> = {},
    parentRunId: string | null = null,
    runType: string = 'interactive'
): Promise<any> => {
    try {
        const requestBody = {
            initial_inputs: initialInputs,
            parent_run_id: parentRunId,
        }
        const response = await axios.post(
            `${API_BASE_URL}/wf/${workflowID}/start_run/?run_type=${runType}`,
            requestBody,
            { headers: byokHeaders() }
        )
        return response.data
    } catch (error) {
        console.error('Error starting run:', error)
        throw error
    }
}

export const startBatchRun = async (
    workflowID: string,
    datasetID: string,
    miniBatchSize: number = 10
): Promise<any> => {
    try {
        const requestBody = {
            dataset_id: datasetID,
            mini_batch_size: miniBatchSize,
        }
        const response = await axios.post(`${API_BASE_URL}/wf/${workflowID}/start_batch_run/`, requestBody)
        return response.data
    } catch (error) {
        console.error('Error starting batch run:', error)
        throw error
    }
}

/** True when id looks like a persisted backend workflow (not local/null/stale placeholders). */
export function isPersistedWorkflowId(workflowId: string | null | undefined): boolean {
    if (!workflowId) return false
    const id = workflowId.trim()
    if (!id) return false
    if (id === 'null' || id === 'undefined') return false
    if (id.startsWith('local-')) return false
    return true
}

/**
 * GET a single workflow. Tries trailing-slash then slashless paths because
 * FastAPI runs with redirect_slashes=False (missing slash is a hard 404 until
 * dual-route registration is loaded). Invalid/local ids fail fast without a request.
 */
export const getWorkflow = async (workflowID: string): Promise<WorkflowResponse> => {
    if (!isPersistedWorkflowId(workflowID)) {
        const err = new Error(`Cannot get workflow with non-persisted id: ${workflowID}`)
        ;(err as Error & { code?: string }).code = 'ERR_INVALID_WORKFLOW_ID'
        throw err
    }
    const urls = [`${API_BASE_URL}/wf/${workflowID}/`, `${API_BASE_URL}/wf/${workflowID}`]
    let lastError: unknown
    for (const url of urls) {
        try {
            const response = await axios.get(url, {
                headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
            })
            return response.data
        } catch (error) {
            lastError = error
            if (axios.isAxiosError(error) && error.response?.status === 404) {
                continue
            }
            console.warn('Error getting workflow:', error)
            throw error
        }
    }
    console.warn('Error getting workflow: not found (slash variants exhausted)', workflowID)
    throw lastError
}

export async function getWorkflowRuns(
    workflowId: string,
    page: number = 1,
    pageSize: number = 10,
    startDate?: Date,
    endDate?: Date,
    status?: RunStatus
): Promise<RunResponse[]> {
    let url = `${API_BASE_URL}/wf/${workflowId}/runs/?page=${page}&page_size=${pageSize}`

    // Add date filters if provided
    if (startDate) {
        url += `&start_date=${startDate.toISOString()}`
    }
    if (endDate) {
        url += `&end_date=${endDate.toISOString()}`
    }
    // Add status filter if provided
    if (status) {
        url += `&status=${status}`
    }

    try {
        const response = await axios.get(url)
        return response.data
    } catch (error) {
        console.error('Error fetching workflow runs:', error)
        throw error
    }
}

export const downloadOutputFile = async (outputFileID: string): Promise<void> => {
    try {
        const fileInfoResponse = await axios.get<OutputFileResponse>(`${API_BASE_URL}/of/${outputFileID}/`)
        const fileName = fileInfoResponse.data.file_name

        const response = await axios.get(`${API_BASE_URL}/of/${outputFileID}/download/`, {
            responseType: 'blob',
        })

        const url = window.URL.createObjectURL(new Blob([response.data]))
        const link = document.createElement('a')
        link.href = url
        link.setAttribute('download', fileName)

        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        window.URL.revokeObjectURL(url)
    } catch (error) {
        console.error('Error downloading output file:', error)
        throw error
    }
}

export const getAllRuns = async (
    page: number = 1,
    pageSize: number = 10,
    parentOnly: boolean = true,
    runType: string = 'batch'
): Promise<any> => {
    try {
        const params = {
            page,
            page_size: pageSize,
            parent_only: parentOnly,
            run_type: runType,
        }
        const response = await axios.get(`${API_BASE_URL}/run/`, { params })
        return response.data
    } catch (error) {
        console.error('Error fetching runs:', error)
        throw error
    }
}

export const listApiKeys = async (): Promise<string[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/env-mgmt/`)
        return response.data
    } catch (error) {
        return emptyOnNotFound(error, [], 'Error listing API keys')
    }
}

export const getApiKey = async (name: string): Promise<ApiKey> => {
    // Session BYOK: never hydrate UI from shared backend env — Incognito must start blank.
    if (name === 'GEMINI_API_KEY') {
        const client = getClientGeminiApiKey()
        return { name, value: client, configured: Boolean(client) }
    }
    if (name === 'OPENAI_API_KEY') {
        const client = getClientOpenAIApiKey()
        return { name, value: client, configured: Boolean(client) }
    }
    try {
        // No trailing slash: FastAPI route is `/{name}` and api_app has
        // redirect_slashes=False, so `/env-mgmt/NAME/` 404s.
        const response = await axios.get(`${API_BASE_URL}/env-mgmt/${encodeURIComponent(name)}`)
        return response.data
    } catch (error) {
        // Missing/unset keys (or Next→FastAPI slash mismatch) are expected.
        // Soft-fail so Settings/Dashboard do not spam Next error overlays.
        return emptyOnNotFound(error, { name, value: '' }, `Error getting API key for ${name}`)
    }
}

export const setApiKey = async (name: string, value: string): Promise<any> => {
    // Session BYOK: persist in this browser session only (not shared env-mgmt/.env).
    if (name === 'GEMINI_API_KEY') {
        setClientGeminiApiKey(value)
        return { message: `Key '${name}' set in browser session` }
    }
    if (name === 'OPENAI_API_KEY') {
        setClientOpenAIApiKey(value)
        return { message: `Key '${name}' set in browser session` }
    }
    try {
        const response = await axios.post(`${API_BASE_URL}/env-mgmt/`, {
            name,
            value,
        })
        return response.data
    } catch (error) {
        console.error(`Error setting API key for ${name}:`, error)
        throw error
    }
}

export const deleteApiKey = async (name: string): Promise<any> => {
    if (name === 'GEMINI_API_KEY') {
        clearClientGeminiApiKey()
        // Also clear any leftover server-side shared key from older builds.
        try {
            await axios.delete(`${API_BASE_URL}/env-mgmt/${encodeURIComponent(name)}`)
        } catch (error) {
            emptyOnNotFound(error, null, `Error deleting server GEMINI_API_KEY`)
        }
        return { message: `Key '${name}' cleared` }
    }
    if (name === 'OPENAI_API_KEY') {
        clearClientOpenAIApiKey()
        try {
            await axios.delete(`${API_BASE_URL}/env-mgmt/${encodeURIComponent(name)}`)
        } catch (error) {
            emptyOnNotFound(error, null, `Error deleting server OPENAI_API_KEY`)
        }
        return { message: `Key '${name}' cleared` }
    }
    try {
        const response = await axios.delete(`${API_BASE_URL}/env-mgmt/${encodeURIComponent(name)}`)
        return response.data
    } catch (error) {
        // Clearing an already-unset key returns 404 — treat as success.
        return emptyOnNotFound(error, { message: `Key '${name}' already unset` }, `Error deleting API key for ${name}`)
    }
}

export const getAnonDataStatus = async (): Promise<boolean> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/env-mgmt/anon-data/`)
        return Boolean(response.data)
    } catch (error) {
        // Backend may be unavailable or route missing in Next-only local mode.
        // Default to allowing PostHog init to proceed without surfacing an error overlay.
        if (axios.isAxiosError(error)) {
            const status = error.response?.status
            if (status === 404 || status === undefined || error.code === 'ERR_NETWORK') {
                return false
            }
        }
        console.warn('Anonymous data status unavailable; defaulting to tracking enabled:', error)
        return false
    }
}

export type BackendHealthResult = 'healthy' | 'unhealthy' | 'aborted'

/**
 * Lightweight same-origin probe for Render free-tier cold starts.
 * Soft-fails: never throws, never logs to console.
 * Any non-gateway HTTP response means the backend process answered.
 */
export const checkBackendHealth = async (signal?: AbortSignal): Promise<BackendHealthResult> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/templates/`, {
            timeout: 8_000,
            signal,
            validateStatus: () => true,
            headers: {
                'Cache-Control': 'no-cache',
                Pragma: 'no-cache',
            },
            params: { _health: Date.now() },
        })
        // 502/503/504 from the Vercel rewrite mean upstream is still asleep.
        return response.status > 0 && response.status < 500 ? 'healthy' : 'unhealthy'
    } catch (error) {
        if (signal?.aborted) return 'aborted'
        if (axios.isCancel(error)) return 'aborted'
        if (axios.isAxiosError(error) && error.code === 'ERR_CANCELED') return 'aborted'
        return 'unhealthy'
    }
}

export const uploadDataset = async (name: string, description: string, file: File): Promise<DatasetResponse> => {
    try {
        const formData = new FormData()
        formData.append('file', file)

        const response = await axios.post(
            `${API_BASE_URL}/ds/?name=${encodeURIComponent(name)}&description=${encodeURIComponent(description)}`,
            formData,
            {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            }
        )
        return response.data
    } catch (error) {
        console.error('Error uploading dataset:', error)
        throw error
    }
}

export const listDatasets = async (): Promise<DatasetListResponse> => {
    try {
        const response = await axios.get<DatasetListResponse>(`${API_BASE_URL}/ds/`)
        return response.data
    } catch (error) {
        console.error('Error listing datasets:', error)
        throw error
    }
}

export const getDataset = async (datasetId: string): Promise<DatasetResponse> => {
    try {
        const response = await axios.get<DatasetResponse>(`${API_BASE_URL}/ds/${datasetId}/`)
        return response.data
    } catch (error) {
        console.error(`Error getting dataset with ID ${datasetId}:`, error)
        throw error
    }
}

export const deleteDataset = async (datasetId: string): Promise<any> => {
    try {
        const response = await axios.delete(`${API_BASE_URL}/ds/${datasetId}/`)
        return response.data
    } catch (error) {
        console.error(`Error deleting dataset with ID ${datasetId}:`, error)
        throw error
    }
}

export const listDatasetRuns = async (datasetId: string): Promise<any> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/ds/${datasetId}/list_runs/`)
        return response.data
    } catch (error) {
        console.error(`Error listing runs for dataset with ID ${datasetId}:`, error)
        throw error
    }
}

export const deleteWorkflow = async (workflowId: string): Promise<number> => {
    try {
        const response = await axios.delete(`${API_BASE_URL}/wf/${workflowId}/`)
        return response.status // Should return 204 No Content
    } catch (error) {
        console.error('Error deleting workflow:', error)
        throw error
    }
}

export const getTemplates = async (): Promise<any> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/templates/`, {
            headers: {
                'Cache-Control': 'no-cache',
                Pragma: 'no-cache',
            },
            params: { _ts: Date.now() },
        })
        return response.data
    } catch (error) {
        return emptyOnNotFound(error, [], 'Error getting templates')
    }
}

export const instantiateTemplate = async (template: any): Promise<any> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/templates/instantiate/`, template)
        return response.data
    } catch (error) {
        console.error('Error instantiating template:', error)
        throw error
    }
}

export const duplicateWorkflow = async (workflowId: string): Promise<WorkflowResponse> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/wf/${workflowId}/duplicate/`)
        return response.data
    } catch (error) {
        console.error('Error duplicating workflow:', error)
        throw error
    }
}

export const runPartialWorkflow = async (
    workflowId: string,
    nodeId: string,
    initialInputs: Record<string, any>,
    partialOutputs: Record<string, any>,
    rerunPredecessors: boolean
): Promise<any> => {
    try {
        const requestBody = {
            node_id: nodeId,
            initial_inputs: initialInputs,
            partial_outputs: partialOutputs,
            rerun_predecessors: rerunPredecessors,
        }
        const response = await axios.post(`${API_BASE_URL}/wf/${workflowId}/run_partial/`, requestBody)
        return response.data
    } catch (error) {
        console.error('Error running partial workflow:', error)
        throw error
    }
}

export const getEvals = async (): Promise<any> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/evals/`)
        return response.data
    } catch (error) {
        console.error('Error fetching evals:', error)
        throw error
    }
}

export const startEvalRun = async (
    workflowId: string,
    evalName: string,
    outputVariable: string,
    numSamples: number = 10
): Promise<EvalRunResponse> => {
    try {
        const request: EvalRunRequest = {
            workflow_id: workflowId,
            eval_name: evalName,
            output_variable: outputVariable,
            num_samples: numSamples,
        }
        const response = await axios.post<EvalRunResponse>(`${API_BASE_URL}/evals/launch/`, request)
        return response.data
    } catch (error) {
        console.error('Error starting eval run:', error)
        throw error
    }
}

export const getEvalRunStatus = async (evalRunId: string): Promise<EvalRunResponse> => {
    try {
        const response = await axios.get<EvalRunResponse>(`${API_BASE_URL}/evals/runs/${evalRunId}`)
        return response.data
    } catch (error) {
        console.error('Error fetching eval run status:', error)
        throw error
    }
}

export const listEvalRuns = async (): Promise<EvalRunResponse[]> => {
    try {
        const response = await axios.get<EvalRunResponse[]>(`${API_BASE_URL}/evals/runs/`)
        return response.data
    } catch (error) {
        console.error('Error listing eval runs:', error)
        throw error
    }
}

export const getWorkflowOutputVariables = async (workflowId: string): Promise<any> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/wf/${workflowId}/output_variables/`)
        return response.data
    } catch (error) {
        console.error(`Error fetching output variables for workflow ${workflowId}:`, error)
        throw error
    }
}

export const getWorkflowVersions = async (
    workflowId: string,
    page: number = 1,
    pageSize: number = 10
): Promise<WorkflowVersionResponse[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/wf/${workflowId}/versions/`, {
            params: {
                page,
                page_size: pageSize,
            },
        })
        return response.data
    } catch (error) {
        console.error(`Error fetching versions for workflow ${workflowId}:`, error)
        throw error
    }
}

export interface StoreGoogleAccessTokenResponse {
    message: string
}

export const storeGoogleAccessToken = async (accessToken: string, expiresIn: string): Promise<any> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/google/store_token/`, {
            access_token: accessToken,
            expires_in: expiresIn,
        })
        return response.data
    } catch (error) {
        console.error('Error storing token:', error)
        throw error
    }
}

export interface GoogleAccessTokenValidationResponse {
    is_valid: boolean
}

export const validateGoogleAccessToken = async (): Promise<GoogleAccessTokenValidationResponse> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/google/validate_token/`)
        return response.data
    } catch (error) {
        console.error('Error checking token:', error)
        throw error
    }
}

// RAG Management Types
export interface KnowledgeBaseCreationJob {
    id: string
    status: 'pending' | 'processing' | 'completed' | 'failed'
    progress: number
    current_step: string
    total_files: number
    processed_files: number
    total_chunks: number
    processed_chunks: number
    error_message?: string
    created_at: string
    updated_at: string
}

export interface KnowledgeBaseCreateRequest {
    name: string
    description?: string
    data_source: {
        type: 'upload' | 'sync'
        tool?: string
        files?: File[]
    }
    text_processing: {
        chunk_size: number
        overlap: number
    }
    embedding: {
        model: string
        vector_db: string
        search_strategy: string
        semantic_weight?: number
        keyword_weight?: number
        top_k?: number
        score_threshold?: number
    }
}

export interface KnowledgeBaseResponse {
    id: string
    name: string
    description: string
    status: 'processing' | 'ready' | 'failed'
    created_at: string
    updated_at: string
    document_count: number
    chunk_count: number
    error_message?: string
    has_embeddings: boolean
    config?: {
        vector_db?: string
        embedding_model?: string
        chunk_token_size?: number
        embeddings_batch_size?: number
    }
}

// Embedding Model Types
export interface EmbeddingModelConfig {
    id: string
    provider: string
    name: string
    dimensions: number
    max_input_length: number
    supported_encoding_formats?: string[]
    required_env_vars: string[]
}

// Vector Store Types
export interface VectorStoreConfig {
    id: string
    name: string
    description: string
    requires_api_key: boolean
    api_key_env_var?: string
    required_env_vars: string[]
}

// RAG Management Functions
export const createKnowledgeBase = async (data: KnowledgeBaseCreateRequest): Promise<KnowledgeBaseResponse> => {
    try {
        const formData = new FormData()

        // Add metadata
        formData.append(
            'metadata',
            JSON.stringify({
                name: data.name,
                description: data.description,
                text_processing: data.text_processing,
                embedding: data.embedding,
            })
        )

        // Add files if present
        if (data.data_source?.type === 'upload' && data.data_source.files) {
            data.data_source.files.forEach((file) => {
                formData.append('files', file)
            })
        }

        // Add sync tool info if present
        if (data.data_source?.type === 'sync' && data.data_source.tool) {
            formData.append('sync_tool', data.data_source.tool)
        }

        const response = await axios.post(`${API_BASE_URL}/rag/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        })
        return response.data
    } catch (error) {
        console.error('Error creating knowledge base:', error)
        throw error
    }
}

export const listKnowledgeBases = async (): Promise<KnowledgeBaseResponse[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/rag/`)
        return response.data
    } catch (error) {
        console.error('Error listing knowledge bases:', error)
        throw error
    }
}

export const getKnowledgeBase = async (id: string): Promise<KnowledgeBaseResponse> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/rag/${id}/`)
        return response.data
    } catch (error) {
        console.error('Error getting knowledge base:', error)
        throw error
    }
}

export const deleteKnowledgeBase = async (id: string): Promise<void> => {
    try {
        await axios.delete(`${API_BASE_URL}/rag/${id}/`)
    } catch (error) {
        console.error('Error deleting knowledge base:', error)
        throw error
    }
}

export const updateKnowledgeBase = async (
    id: string,
    data: Partial<KnowledgeBaseCreateRequest>
): Promise<KnowledgeBaseResponse> => {
    try {
        const response = await axios.put(`${API_BASE_URL}/rag/${id}/`, data)
        return response.data
    } catch (error) {
        console.error('Error updating knowledge base:', error)
        throw error
    }
}

export const syncKnowledgeBase = async (id: string): Promise<void> => {
    try {
        await axios.post(`${API_BASE_URL}/rag/${id}/sync/`)
    } catch (error) {
        console.error('Error syncing knowledge base:', error)
        throw error
    }
}

export const getEmbeddingModels = async (): Promise<Record<string, EmbeddingModelConfig>> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/env-mgmt/embedding-models/`)
        return response.data
    } catch (error) {
        console.error('Error fetching embedding models:', error)
        throw error
    }
}

export const getVectorStores = async (): Promise<Record<string, VectorStoreConfig>> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/env-mgmt/vector-stores/`)
        return response.data
    } catch (error) {
        console.error('Error fetching vector stores:', error)
        throw error
    }
}

export const getKnowledgeBaseJobStatus = async (id: string): Promise<KnowledgeBaseCreationJob> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/rag/${id}/job/`)
        return response.data
    } catch (error) {
        console.error('Error getting knowledge base job status:', error)
        throw error
    }
}

export const addDocumentsToKnowledgeBase = async (id: string, files: File[]): Promise<any> => {
    try {
        const formData = new FormData()
        files.forEach((file) => {
            formData.append('files', file)
        })

        const response = await axios.post(`${API_BASE_URL}/rag/${id}/documents/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        })
        return response.data
    } catch (error) {
        console.error('Error adding documents to knowledge base:', error)
        throw error
    }
}

// Document Collection Types
export interface DocumentCollectionCreateRequest {
    name: string
    description?: string
    text_processing: {
        chunk_token_size: number
        min_chunk_size_chars: number
        min_chunk_length_to_embed: number
        embeddings_batch_size: number
        max_num_chunks: number
        use_vision_model: boolean
        vision_model?: string
        vision_provider?: string
        template?: {
            enabled: boolean
            template: string
            metadata_template: Record<string, string>
        }
    }
}

export interface DocumentCollectionResponse {
    id: string
    name: string
    description?: string
    status: 'processing' | 'ready' | 'failed'
    created_at: string
    updated_at: string
    document_count: number
    chunk_count: number
    error_message?: string
}

// Vector Index Types
export interface VectorIndexCreateRequest {
    name: string
    description?: string
    collection_id: string
    embedding: {
        model: string
        vector_db: string
        search_strategy: string
        semantic_weight?: number
        keyword_weight?: number
        top_k?: number
        score_threshold?: number
    }
}

export interface VectorIndexResponse {
    id: string
    name: string
    description?: string
    collection_id: string
    status: 'processing' | 'ready' | 'failed'
    created_at: string
    updated_at: string
    document_count: number
    chunk_count: number
    error_message?: string
    embedding_model: string
    vector_db: string
}

// Document Collection Functions
export const createDocumentCollection = async (
    data: DocumentCollectionCreateRequestSchema,
    files?: File[]
): Promise<DocumentCollectionResponseSchema> => {
    try {
        const formData = new FormData()

        // Add metadata
        formData.append('metadata', JSON.stringify(data))

        // Add files if present
        if (files) {
            files.forEach((file) => {
                formData.append('files', file)
            })
        }

        const response = await axios.post(`${API_BASE_URL}/rag/collections/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        })
        return response.data
    } catch (error) {
        console.error('Error creating document collection:', error)
        throw error
    }
}

export const listDocumentCollections = async (): Promise<DocumentCollectionResponseSchema[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/rag/collections/`)
        return Array.isArray(response.data) ? response.data : []
    } catch (error) {
        // Soft-fail so /rag empty state loads without Axios/Next error overlays.
        console.warn('Error listing document collections; using empty fallback:', error)
        return []
    }
}

export const getDocumentCollection = async (id: string): Promise<DocumentCollectionResponseSchema> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/rag/collections/${id}/`)
        return response.data
    } catch (error) {
        console.error('Error getting document collection:', error)
        throw error
    }
}

export const deleteDocumentCollection = async (id: string): Promise<void> => {
    try {
        await axios.delete(`${API_BASE_URL}/rag/collections/${id}/`)
    } catch (error) {
        console.error('Error deleting document collection:', error)
        throw error
    }
}

export const addDocumentsToCollection = async (id: string, files: File[]): Promise<any> => {
    try {
        const formData = new FormData()
        files.forEach((file) => {
            formData.append('files', file)
        })

        const response = await axios.post(`${API_BASE_URL}/rag/collections/${id}/documents/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        })
        return response.data
    } catch (error) {
        console.error('Error adding documents to collection:', error)
        throw error
    }
}

// Vector Index Functions
export const createVectorIndex = async (data: VectorIndexCreateRequestSchema): Promise<VectorIndexResponseSchema> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/rag/indices/`, data, {
            headers: openaiByokHeaders(),
        })
        return response.data
    } catch (error) {
        console.error('Error creating vector index:', error)
        throw error
    }
}

export const listVectorIndices = async (): Promise<VectorIndexResponseSchema[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/rag/indices/`)
        return Array.isArray(response.data) ? response.data : []
    } catch (error) {
        // Soft-fail so /rag empty state loads without Axios/Next error overlays.
        console.warn('Error listing vector indices; using empty fallback:', error)
        return []
    }
}

export const getVectorIndex = async (id: string): Promise<VectorIndexResponseSchema> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/rag/indices/${id}/`)
        return response.data
    } catch (error) {
        console.error('Error getting vector index:', error)
        throw error
    }
}

export const deleteVectorIndex = async (id: string): Promise<void> => {
    try {
        await axios.delete(`${API_BASE_URL}/rag/indices/${id}/`)
    } catch (error) {
        console.error('Error deleting vector index:', error)
        throw error
    }
}

export const getCollectionDocuments = async (id: string): Promise<DocumentWithChunksSchema[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/rag/collections/${id}/documents/`)
        return response.data
    } catch (error) {
        console.error('Error getting collection documents:', error)
        throw error
    }
}

export const getIndexProgress = async (indexId: string): Promise<ProcessingProgressSchema | null> => {
    try {
        const response = await axios.get<ProcessingProgressSchema>(`${API_BASE_URL}/rag/indices/${indexId}/progress/`)
        return response.data
    } catch (error: any) {
        // For 404, return null instead of throwing
        if (error.response?.status === 404) {
            return null
        }
        // For other errors, throw
        throw error
    }
}

export const previewChunk = async (
    file: File,
    config: {
        chunk_token_size: number
        min_chunk_size_chars: number
        min_chunk_length_to_embed: number
        template: ChunkTemplateSchema
    }
): Promise<ChunkPreviewResponseSchema> => {
    try {
        const formData = new FormData()
        formData.append('file', file)
        formData.append(
            'chunking_config',
            JSON.stringify({
                chunk_token_size: config.chunk_token_size,
                min_chunk_size_chars: config.min_chunk_size_chars,
                min_chunk_length_to_embed: config.min_chunk_length_to_embed,
                template: config.template,
            })
        )

        const response = await axios.post(`${API_BASE_URL}/rag/collections/preview_chunk/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        })
        return response.data
    } catch (error) {
        console.error('Error previewing chunk:', error)
        throw error
    }
}

export const uploadTestFiles = async (
    workflowId: string,
    nodeId: string,
    files: File[]
): Promise<Record<string, string[]>> => {
    try {
        const formData = new FormData()
        formData.append('workflow_id', workflowId)
        formData.append('node_id', nodeId)
        files.forEach((file) => {
            formData.append('files', file)
        })

        const response = await axios.post(`${API_BASE_URL}/wf/upload_test_files/`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        })
        return response.data
    } catch (error) {
        console.error('Error uploading test files:', error)
        throw error
    }
}

export interface OpenAPIEndpoint {
    path: string
    method: string
    summary?: string
    operationId?: string
    description?: string
    input_schema?: any
    output_schema?: any
}

export interface OpenAPISpec {
    id: string
    name: string
    description: string
    version: string
    endpoints: OpenAPIEndpoint[]
    raw_spec: any
}

export const createOpenAPISpec = async (fullSpec: any): Promise<OpenAPISpec> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/openapi/specs/`, {
            spec: fullSpec,
        })
        return response.data
    } catch (error) {
        console.error('Error creating OpenAPI spec:', error)
        throw error
    }
}

export const listOpenAPISpecs = async (): Promise<OpenAPISpec[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/openapi/specs/`)
        return response.data
    } catch (error) {
        console.error('Error listing OpenAPI specs:', error)
        throw error
    }
}

export const getOpenAPISpec = async (specId: string): Promise<OpenAPISpec> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/openapi/specs/${specId}`)
        return response.data
    } catch (error) {
        console.error('Error getting OpenAPI spec:', error)
        throw error
    }
}

export const deleteOpenAPISpec = async (specId: string): Promise<void> => {
    try {
        await axios.delete(`${API_BASE_URL}/openapi/specs/${specId}`)
    } catch (error) {
        console.error('Error deleting OpenAPI spec:', error)
        throw error
    }
}

// Add new functions for paused workflows
export const listPausedWorkflows = async (
    page: number = 1,
    pageSize: number = 10
): Promise<PausedWorkflowResponse[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/wf/paused_workflows/`, {
            params: { page, page_size: pageSize },
        })
        return response.data
    } catch (error) {
        return emptyOnNotFound(error, [], 'Error listing paused workflows')
    }
}

export const getPauseHistory = async (runId: string): Promise<PauseHistoryResponse[]> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/wf/pause_history/${runId}/`)
        return response.data
    } catch (error) {
        console.error('Error getting pause history:', error)
        throw error
    }
}

/**
 * Take action on a paused workflow
 */
export const takePauseAction = async (runId: string, actionRequest: ResumeActionRequest): Promise<RunResponse> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/wf/process_pause_action/${runId}/`, actionRequest)
        return response.data
    } catch (error) {
        console.error('Error taking action on paused workflow:', error)
        throw error
    }
}

/**
 * Cancel a workflow that is awaiting human approval
 */
export const cancelWorkflow = async (runId: string): Promise<RunResponse> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/wf/cancel_workflow/${runId}/`)
        return response.data
    } catch (error) {
        console.error('Error canceling workflow:', error)
        throw error
    }
}

export const generateSchema = async (
    description: string,
    existingSchema?: string
): Promise<SchemaGenerationResponse> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/ai/generate_schema/`, {
            description,
            existing_schema: existingSchema,
        })
        return response.data
    } catch (error) {
        console.error('Error generating schema:', error)
        throw error
    }
}

export const generateMessage = async (request: MessageGenerationRequest): Promise<MessageGenerationResponse> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/ai/generate_message/`, request)
        return response.data
    } catch (error) {
        console.error('Error generating message:', error)
        throw error
    }
}

// User Management Functions
export const createUser = async (userData: UserCreate): Promise<UserResponse> => {
    try {
        // Example usage:
        // const user = await createUser({
        //     external_id: "user123",
        //     user_metadata: { name: "John Doe" }
        // });
        const response = await axios.post(`${API_BASE_URL}/user/`, userData)
        return response.data
    } catch (error) {
        console.error('Error creating user:', error)
        throw error
    }
}

export const listUsers = async (skip: number = 0, limit: number = 10): Promise<UserListResponse> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/user/`, {
            params: { skip, limit },
        })
        return response.data
    } catch (error) {
        console.error('Error listing users:', error)
        throw error
    }
}

export const getUser = async (userId: string): Promise<UserResponse> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/user/${userId}/`)
        return response.data
    } catch (error) {
        console.error('Error getting user:', error)
        throw error
    }
}

export const updateUser = async (userId: string, userData: UserUpdate): Promise<UserResponse> => {
    try {
        const response = await axios.patch(`${API_BASE_URL}/user/${userId}/`, userData)
        return response.data
    } catch (error) {
        console.error('Error updating user:', error)
        throw error
    }
}

export const deleteUser = async (userId: string): Promise<void> => {
    try {
        await axios.delete(`${API_BASE_URL}/user/${userId}/`)
    } catch (error) {
        console.error('Error deleting user:', error)
        throw error
    }
}

// Session Management Functions
export const createSession = async (sessionData: SessionCreate): Promise<SessionResponse> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/session/`, sessionData)
        return response.data
    } catch (error) {
        console.error('Error creating session:', error)
        throw error
    }
}

export const listSessions = async (
    skip: number = 0,
    limit: number = 10,
    userId?: string
): Promise<SessionListResponse> => {
    try {
        const params: Record<string, any> = { skip, limit }
        if (userId) {
            params.user_id = userId
        }
        const response = await axios.get(`${API_BASE_URL}/session/`, { params })
        return response.data
    } catch (error) {
        console.error('Error listing sessions:', error)
        throw error
    }
}

export const getSession = async (sessionId: string): Promise<SessionResponse> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/session/${sessionId}/`)
        return response.data
    } catch (error) {
        console.error('Error getting session:', error)
        throw error
    }
}

export const deleteSession = async (sessionId: string): Promise<void> => {
    try {
        await axios.delete(`${API_BASE_URL}/session/${sessionId}/`)
    } catch (error) {
        console.error('Error deleting session:', error)
        throw error
    }
}

export const createTestSession = async (workflowId: string): Promise<SessionResponse> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/session/test/?workflow_id=${workflowId}`)
        return response.data
    } catch (error) {
        console.error('Error creating test session:', error)
        throw error
    }
}

// Slack Integration Types
export interface SlackAgent {
    id: number
    name: string
    slack_team_id: string
    slack_team_name: string
    workflow_id?: string
    spur_type: SpurType
    is_active: boolean
    trigger_enabled: boolean
    trigger_on_mention: boolean
    trigger_on_direct_message: boolean
    trigger_on_channel_message: boolean
    trigger_keywords?: string[]
    created_at: string
    has_bot_token: boolean
    has_user_token: boolean
    has_app_token?: boolean
    last_token_update?: string
    socket_mode_enabled?: boolean
}

export interface SlackOAuthResponse {
    success: boolean
    message: string
    team_name?: string
}

export interface SlackMessageResponse {
    success: boolean
    message: string
    ts?: string
}

export const getSlackAgents = async (forceRefresh = false): Promise<SlackAgent[]> => {
    const maxRetries = 2
    let lastError = null

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            // Add cache-busting parameter to ensure we get fresh data
            const cacheBuster = forceRefresh || attempt > 1 ? `?_=${Date.now()}` : ''
            console.log(
                `Fetching Slack agents (attempt ${attempt}/${maxRetries})${forceRefresh ? ' with force refresh' : ''}`
            )

            const response = await axios.get(`${API_BASE_URL}/slack/agents${cacheBuster}`)

            if (!response.data) {
                throw new Error('No data returned from server')
            }

            // Process agents to ensure proper spur_type values
            const processedAgents = response.data.map((agent) => {
                // Log the original spur_type for debugging
                console.log(`Agent ${agent.id} (${agent.name}) has spur_type:`, agent.spur_type)

                // Ensure spur_type is a valid value
                if (
                    !agent.spur_type ||
                    (agent.spur_type !== SpurType.AGENT &&
                        agent.spur_type !== SpurType.CHATBOT &&
                        agent.spur_type !== SpurType.WORKFLOW)
                ) {
                    console.warn(`Agent ${agent.id} has invalid spur_type:`, agent.spur_type)
                    // Set a default spur_type
                    return {
                        ...agent,
                        spur_type: SpurType.AGENT,
                    }
                }

                return agent
            })

            console.log(`Retrieved ${processedAgents.length} Slack agents`)
            return processedAgents
        } catch (error) {
            console.error(`Error fetching Slack agents (attempt ${attempt}/${maxRetries}):`, error)
            lastError = error

            if (attempt < maxRetries) {
                // Wait before retrying with increasing delay
                await new Promise((resolve) => setTimeout(resolve, 300 * attempt))
            }
        }
    }

    // Return empty array instead of throwing to prevent UI crashes
    console.warn('Returning empty array after failed Slack agents fetch attempts')
    return []
}

export const associateWorkflow = async (agentId: number, workflowId: string): Promise<SlackAgent> => {
    const maxRetries = 3
    const waitBetweenRetries = 500 // ms
    let lastError = null

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            console.log(`Associating workflow (attempt ${attempt}/${maxRetries}):`, {
                agentId,
                workflowId,
                workflowIdType: typeof workflowId,
            })

            // Special handling for empty workflowId (dissociation)
            if (!workflowId || workflowId === 'null' || workflowId === 'undefined') {
                console.log('Workflow ID is empty, this will remove the workflow association')
                workflowId = null // Ensure null is sent if workflowId is falsy
            }

            // Send the API request
            const response = await axios.put(`${API_BASE_URL}/slack/agents/${agentId}/workflow`, {
                workflow_id: workflowId,
            })

            console.log('Workflow association response:', response.data)

            // Convert both IDs to strings for consistent comparison
            const expectedIdStr = workflowId ? String(workflowId) : ''
            const receivedIdStr = response.data.workflow_id ? String(response.data.workflow_id) : ''

            if (expectedIdStr && receivedIdStr && expectedIdStr !== receivedIdStr) {
                console.warn('Workflow association response mismatch:', {
                    expected: expectedIdStr,
                    received: receivedIdStr,
                })

                // If it's the last attempt and we still have a mismatch, throw an error
                if (attempt === maxRetries) {
                    throw new Error('Server returned a different workflow ID than requested')
                }

                // Wait before retrying
                await new Promise((resolve) => setTimeout(resolve, waitBetweenRetries))
                continue
            }

            console.log('Workflow association successful:', response.data)
            return response.data
        } catch (error) {
            console.error(`Error associating workflow (attempt ${attempt}/${maxRetries}):`, error)
            lastError = error

            if (attempt < maxRetries) {
                // Wait before retrying
                await new Promise((resolve) => setTimeout(resolve, waitBetweenRetries))
            }
        }
    }

    // If we've exhausted all retries, throw the last error
    throw lastError || new Error('Failed to associate workflow after multiple attempts')
}

export const updateTriggerConfig = async (
    agentId: number,
    config: {
        trigger_on_mention: boolean
        trigger_on_direct_message: boolean
        trigger_on_channel_message: boolean
        trigger_keywords: string[]
        trigger_enabled: boolean
    }
): Promise<SlackAgent> => {
    try {
        const response = await axios.put(`${API_BASE_URL}/slack/agents/${agentId}/trigger-config`, config)
        return response.data
    } catch (error) {
        console.error('Error updating agent trigger configuration:', error)
        throw error
    }
}

export const sendTestMessage = async (
    channel: string,
    text: string,
    agentId?: number
): Promise<SlackMessageResponse> => {
    try {
        // Build the URL with the required query parameters
        let url = `${API_BASE_URL}/slack/test-message?channel=${encodeURIComponent(channel)}`
        if (agentId) {
            url += `&agent_id=${agentId}`
        }

        const response = await axios.post(url, {
            text,
        })
        return response.data
    } catch (error: any) {
        console.error('Error sending test message:', error)

        // Check for specific installation unavailable errors
        if (
            error.response?.data?.detail &&
            (error.response.data.detail.includes('installation') ||
                error.response.data.detail.includes('reinstall') ||
                error.response.data.detail.includes('AuthorizeResult'))
        ) {
            return {
                success: false,
                message: 'Your Slack installation is no longer available. Please reinstall the app to reconnect.',
            }
        }

        throw error
    }
}

export const handleSlackCallback = async (code: string): Promise<SlackOAuthResponse> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/slack/oauth/callback?code=${code}`)
        return response.data
    } catch (error) {
        console.error('Error handling Slack callback:', error)
        throw error
    }
}

// Higher-level Slack handler functions
export interface AlertFunction {
    (message: string, color: 'success' | 'danger' | 'warning' | 'default'): void
}

export const toggleSlackTrigger = async (
    agentId: number,
    field: string,
    value: boolean,
    agents: SlackAgent[],
    updateAgentsCallback: (updater: (agents: SlackAgent[]) => SlackAgent[]) => void,
    onAlert?: AlertFunction
): Promise<void> => {
    try {
        // Find the current agent
        const agent = agents.find((a) => a.id === agentId)
        if (!agent) return

        // Update trigger configuration
        const config = {
            trigger_on_mention: field === 'trigger_on_mention' ? value : agent.trigger_on_mention,
            trigger_on_direct_message: field === 'trigger_on_direct_message' ? value : agent.trigger_on_direct_message,
            trigger_on_channel_message:
                field === 'trigger_on_channel_message' ? value : agent.trigger_on_channel_message,
            trigger_keywords: agent.trigger_keywords || [],
            trigger_enabled: field === 'trigger_enabled' ? value : agent.trigger_enabled,
        }

        const updatedAgent = await updateTriggerConfig(agentId, config)

        // Update local state
        updateAgentsCallback((agents) => agents.map((a) => (a.id === agentId ? updatedAgent : a)))

        onAlert?.('Agent trigger settings updated successfully!', 'success')
    } catch (error) {
        console.error('Error updating agent trigger configuration:', error)
        onAlert?.('Failed to update agent configuration', 'danger')
    }
}

/**
 * Set the Slack bot token
 */
export const setSlackToken = async (botToken: string): Promise<SlackOAuthResponse> => {
    try {
        console.log('Setting Slack bot token...')
        const response = await axios.post(`${API_BASE_URL}/slack/set-token`, {
            token: botToken,
        })

        console.log('Slack token response:', response.data)
        return response.data
    } catch (error) {
        console.error('Error setting Slack token:', error)
        throw error
    }
}

/**
 * Create a custom Slack agent with the specified name and configuration
 */
export const createSlackAgent = async (
    name: string,
    config: {
        trigger_on_mention?: boolean
        trigger_on_direct_message?: boolean
        trigger_on_channel_message?: boolean
        trigger_keywords?: string[]
        trigger_enabled?: boolean
        workflow_id: string // Required - must be associated with a workflow
        spur_type?: SpurType
        bot_token?: string // Slack bot token (xoxb-...)
        user_token?: string // Slack user token (xoxp-...)
        app_token?: string // Slack app-level token (xapp-...)
    }
): Promise<SlackAgent | null> => {
    try {
        console.log('Creating custom Slack agent:', name)

        if (!config.workflow_id) {
            console.error('Cannot create a Slack agent without a workflow_id')
            return null
        }

        // Extract tokens from config before sending to API
        const { bot_token, user_token, app_token, ...agentConfig } = config

        // Create the agent with configuration (excluding tokens)
        const response = await axios.post(`${API_BASE_URL}/slack/agents`, {
            name,
            spur_type: config.spur_type || SpurType.AGENT,
            ...agentConfig,
        })

        const agent = response.data
        console.log('Created custom agent:', agent)

        // Save tokens separately after agent creation
        if (bot_token || user_token || app_token) {
            console.log('Setting tokens for agent:', agent.id)

            // Save each token with individual API calls
            const tokenSavePromises = []

            if (bot_token?.trim()) {
                console.log('Setting bot token')
                tokenSavePromises.push(
                    axios.post(`${API_BASE_URL}/slack/agents/${agent.id}/tokens/bot_token`, {
                        token: bot_token.trim(),
                    })
                )
            }

            if (user_token?.trim()) {
                console.log('Setting user token')
                tokenSavePromises.push(
                    axios.post(`${API_BASE_URL}/slack/agents/${agent.id}/tokens/user_token`, {
                        token: user_token.trim(),
                    })
                )
            }

            if (app_token?.trim()) {
                console.log('Setting app token')
                tokenSavePromises.push(
                    axios.post(`${API_BASE_URL}/slack/agents/${agent.id}/tokens/app_token`, {
                        token: app_token.trim(),
                    })
                )
            }

            try {
                await Promise.all(tokenSavePromises)
                console.log('All tokens set successfully')

                // Refresh the agent data to include updated token flags
                const updatedAgentResponse = await axios.get(`${API_BASE_URL}/slack/agents/${agent.id}`)
                return updatedAgentResponse.data
            } catch (tokenError) {
                console.error('Error setting tokens:', tokenError)
                // Still return the agent even if token setting fails
            }
        }

        return agent
    } catch (error) {
        console.error('Error creating custom Slack agent:', error)
        return null
    }
}

/**
 * Delete a Slack agent by ID
 */
export const deleteSlackAgent = async (agentId: number, onAlert?: AlertFunction): Promise<boolean> => {
    try {
        console.log('Deleting Slack agent:', agentId)

        const response = await axios.delete(`${API_BASE_URL}/slack/agents/${agentId}`)

        if (response.status === 204) {
            onAlert?.('Slack agent deleted successfully!', 'success')
            return true
        } else {
            throw new Error('Unexpected response status: ' + response.status)
        }
    } catch (error) {
        console.error('Error deleting Slack agent:', error)
        onAlert?.('Failed to delete Slack agent', 'danger')
        return false
    }
}

export interface SlackSocketModeResponse {
    agent_id: number
    socket_mode_active: boolean
    message: string
}

// Shared error handling for Socket Mode operations
const handleSocketModeError = (
    error: any,
    operation: string
): { error: true; errorType: string; message: string; originalError?: any } => {
    console.error(`Error ${operation}:`, error)

    // Handle app token errors
    if (
        error?.response?.data?.detail?.includes('SLACK_APP_TOKEN') ||
        error?.response?.data?.detail?.includes('not_allowed_token_type')
    ) {
        return {
            error: true,
            errorType: 'SocketModeTokenError',
            message:
                "Socket Mode requires an app-level token (SLACK_APP_TOKEN) that starts with 'xapp-'. " +
                'Please configure this token in your environment variables. ' +
                "You can generate one from your Slack App settings under 'Basic Information' → 'App-Level Tokens'.",
            originalError: error,
        }
    }

    // Handle 500 errors
    if (error?.response?.status === 500) {
        const errorDetail = error?.response?.data?.detail || ''
        if (
            errorDetail.includes('token') ||
            errorDetail.includes('xapp-') ||
            errorDetail.includes('not_allowed_token_type')
        ) {
            return {
                error: true,
                errorType: 'SocketModeTokenError',
                message:
                    "Socket Mode requires an app-level token (SLACK_APP_TOKEN) that starts with 'xapp-', " +
                    'not a bot token. Please configure the correct token type in your environment variables.',
                originalError: error,
            }
        }
        return {
            error: true,
            errorType: 'SocketModeServerError',
            message: `Server error occurred when ${operation}: ${errorDetail || 'Unknown server error'}`,
            originalError: error,
        }
    }

    // Generic error handler
    return {
        error: true,
        errorType: 'UnknownError',
        message: error?.message || `An unknown error occurred when ${operation}`,
        originalError: error,
    }
}

/**
 * Start Socket Mode for a Slack agent
 */
export const startSocketMode = async (
    agentId: number
): Promise<SlackSocketModeResponse | { error: true; errorType: string; message: string; originalError?: any }> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/slack/agents/${agentId}/socket-mode/start`)
        return response.data
    } catch (error: any) {
        return handleSocketModeError(error, 'starting Socket Mode')
    }
}

/**
 * Stop Socket Mode for a Slack agent
 */
export const stopSocketMode = async (
    agentId: number
): Promise<SlackSocketModeResponse | { error: true; errorType: string; message: string; originalError?: any }> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/slack/agents/${agentId}/socket-mode/stop`)
        return response.data
    } catch (error: any) {
        return handleSocketModeError(error, 'stopping Socket Mode')
    }
}

/**
 * Get Socket Mode status for a Slack agent
 */
export const getSocketModeStatus = async (
    agentId: number
): Promise<SlackSocketModeResponse | { error: true; errorType: string; message: string; originalError?: any }> => {
    try {
        const response = await axios.get(`${API_BASE_URL}/slack/agents/${agentId}/socket-mode/status`)
        return response.data
    } catch (error: any) {
        return handleSocketModeError(error, 'getting Socket Mode status')
    }
}

/**
 * Fetch a masked token for a Slack agent
 */
export const fetchMaskedToken = async (
    agentId: number,
    tokenType: string
): Promise<{
    masked_token: string
    updated_at: string | null
}> => {
    const url = `${API_BASE_URL}/slack/agents/${agentId}/tokens/${tokenType}`
    console.log(`Fetching masked token from: ${url}`)

    try {
        const response = await axios.get(url)
        console.log(`Received masked token response for ${tokenType}:`, response.data)
        return response.data
    } catch (error: any) {
        console.error(`Error fetching ${tokenType}:`, error.response || error)
        if (error.response?.status === 404) {
            console.warn(`Token ${tokenType} for agent ${agentId} not found`)
            // Return empty state instead of throwing
            return {
                masked_token: '',
                updated_at: null,
            }
        }
        throw error
    }
}

/**
 * Save Slack tokens for an agent
 */
export const saveSlackTokens = async (
    agentId: number,
    tokens: {
        bot_token?: string
        user_token?: string
        app_token?: string
    }
): Promise<void> => {
    try {
        const requests = []
        if (tokens.bot_token?.trim()) {
            requests.push(
                axios.post(`${API_BASE_URL}/slack/agents/${agentId}/tokens/bot_token`, {
                    token: tokens.bot_token,
                })
            )
        }
        if (tokens.user_token?.trim()) {
            requests.push(
                axios.post(`${API_BASE_URL}/slack/agents/${agentId}/tokens/user_token`, {
                    token: tokens.user_token,
                })
            )
        }
        if (tokens.app_token?.trim()) {
            requests.push(
                axios.post(`${API_BASE_URL}/slack/agents/${agentId}/tokens/app_token`, {
                    token: tokens.app_token,
                })
            )
        }

        await Promise.all(requests)
    } catch (error) {
        console.error('Error saving tokens:', error)
        throw error
    }
}

/**
 * Delete a Slack token for an agent
 */
export const deleteSlackToken = async (agentId: number, tokenType: string): Promise<void> => {
    try {
        await axios.delete(`${API_BASE_URL}/slack/agents/${agentId}/tokens/${tokenType}`)
    } catch (error) {
        console.error(`Error deleting ${tokenType}:`, error)
        throw error
    }
}

export const testSlackConnection = async (
    agentId: number
): Promise<{
    success: boolean
    message: string
    team_id?: string
    bot_id?: string
    user_id?: string
    error?: any
}> => {
    try {
        const response = await axios.post(`${API_BASE_URL}/slack/agents/${agentId}/test-connection`)
        return response.data
    } catch (error) {
        console.error('Error testing Slack connection:', error)

        if (axios.isAxiosError(error) && error.response) {
            return {
                success: false,
                message: error.response.data?.detail || 'Failed to test Slack connection',
                error: error.response.data,
            }
        }

        return {
            success: false,
            message: error instanceof Error ? error.message : 'Unknown error testing Slack connection',
            error,
        }
    }
}

export class CanvasPlanUnavailableError extends Error {
    status?: number

    constructor(message: string, status?: number) {
        super(message)
        this.name = 'CanvasPlanUnavailableError'
        this.status = status
    }
}

function canvasPlanErrorDetail(data: unknown, fallback: string): string {
    if (typeof data === 'object' && data !== null && 'detail' in data) {
        const detail = (data as { detail?: unknown }).detail
        if (typeof detail === 'string' && detail.trim()) return detail
    }
    return fallback
}

/**
 * POST /api/agent/canvas-plan — ask Gemini for a CanvasActionPlan.
 * Soft-fails (CanvasPlanUnavailableError) on 400 / 404 / 502 / network so callers can fall back.
 */
export const postCanvasPlan = async (body: {
    message: string
    graph?: CanvasPlanRequest['graph']
    available_node_types?: string[] | null
    conversation?: CanvasPlanRequest['conversation']
}): Promise<CanvasActionPlan> => {
    const payload: CanvasPlanRequest = {
        message: body.message,
        graph: body.graph ?? { nodes: [], edges: [] },
        ...(body.available_node_types != null
            ? { available_node_types: body.available_node_types }
            : {}),
        ...(body.conversation ? { conversation: body.conversation } : {}),
    }

    try {
        // Both /canvas-plan and /canvas-plan/ are registered (redirect_slashes=False).
        const response = await axios.post<CanvasActionPlan>(`${API_BASE_URL}/agent/canvas-plan`, payload, {
            validateStatus: () => true,
            headers: geminiByokHeaders(),
        })

        const status = response.status

        if (status === 400 || status === 502) {
            throw new CanvasPlanUnavailableError(
                canvasPlanErrorDetail(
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
                canvasPlanErrorDetail(response.data, `Canvas plan failed with status ${status}`),
                status
            )
        }

        const data = response.data
        return {
            assistant_message: data?.assistant_message ?? '',
            actions: Array.isArray(data?.actions) ? data.actions : [],
        }
    } catch (error) {
        if (error instanceof CanvasPlanUnavailableError) {
            throw error
        }
        // Cleanup AbortController / axios cancel — rethrow so callers can soft-swallow.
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
                    canvasPlanErrorDetail(
                        error.response?.data,
                        'Canvas control is unavailable. Falling back to running the current graph.'
                    ),
                    status
                )
            }
            throw new Error(
                canvasPlanErrorDetail(error.response?.data, error.message || 'Canvas plan request failed')
            )
        }
        throw error
    }
}

/** @deprecated Prefer postCanvasPlan — kept for callers that still import fetchCanvasPlan */
export const fetchCanvasPlan = postCanvasPlan
