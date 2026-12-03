import { SpurType, WorkflowCreateRequest } from '@/types/api_types/workflowSchemas'

const DEFAULT_MODEL = 'gemini/gemini-2.5-flash'

const chatbotInputSchema = {
    user_message: 'string',
    session_id: 'string',
    message_history: 'List[Dict[str, str]]',
    attachments: 'List[Dict[str, str]]',
}

const chatbotInputJsonSchema = JSON.stringify({
    type: 'object',
    properties: {
        user_message: { type: 'string' },
        session_id: { type: 'string' },
        message_history: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    role: { type: 'string' },
                    content: { type: 'string' },
                },
            },
        },
        attachments: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    mime_type: { type: 'string' },
                    data_url: { type: 'string' },
                },
            },
        },
    },
    required: ['user_message', 'session_id'],
})

/**
 * Default multi-step Gemini Agent canvas:
 * Input → Planner (Gemini) → Tool/Python Runner → Critic & Synthesizer (Gemini) → Output
 */
export function buildDefaultGeminiAgentWorkflow(
    name = 'Gemini Agent'
): WorkflowCreateRequest {
    return {
        name,
        description:
            'Chat-driven Gemini agent: plan with Gemini, run a Python tool step, then synthesize a final answer.',
        definition: {
            spur_type: SpurType.CHATBOT,
            test_inputs: [],
            nodes: [
                {
                    id: 'input_node',
                    title: 'input_node',
                    node_type: 'InputNode',
                    config: {
                        enforce_schema: false,
                        output_schema: chatbotInputSchema,
                        output_json_schema: chatbotInputJsonSchema,
                    },
                    coordinates: { x: 40, y: 180 },
                },
                {
                    id: 'Planner',
                    title: 'Planner',
                    node_type: 'SingleLLMCallNode',
                    config: {
                        title: 'Planner',
                        output_schema: {
                            plan: 'string',
                            python_snippet: 'string',
                        },
                        output_json_schema: JSON.stringify({
                            type: 'object',
                            properties: {
                                plan: { type: 'string' },
                                python_snippet: { type: 'string' },
                            },
                            required: ['plan', 'python_snippet'],
                        }),
                        llm_info: {
                            model: DEFAULT_MODEL,
                            max_tokens: 8192,
                            temperature: 0.4,
                            top_p: 0.9,
                        },
                        system_message:
                            'You are the Planner for a Gemini agent. Break the user request into clear steps. ' +
                            'If a short Python snippet would help (math, parsing, formatting), put it in python_snippet; otherwise set python_snippet to an empty string. ' +
                            'Use prior conversation context when relevant. ' +
                            'Respond with JSON fields plan and python_snippet only.',
                        user_message: '{{input_node.user_message}}',
                        // Wire chat history from input_node into the LLM request.
                        enable_message_history: true,
                        message_history_variable: 'input_node.message_history',
                        // Chat injects attachments as input_node.file; empty/missing is
                        // skipped safely so plain-text turns still work.
                        url_variables: { file: 'input_node.file' },
                        few_shot_examples: null,
                    },
                    coordinates: { x: 320, y: 160 },
                },
                {
                    id: 'ToolRunner',
                    title: 'ToolRunner',
                    node_type: 'PythonFuncNode',
                    config: {
                        title: 'ToolRunner',
                        output_schema: {
                            result: 'string',
                        },
                        output_json_schema: JSON.stringify({
                            type: 'object',
                            properties: {
                                result: { type: 'string' },
                            },
                            required: ['result'],
                        }),
                        code: [
                            'data = input_model.model_dump() if hasattr(input_model, "model_dump") else dict(input_model)',
                            'plan = str(data.get("plan", "") or "")',
                            'snippet = str(data.get("python_snippet", "") or "").strip()',
                            'result_parts = []',
                            'if plan:',
                            '    result_parts.append(f"Plan:\\n{plan}")',
                            'if snippet:',
                            '    # Safe sandbox: only evaluate simple expressions, never exec arbitrary code',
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
                    coordinates: { x: 620, y: 160 },
                },
                {
                    id: 'Critic',
                    title: 'Critic',
                    node_type: 'SingleLLMCallNode',
                    config: {
                        title: 'Critic',
                        output_schema: {
                            response: 'string',
                        },
                        output_json_schema: JSON.stringify({
                            type: 'object',
                            properties: {
                                response: { type: 'string' },
                            },
                            required: ['response'],
                        }),
                        llm_info: {
                            model: DEFAULT_MODEL,
                            max_tokens: 8192,
                            temperature: 0.5,
                            top_p: 0.9,
                        },
                        system_message:
                            'You are the Critic & Synthesizer. Using the user request, the plan, and the tool result, ' +
                            'produce a clear final answer for the user. Be concise and actionable. ' +
                            'Respond with JSON field response only.',
                        user_message: [
                            'User request:\n{{input_node.user_message}}',
                            '',
                            'Plan:\n{{Planner.plan}}',
                            '',
                            'Tool result:\n{{ToolRunner.result}}',
                        ].join('\n'),
                        few_shot_examples: null,
                    },
                    coordinates: { x: 920, y: 160 },
                },
                {
                    id: 'output_node',
                    title: 'output_node',
                    node_type: 'OutputNode',
                    config: {
                        output_schema: { assistant_message: 'string' },
                        output_json_schema: JSON.stringify({
                            type: 'object',
                            properties: { assistant_message: { type: 'string' } },
                            required: ['assistant_message'],
                        }),
                        output_map: { assistant_message: 'Critic.response' },
                    },
                    coordinates: { x: 1220, y: 180 },
                },
            ],
            links: [
                { source_id: 'input_node', target_id: 'Planner' },
                { source_id: 'Planner', target_id: 'ToolRunner' },
                { source_id: 'ToolRunner', target_id: 'Critic' },
                { source_id: 'input_node', target_id: 'Critic' },
                { source_id: 'Planner', target_id: 'Critic' },
                { source_id: 'Critic', target_id: 'output_node' },
            ],
        },
    }
}

export const GEMINI_DEFAULT_MODEL = DEFAULT_MODEL
export const GEMINI_ALLOWED_MODELS = ['gemini/gemini-2.5-flash', 'gemini/gemini-2.5-pro'] as const
export const WORKSPACE_WORKFLOW_STORAGE_KEY = 'agentcanva_workspace_workflow_id'

/** Lightweight same-tab / cross-tab signal when a workflow name (or meta) changes. */
export const WORKFLOW_META_STORAGE_KEY = 'agentcanva_workflow_meta_v1'
export const WORKFLOW_UPDATED_EVENT = 'agentcanva:workflow-updated'

export type WorkflowMetaUpdate = {
    id: string
    name: string
    updated_at: string
}

export function broadcastWorkflowMeta(update: WorkflowMetaUpdate): void {
    if (typeof window === 'undefined') return
    try {
        window.localStorage.setItem(WORKFLOW_META_STORAGE_KEY, JSON.stringify(update))
    } catch {
        // ignore quota / private mode
    }
    window.dispatchEvent(new CustomEvent(WORKFLOW_UPDATED_EVENT, { detail: update }))
}

export function readLatestWorkflowMeta(): WorkflowMetaUpdate | null {
    if (typeof window === 'undefined') return null
    try {
        const raw = window.localStorage.getItem(WORKFLOW_META_STORAGE_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw) as Partial<WorkflowMetaUpdate>
        if (!parsed?.id || typeof parsed.name !== 'string') return null
        return {
            id: parsed.id,
            name: parsed.name,
            updated_at: parsed.updated_at || new Date().toISOString(),
        }
    } catch {
        return null
    }
}
