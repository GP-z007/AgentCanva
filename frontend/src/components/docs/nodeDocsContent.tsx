import React from 'react'

import styles from './DocsLayout.module.css'
import { LinearNodeDiagram, NodeDiagram } from './NodeDiagram'

export interface NodeDocContent {
    purpose: string
    whenToUse: string[]
    inputs: string[]
    outputs: string[]
    validConnections: string[]
    caveats: string[]
    diagram: React.ReactNode
    /** RAG / knowledge-base pipeline (collections, indexes, embeddings) — optional */
    ragKb?: string[]
    /** Agent tool children, allowlist, schemas, loop behavior — optional */
    tools?: string[]
    /** Condition evaluation / route matching rules — optional (Router, etc.) */
    routingRules?: string[]
    /** Sidebar / backend config fields — optional per-node detail */
    config?: string[]
    /** Model, prompt templates, schema, history, multimodal — optional per-node detail */
    geminiPromptConfig?: string[]
    /** Concrete usage patterns / mini recipes */
    examples?: string[]
}

const FONT = 'Inter, system-ui, sans-serif'

/**
 * Landing-style warm SVG for InputNode: run payload → schema fields → fan-out.
 * Accent #C4A35A matches the canvas Input border token.
 */
function InputNodeDiagram() {
    return (
        <figure className={styles.diagram} aria-label="Input node: run payload becomes schema fields that fan out">
            <svg
                className={styles.diagramSvg}
                viewBox="0 0 640 260"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
            >
                <title>Input node: run payload becomes schema fields that fan out to the graph</title>
                <rect
                    x="1"
                    y="1"
                    width="638"
                    height="258"
                    rx="8"
                    fill="#FAF9F5"
                    stroke="#E5E0D5"
                    strokeWidth="2"
                />

                {/* Run payload source */}
                <rect
                    x="28"
                    y="96"
                    width="108"
                    height="56"
                    rx="8"
                    fill="#FFFFFF"
                    stroke="#E5E0D5"
                    strokeWidth="1.5"
                />
                <rect x="44" y="114" width="52" height="8" rx="2" fill="#1A1915" opacity="0.5" />
                <rect x="44" y="128" width="36" height="6" rx="2" fill="#8C877B" opacity="0.45" />
                <text x="82" y="176" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily={FONT}>
                    Run payload
                </text>
                <text x="82" y="84" textAnchor="middle" fill="#8C877B" fontSize="10" fontFamily={FONT}>
                    chat · API · eval
                </text>

                <path d="M136 124 H168" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" />
                <path
                    d="M160 118 L172 124 L160 130"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />

                {/* Input node (accent) with field rows */}
                <rect
                    x="172"
                    y="56"
                    width="168"
                    height="136"
                    rx="8"
                    fill="#FFFFFF"
                    stroke="#C4A35A"
                    strokeWidth="1.75"
                />
                <rect x="188" y="76" width="100" height="22" rx="4" fill="#FAF9F5" stroke="#E5E0D5" />
                <circle cx="324" cy="87" r="5" fill="#C4A35A" opacity="0.85" />
                <text x="198" y="91" fill="#6B675E" fontSize="10" fontFamily={FONT}>
                    user_message
                </text>
                <rect x="188" y="108" width="100" height="22" rx="4" fill="#FAF9F5" stroke="#E5E0D5" />
                <circle cx="324" cy="119" r="5" fill="#C4A35A" opacity="0.85" />
                <text x="198" y="123" fill="#6B675E" fontSize="10" fontFamily={FONT}>
                    session_id
                </text>
                <rect x="188" y="140" width="100" height="22" rx="4" fill="#FAF9F5" stroke="#E5E0D5" />
                <circle cx="324" cy="151" r="5" fill="#C4A35A" opacity="0.7" />
                <text x="198" y="155" fill="#6B675E" fontSize="10" fontFamily={FONT}>
                    message_history
                </text>
                <text x="256" y="214" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily={FONT}>
                    Input
                </text>
                <text x="256" y="230" textAnchor="middle" fill="#8C877B" fontSize="10" fontFamily={FONT}>
                    output_schema · one source handle
                </text>

                {/* Fan-out edges */}
                <path
                    d="M340 87 H400 V64 H440"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />
                <path
                    d="M432 58 L444 64 L432 70"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />
                <path
                    d="M340 119 H400 V124 H440"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />
                <path
                    d="M432 118 L444 124 L432 130"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />
                <path
                    d="M340 151 H400 V184 H440"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />
                <path
                    d="M432 178 L444 184 L432 190"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />

                {/* Downstream consumers */}
                <rect x="444" y="40" width="152" height="48" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="460" y="54" width="64" height="8" rx="2" fill="#D97757" opacity="0.7" />
                <rect x="460" y="68" width="48" height="6" rx="2" fill="#8C877B" opacity="0.4" />
                <text x="520" y="108" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily={FONT}>
                    LLM / Agent
                </text>

                <rect x="444" y="100" width="152" height="48" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="460" y="114" width="64" height="8" rx="2" fill="#A67C5D" opacity="0.7" />
                <rect x="460" y="128" width="48" height="6" rx="2" fill="#8C877B" opacity="0.4" />
                <text x="520" y="168" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily={FONT}>
                    Retriever / Python
                </text>

                <rect x="444" y="160" width="152" height="48" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="460" y="174" width="64" height="8" rx="2" fill="#B8956C" opacity="0.7" />
                <rect x="460" y="188" width="48" height="6" rx="2" fill="#8C877B" opacity="0.4" />
                <text x="520" y="228" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily={FONT}>
                    Router / Merge
                </text>
            </svg>
        </figure>
    )
}

/**
 * Landing-style warm SVG for AgentNode: Input → Agent loop → tools → Output.
 * Accent #D97757 matches canvas Agent / LLM connection token (backend visual tag #fb8500).
 */
function AgentNodeDiagram() {
    return (
        <figure
            className={styles.diagram}
            aria-label="Agent node: upstream input, tool loop, and structured output"
        >
            <svg
                className={styles.diagramSvg}
                viewBox="0 0 640 280"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
            >
                <title>Agent node: Input feeds Agent; tools loop until a final answer reaches Output</title>
                <rect
                    x="1"
                    y="1"
                    width="638"
                    height="278"
                    rx="8"
                    fill="#FAF9F5"
                    stroke="#E5E0D5"
                    strokeWidth="2"
                />

                {/* Input */}
                <rect x="28" y="108" width="100" height="56" rx="8" fill="#FFFFFF" stroke="#C4A35A" strokeWidth="1.75" />
                <rect x="44" y="126" width="56" height="8" rx="2" fill="#C4A35A" opacity="0.7" />
                <rect x="44" y="140" width="40" height="6" rx="2" fill="#8C877B" opacity="0.45" />
                <text x="78" y="186" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily={FONT}>
                    Input
                </text>

                {/* Arrow Input → Agent */}
                <path d="M136 136 H168" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" />
                <path d="M160 130 L172 136 L160 142" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />

                {/* Agent (featured) */}
                <rect x="180" y="88" width="148" height="96" rx="8" fill="#FFFFFF" stroke="#D97757" strokeWidth="1.75" />
                <rect x="198" y="118" width="72" height="8" rx="2" fill="#D97757" opacity="0.7" />
                <rect x="198" y="132" width="48" height="6" rx="2" fill="#8C877B" opacity="0.45" />
                <rect x="198" y="146" width="56" height="6" rx="2" fill="#8C877B" opacity="0.35" />
                <text x="254" y="208" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily={FONT}>
                    Agent
                </text>
                <text x="254" y="78" textAnchor="middle" fill="#8C877B" fontSize="10" fontFamily={FONT}>
                    ≤ max_iterations
                </text>

                {/* Loop arrows Agent ↔ Tools */}
                <path
                    d="M336 118 H372 V56 H400"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />
                <path d="M392 50 L404 56 L392 62" stroke="#D4CEC1" strokeWidth="2" fill="none" strokeLinejoin="round" />
                <path
                    d="M400 88 H372 V154 H336"
                    stroke="#D4CEC1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                />
                <path d="M344 148 L336 154 L344 160" stroke="#D4CEC1" strokeWidth="2" fill="none" strokeLinejoin="round" />

                {/* Tool cards */}
                <rect x="408" y="32" width="88" height="44" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="422" y="46" width="48" height="7" rx="2" fill="#A67C5D" opacity="0.65" />
                <rect x="422" y="58" width="36" height="5" rx="2" fill="#8C877B" opacity="0.4" />
                <text x="452" y="92" textAnchor="middle" fill="#6B675E" fontSize="10" fontFamily={FONT}>
                    Python
                </text>

                <rect x="408" y="108" width="88" height="44" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="422" y="122" width="48" height="7" rx="2" fill="#A67C5D" opacity="0.65" />
                <rect x="422" y="134" width="36" height="5" rx="2" fill="#8C877B" opacity="0.4" />
                <text x="452" y="168" textAnchor="middle" fill="#6B675E" fontSize="10" fontFamily={FONT}>
                    Retriever
                </text>

                <text x="452" y="24" textAnchor="middle" fill="#8C877B" fontSize="10" fontFamily={FONT}>
                    child tools
                </text>

                {/* Arrow Agent → Output */}
                <path d="M254 192 V220 H520 V136 H528" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d="M520 130 L532 136 L520 142" stroke="#D4CEC1" strokeWidth="2" fill="none" strokeLinejoin="round" />

                {/* Output */}
                <rect x="536" y="108" width="76" height="56" rx="8" fill="#FFFFFF" stroke="#6B8F71" strokeWidth="1.75" />
                <rect x="550" y="126" width="44" height="8" rx="2" fill="#6B8F71" opacity="0.7" />
                <rect x="550" y="140" width="32" height="6" rx="2" fill="#8C877B" opacity="0.45" />
                <text x="574" y="186" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily={FONT}>
                    Output
                </text>

                <text x="320" y="256" textAnchor="middle" fill="#8C877B" fontSize="10" fontFamily={FONT}>
                    tool results feed back into the model until a final JSON answer
                </text>
            </svg>
        </figure>
    )
}

/**
 * Detailed briefs for each documented canvas node type.
 * Keys are backend `node_type` strings (e.g. InputNode).
 */
export const NODE_DOCS: Record<string, NodeDocContent> = {
    InputNode: {
        purpose:
            'Workflow entry point and contract for every run. InputNode declares the fields the runner, chat UI, API, Slack, or eval harness must supply; the executor injects that payload as the node’s output and the rest of the canvas reads it via edges and Jinja (`{{input_node.field}}`). New projects and templates always seed a root Input; For Loop groups get their own inner Input for the sub-graph. Backend class `InputNode` (`acanva.nodes.primitives.input`) with display name “Input”, canvas accent `#C4A35A`, and a dedicated `InputNode` React card (not `DynamicNode`).',
        whenToUse: [
            'Every top-level workflow — exactly one root Input (no `parent_id`) receives `initial_inputs` from the executor.',
            'Defining the public run contract: chat (`user_message`, `message_history`, …), API JSON keys, Slack text, or eval case columns.',
            'Exposing typed schema fields that prompts, Router conditions, Retriever queries, and Python code reference by name.',
            'Chat / agent canvases where the latest turn and history land on Input before Planner / Agent / LLM Call.',
            'Inner For Loop groups — each loop body has its own Input that receives the iteration payload from the group boundary.',
            'When you need a stable variable namespace (`title.field`) so renaming downstream nodes does not break the entry API.',
        ],
        inputs: [
            'Runtime (primary): values come from the run payload keyed by this node’s id in `initial_inputs` — chat, Run modal / test inputs, workflow API, Slack, or eval — not from a predecessor’s output in the usual root case.',
            'Canvas target handles (left): optional. When another node is wired into Input, a target handle appears per inbound edge (`id` = that edge’s `source`). Collapsed with no inbound edges: a single placeholder target `collapsed-target-<nodeId>`.',
            'Inbound edges are uncommon for root Input; the executor still prefers `initial_inputs` for `node_type === "InputNode"`. Prefer Static Value / Merge upstream of consumers instead of feeding Input.',
            'No “field target” handles for schema keys — schema fields are authored in the node UI / config, not by connecting into named left ports.',
        ],
        outputs: [
            'Canvas source handle (right): one connectable source, `id` = the node’s React Flow id (often `input_node`). Collapsed mode keeps the same source id so edges stay attached.',
            'Schema fields shown in the card (`output_schema` keys such as `input_1`, `user_message`, `topic`) label the contract; they are not separate React Flow source handles in the current UI.',
            'Runtime output: a pydantic model whose fields match the payload (and schema when `enforce_schema` is on). Downstream nodes receive the whole object when the edge’s source is this Input.',
            'Template / variable paths: `{{<Input title>.<field>}}` (e.g. `{{input_node.user_message}}`). Title defaults to `input_node` in templates; keep title and field names as valid Python identifiers.',
            'Deleting a schema key also drops edges whose `sourceHandle` equals that key (legacy / renamed-handle cleanup). Renaming a key rewrites matching `sourceHandle` values and rebuilds connected Router / Coalesce schemas.',
        ],
        validConnections: [
            'Input source → any same-parent target: LLM Call, Agent, Best of N, Retriever, Python, Static Value (unusual), Router, Merge, Coalesce, Human Intervention, Output, For Loop group boundary, integration nodes, etc.',
            'Typical patterns: Input → LLM/Agent; Input → Retriever → LLM; Input → Router (branch on a field); Input → Python (normalize) → …; Input → multiple consumers in parallel (Planner + Critic both read Input).',
            'Do not rely on Input as a sink: other nodes → Input is allowed by the handle UI but root runs still load from `initial_inputs`. Prefer Merge/Coalesce for fan-in.',
            'Same-parent rule: root Input only connects to other ungrouped nodes; an Input inside a For Loop only connects within that group.',
            'No self-loops or cycles (connection validation). Occupied non-branch target handles on the destination reject a second edge.',
            'Cannot delete or duplicate Input from BaseNode chrome (`isInputNode`); you also cannot remove the last root Input via normal canvas delete.',
        ],
        config: [
            '`output_schema` (`Dict[str, str]`, default `{"input_1": "string"}`) — map of field name → type string (`string`, `int`, `bool`, `float`, `List[…]`, `Dict[…]`, etc.). Edited in the Input card (“Enter new field name”); drives the run form, chat payload shape, and Jinja keys.',
            '`output_json_schema` (`str`, JSON Schema object as string) — kept in sync when fields are added/renamed/deleted via `generateJsonSchema`. Used when `has_fixed_output` builds a fixed pydantic model.',
            '`enforce_schema` (`bool`, default `false`) — when `true`, `run()` returns the inbound model as-is (schema enforced). When `false` (default), Input rebuilds its output model from whatever keys the payload actually contains (passthrough / flexible).',
            '`has_fixed_output` (`bool`, default `false`, from `BaseNodeConfig`) — locks the Input UI: no add / rename / delete of schema fields while true. Used for templated or system-owned schemas.',
            '`title` (node title, often `input_node`) — namespace for templates and for how successors key this predecessor. Renaming the title changes `{{title.field}}` references; update prompts accordingly.',
            'Field names — coerced with `convertToPythonVariableName` (spaces/hyphens → `_`, strip invalid chars, leading digit → `_` prefix). Invalid keystrokes show a transient warning.',
            'New field default type — UI adds fields as `"string"`; change types in schema/config as needed for lists/objects (e.g. chat `message_history: List[Dict[str, str]]`).',
            'Accent color on the canvas: warm gold `#C4A35A` (IO category).',
        ],
        caveats: [
            'Root vs group: the executor picks the Input with `node_type == "InputNode"` and no `parent_id` for the workflow’s `initial_inputs`. Nested Inputs only serve their group.',
            'Empty payload / missing Input: runs that reach Input with no `initial_inputs` entry can raise `UnconnectedNodeError` (“Node … has no input”). Always supply test inputs or chat context.',
            '`enforce_schema: false` means extra payload keys can appear on the output model; `true` keeps the declared schema path — align chat/API producers with the schema you document.',
            'Single source handle: connecting “from a field” is conceptual (templates + schema). The wire is node→node; field selection happens in the consumer’s templates / maps.',
            'Rename / delete side effects: renaming updates schema + some `sourceHandle`s and rebuilds directly connected Router/Coalesce nodes — it does not rewrite Jinja inside LLM prompts. Search prompts for the old `{{title.old_key}}`.',
            'Cannot delete or duplicate from the node menu; clearing the canvas / loading a definition is how Input is replaced. Output is similarly protected.',
            'Chat helpers often inject `user_message`, `latest_user_message`, `session_id`, `message_history`, and `attachments` into the Input payload — declare those fields if prompts expect them (see default multi-agent graph).',
            'Collapsed mode only shows handle dots (header stays in BaseNode); expand to edit field names. Handles remain mounted so edges are not clipped.',
            'Not a secret store — do not put API keys in Input defaults; use env / Settings / integration credentials.',
            'Specialized `InputNode` React component — not the generic DynamicNode card used by most registry types.',
        ],
        examples: [
            'Minimal: schema `{ "input_1": "string" }` → edge Input → LLM Call with `user_message: "{{input_node.input_1}}"` → Output. Use the Run modal to type `input_1`.',
            'Chat agent: schema `{ user_message, session_id, message_history, attachments }` (default Gemini multi-agent). Chat runtime fills Input; Planner/Critic template `{{input_node.user_message}}` and optionally `message_history`.',
            'Joke Studio template: `{ topic, audience }` → Best-of-N with `Your audience is: {{input_node.audience}}` / `topic should be about {{input_node.topic}}`.',
            'RAG: Input `query` → Retriever (`query_template: "{{input_node.query}}"`) → LLM grounded on `results` → Output.',
            'Routing: Input `intent` (or an LLM classifier after Input) → Router conditions on that field → branch subgraphs → Coalesce → Output.',
            'Parallel fan-out: one Input edge to Planner and another to Critic so both see the same user turn without Merge.',
            'Strict API: set `enforce_schema: true` and document `output_schema` as the public request body; reject/omit undeclared keys at the producer, or keep `false` for forgiving prototypes.',
        ],
        diagram: <InputNodeDiagram />,
    },

    OutputNode: {
        purpose:
            'Terminal response shaper for a workflow (or nested group/subworkflow). It is the sink that turns predecessor node outputs into the final payload returned to chat, the run API, evals, or a parent graph. At runtime it reads inbound fields (keyed by predecessor titles), applies `output_map` (output field → dotted input path), and emits a typed object matching `output_schema` / `output_json_schema`. Chat UIs look for `assistant_message` (falling back to `response` / other string fields) on this node’s completed task.',
        whenToUse: [
            'Bookend every top-level graph with Input → … → Output; new chatbot workflows ship with both already placed.',
            'Publish a clean response contract: rename upstream fields (e.g. `Critic.response` → `assistant_message`) without leaking intermediate keys.',
            'Map several predecessors into one return object (`question` from Input, `answer` from an LLM, scores from Python).',
            'Define the egress of a For Loop / Agent tool / other group: nested Output nodes are the subgraph’s exit contract (top-level workflows allow at most one unparented Output).',
            'Chatbot spur types: require `assistant_message: string` in the Output schema so session history and the chat runner can store the reply.',
        ],
        inputs: [
            'Left-side target handles — one row per connected predecessor (title shown on the handle; Router routes appear as `Title.routeKey`).',
            'Runtime input model: each predecessor is a top-level field; nested values are reached with dot paths (`Critic.response`, `Merge.meta.score`).',
            'Body / “node-body” drop targets accept wires the same as other DynamicNode sinks.',
            '`output_map` (sidebar Output Mapping): keys are **output** field names; values are **incoming** paths. Example: `{ "assistant_message": "Critic.response" }`.',
            'Empty `output_map` is documented as pass-through of the entire inbound model — prefer an explicit map for production contracts.',
        ],
        outputs: [
            'Conceptually a sink: the workflow’s return value is this node’s run result, not a further canvas edge.',
            'Rendered via `DynamicNode`, so a right-side source handle may still appear; do not wire top-level Output → other nodes for normal flows.',
            'Inside groups/subworkflows, Output is the egress: rollout / parent graphs treat it as the inner result source when expanding the group.',
            'Returned fields = keys of `output_map` (or all inbound keys when the map is empty), typed from the resolved values / schema.',
        ],
        validConnections: [
            'Any producing node (LLM Call, Agent, Best of N, Retriever, Python, Static Value, Router route, Coalesce, Merge, Human Intervention, nested group egress, …) → Output target handle.',
            'Same-parent rule: top-level Output only accepts top-level producers; nested Output only accepts siblings inside that group.',
            'Workflow schema: at most one OutputNode with `parent_id == null`. Nested Outputs inside groups are allowed and expected.',
            'Do not fan-out from Output as a mid-graph transform — reshape with Python / Merge before Output instead.',
            'No self-loops or cycles; occupied non-branch target handles reject a second wire.',
        ],
        config: [
            '`output_map` (`Dict[str, str]`, default `{}`): maps each **output field name** → **input path** (dot notation allowed). Edited in the sidebar as Output Mapping (IOMapEditor: left = Output Field, right = Target / incoming field).',
            '`output_schema` (`Dict[str, str]`): simple type map for returned fields, e.g. `{ "assistant_message": "string" }`. Keep keys aligned with `output_map`.',
            '`output_json_schema` (JSON string): full JSON Schema for the return object. Chatbot validation requires property `assistant_message` of type string here.',
            '`has_fixed_output` (bool, default false): when true, locks the schema in the UI / setup path like other fixed-schema nodes.',
            'Title: usual node title rules (no whitespace; used as handle / task identity). Default ids often look like `output_node`.',
            'Accent color on the canvas: warm green `#6B8F71` (IO category).',
        ],
        caveats: [
            'Cannot be deleted or duplicated from canvas chrome (same protection as Input).',
            'Top-level graphs reject more than one unparented OutputNode at schema validation time.',
            '`output_map` direction is easy to reverse mentally: it is `{ output_key: "Predecessor.field" }`, not the other way around (the pydantic Field description wording is misleading; follow code + examples).',
            'Dot paths must match predecessor **titles** and nested attribute names exactly; typos yield runtime attribute errors.',
            '`get_nested_field` stops early if an intermediate value is a plain `dict` — deeply nested dicts may need a Python reshape before Output.',
            'Empty `output_map` is intended as full pass-through (noisy payloads; fine for debugging). Always set an explicit map for chat/API contracts.',
            'Chat runner errors with “No output node found” if the definition lacks an OutputNode; reply text prefers `assistant_message`, then `response`, then other string-ish fields.',
            'Chatbot spur: missing `assistant_message` in `output_json_schema` fails workflow validation before run.',
            'Schema keys and map keys should stay in sync — a schema field with no map entry will not be populated from upstream.',
            'Rendered as generic `DynamicNode` (no custom Output React card); fixed IO behavior comes from backend `OutputNode` + canvas delete/duplicate guards.',
        ],
        examples: [
            'Minimal LLM answer: Input(`question`) → LLM Call(`response`) → Output with `output_map: { "answer": "llm_node.response" }` and matching `output_schema`.',
            'Default Gemini agent template: Critic → Output with `{ "assistant_message": "Critic.response" }` so chat stores the synthesizer reply.',
            'Multi-field API response: map `{ "question": "input_node.question", "response": "bon_node.response", "follow_up": "bon_node.next_potential_question" }` after Best of N.',
            'Chatbot scaffold: new CHATBOT workflows pre-create Output with `assistant_message: string` in schema/JSON schema (add `output_map` when you wire the generator).',
            'Branch rejoin: Router → (path A LLM | path B Static) → Coalesce → Output mapping the coalesced text to `assistant_message`.',
            'Group egress: For Loop / tool subworkflow ends at an inner Output; the parent graph consumes that nested contract rather than every inner node.',
        ],
        diagram: (
            <NodeDiagram
                title="Map upstream fields into Output"
                width={540}
                height={210}
                edges={[
                    { d: 'M168 58 H250' },
                    { d: 'M242 52 L254 58 L242 64' },
                    { d: 'M168 128 H250' },
                    { d: 'M242 122 L254 128 L242 134' },
                    { d: 'M390 93 H430' },
                    { d: 'M422 87 L434 93 L422 99' },
                ]}
                nodes={[
                    { x: 28, y: 28, w: 140, h: 52, label: 'LLM / Agent' },
                    { x: 28, y: 100, w: 140, h: 52, label: 'Other upstream' },
                    {
                        x: 260,
                        y: 52,
                        w: 130,
                        h: 80,
                        label: 'Output',
                        accent: true,
                        accentColor: '#6B8F71',
                        barColor: '#6B8F71',
                    },
                    { x: 440, y: 64, w: 72, h: 56, label: 'Caller' },
                ]}
                captions={[
                    { x: 210, y: 48, text: 'Title.field' },
                    { x: 210, y: 118, text: 'Title.field' },
                    { x: 325, y: 148, text: 'output_map → payload' },
                ]}
            />
        ),
    },

    SingleLLMCallNode: {
        purpose:
            'Runs exactly one structured LLM completion and returns a JSON object that matches the node’s output schema. Default model is Gemini (`gemini/gemini-2.5-flash`). ' +
            'You configure a system role, a Jinja-templated user prompt, optional few-shot examples, optional chat history, optional Gemini file/image input, and sampling params (`temperature`, `max_tokens`, `top_p`). ' +
            'At runtime the node merges all connected upstream fields into one input model, renders templates, calls the model in JSON mode, best-effort repairs broken JSON, then validates against `output_json_schema`. ' +
            'It is the primary building block for classification, extraction, rewriting, scoring, and single-turn reasoning — and the base class that Agent / Best-of-N build on.',
        whenToUse: [
            'You need one deterministic completion with a known, typed output schema (not open-ended free text).',
            'Prompt chaining: wire Output fields of one LLM Call into the next Call’s `user_message` templates (e.g. Planner → Critic).',
            'Chat / chatbot turns when you want a single Gemini reply with optional `message_history` from Input.',
            'Grounded answers: Retriever (or Merge of Input + Retriever) → LLM Call that cites `{{Retriever.results}}`.',
            'Vision / multimodal: Gemini models with `url_variables.file` pointing at an image URL or `data:<mime>;base64,...` field.',
            'Prefer this over Agent when the task is a fixed prompt (no tool loop). Prefer Best-of-N only when you truly need N samples + a rater.',
            'Skip it for pure transforms — use Python / Static Value / Merge instead of burning tokens.',
        ],
        inputs: [
            'Canvas: left-side target handle(s). Any upstream producer (Input fields, Retriever, Python, Merge, Static Value, another LLM Call, Coalesce) can connect in.',
            'Runtime input model = union of connected predecessor outputs (field names usually `PredecessorTitle.field` or flattened per edge wiring).',
            '`system_message` (Jinja): rendered with the full input dict; sets role, tone, constraints. Default: “You are a helpful assistant.”',
            '`user_message` (Jinja): main task template. Reference keys like `{{input_node.user_message}}`, `{{Planner.plan}}`, `{{Retriever.results}}`.',
            'Empty `user_message`: the node JSON-dumps the entire input dict into the user turn — convenient for debugging, risky for production prompts.',
            'Optional `few_shot_examples`: list of `{ input, output }` pairs injected into the message list before the live user turn.',
            'Optional message history: `enable_message_history` + `message_history_variable` (e.g. `input_node.message_history`) — must be a list of `{ role, content }` objects.',
            'Optional Gemini file: `url_variables.file` → an inbound string (URL or data-URL). Missing/empty file is ignored so plain-text chat does not crash.',
        ],
        outputs: [
            'Canvas: one right-side source handle. Downstream nodes read schema fields by this node’s title (e.g. `Planner.plan`, `Critic.response`).',
            'Shape is defined by `output_schema` / `output_json_schema` (JSON Schema object with `properties` + `required`).',
            'The backend always requests JSON mode; the assistant content is parsed (and repaired) into that schema before edges fire.',
            'Typical schemas: `{ "answer": "string" }`, classifier enums, multi-field extraction objects, or agent-style `{ plan, python_snippet }`.',
            'On schema validation failure the run fails with `invalid_json_format` (raw + attempted JSON included) — not a silent partial.',
        ],
        validConnections: [
            'Upstream → LLM Call: Input, Retriever, Python, Static Value, Merge, Coalesce, Router route handles, another LLM Call, Agent.',
            'LLM Call → Downstream: Output, Router, Agent, another LLM Call, Merge, Coalesce, Python, Human Intervention, For Loop group edge.',
            'Common patterns: `Input → LLM → Output`; `Input → Retriever → LLM → Output`; `Input → LLM₁ → Python → LLM₂ → Output` (default Gemini multi-agent seed).',
            'Same-parent edges only (no cross-group links). No self-loops or cycles.',
            'Do not treat LLM Call as a sink — always wire somewhere that consumes structured fields (usually Output or a Router).',
        ],
        geminiPromptConfig: [
            '`llm_info.model`: provider-prefixed id. UI prefers Gemini (`gemini/gemini-2.5-flash`, `gemini/gemini-2.5-pro`). Non-Gemini models may still run via LiteLLM but File Input UI only appears for `gemini/*`.',
            '`llm_info.temperature` (default ~0.7): lower for extraction/classification; higher for creative rewrite. Clamped to the selected model’s min/max.',
            '`llm_info.max_tokens` (default 8192 on Gemini Flash): output budget; disabled in UI when the model reports `supports_max_tokens: false`.',
            '`llm_info.top_p`: optional nucleus sampling; often left at ~0.9 in seeded graphs.',
            '`system_message` / `user_message`: Jinja2 templates. Use `{{field}}` or nested `{{NodeTitle.field}}`. Sidebar TextEditors support AI-assisted prompt drafting.',
            '`output_schema` (simple map of field → type string) syncs to `output_json_schema` (full JSON Schema string). Required fields should be listed — the model is steered to emit them.',
            '`few_shot_examples`: add after User Message in the sidebar; keep outputs valid JSON matching the schema so the model mirrors the format.',
            'Message History: toggle + pick an inbound variable. Chat workflows typically set `enable_message_history: true` and `message_history_variable: "input_node.message_history"`.',
            'File Input (Gemini only): select the inbound variable holding a URL or `data:<mime_type>;base64,...`. Backend maps it to an image_url-style multimodal part when present.',
            '`enable_thinking` / `thinking_budget_tokens`: only relevant for models that advertise thinking support (UI hides these except Claude 3.7 Sonnet today). Gemini defaults leave thinking off.',
            'Provider errors surface as structured JSON (`model_provider_error`: overloaded, rate_limit, context_length, auth, service_unavailable).',
        ],
        caveats: [
            'Empty `user_message` dumps the whole input dict — prefer explicit templates so you control what the model sees.',
            'JSON repair is best-effort (strip markdown fences, fix quotes/commas). Critical fields should still be validated or constrained in the schema.',
            'Template render errors (bad Jinja / missing names) fail the node before the model is called.',
            'Message history must be a list (or null); wrong types are logged and history is dropped rather than crashing mid-call.',
            '`url_variables.file` pointing at a missing field is safe (skipped); do not require a file for text-only runs.',
            'Thinking flags are ignored when the model lacks `supports_thinking` — no error, just no thinking tokens.',
            'Cost & latency scale with prompt size × max_tokens × model price; chaining many LLM Calls multiplies both.',
            'Canvas card is the generic `DynamicNode` (not a specialized Agent chrome). Display name in registry: “Single LLM Call” / palette “LLM Call”.',
            'AgentNode extends this config; BestOfNNode embeds LLM Calls internally — changing shared prompt habits affects those patterns too.',
        ],
        examples: [
            'Chat reply: Input(`user_message`, `message_history`) → LLM Call with `user_message: "{{input_node.user_message}}"`, history enabled → Output maps `assistant_message` ← `LLM.response`.',
            'Classifier → Router: LLM Call outputs `{ "intent": "string" }` → Router routes on `intent` equals `billing` / `support` / default.',
            'RAG answer: Input → Retriever(`query_template: "{{input_node.user_message}}"`) → LLM Call user prompt includes `Context:\\n{{Retriever.results}}` → Output.',
            'Extraction: system “Extract fields as JSON only”; user `{{input_node.document}}`; schema `{ name, date, amount }` with types string/number.',
            'Two-step Gemini seed: Planner LLM (`plan`, `python_snippet`) → Python ToolRunner → Critic LLM (`response`) → Output — see default Gemini multi-agent graph.',
            'Multimodal: Input field `file` (data-URL) → Gemini LLM with File Input = `input_node.file` + text question in `user_message`.',
            'Few-shot tone: two examples of short polite replies in `few_shot_examples`, then live `{{input_node.user_message}}` for consistent voice.',
        ],
        diagram: (
            <NodeDiagram
                title="Input → Gemini LLM Call → Output"
                width={560}
                height={220}
                edges={[
                    { d: 'M148 88 H198' },
                    { d: 'M190 82 L202 88 L190 94' },
                    { d: 'M368 88 H418' },
                    { d: 'M410 82 L422 88 L410 94' },
                    { d: 'M100 160 H198 V120' },
                ]}
                nodes={[
                    {
                        x: 28,
                        y: 56,
                        w: 120,
                        h: 64,
                        label: 'Input',
                        accent: true,
                        accentColor: '#C4A35A',
                        barColor: '#C4A35A',
                    },
                    {
                        x: 210,
                        y: 44,
                        w: 150,
                        h: 88,
                        label: 'LLM Call',
                        accent: true,
                        accentColor: '#D97757',
                        barColor: '#D97757',
                    },
                    {
                        x: 430,
                        y: 56,
                        w: 108,
                        h: 64,
                        label: 'Output',
                        accent: true,
                        accentColor: '#6B8F71',
                        barColor: '#6B8F71',
                    },
                    {
                        x: 28,
                        y: 148,
                        w: 72,
                        h: 36,
                        label: 'file / hist',
                    },
                ]}
                captions={[
                    { x: 285, y: 36, text: 'Gemini · JSON schema' },
                    { x: 285, y: 152, text: 'system + user Jinja' },
                    { x: 100, y: 200, text: 'optional multimodal / history' },
                ]}
            />
        ),
    },

    AgentNode: {
        purpose:
            'Autonomous LLM agent with iterative tool-calling. Extends Single LLM Call (`AgentNode` → `SingleLLMCallNode`): same Jinja system/user prompts, Gemini (or LiteLLM) model settings, few-shots, optional message history, and multimodal file input — plus a **subworkflow of child tool nodes** the model may invoke. ' +
            'At run time the executor gathers every canvas node whose `parent_id` is this Agent into `config.subworkflow`, builds OpenAI-style function schemas from each tool’s `function_schema` (name = tool **title**), then loops: call the model with tools → if `tool_calls`, run them in parallel (`asyncio.gather`) and append tool messages → repeat until a final assistant JSON reply or `max_iterations` is hit. ' +
            'Default output schema requires `output` (string) and `tool_calls` (array of strings auditing the loop). Backend class `AgentNode` (`acanva.nodes.llm.agent`), display name “Agent”, visual tag `AGNT` / `#fb8500`, canvas accent `#D97757`. Frontend uses a specialized `AgentNode` React card (Add Tool + resizer) — not generic `DynamicNode`.',
        whenToUse: [
            'Tasks that need multi-step tool use (Python transforms, Retriever lookups, nested LLM helpers) rather than one fixed prompt.',
            'Chat / Slack / API agents where the model should decide which tools to call and in what order.',
            'When a rigid LLM₁ → Python → LLM₂ chain is too brittle and you want the model to plan tool use.',
            'Research-style flows: Agent with Retriever + Python tools that gather context before answering.',
            'Prefer a plain LLM Call when there are no tools / one completion is enough. Prefer Best of N when you need N samples + a rater, not tools. Prefer Human Intervention after Agent when a human must approve before side effects.',
            'Avoid nesting Agent-as-tool inside another Agent (or Agent inside For Loop) without a hard budget — iterations multiply cost and latency.',
        ],
        inputs: [
            'Canvas target handles (left): same DynamicNode / BaseNode pattern as LLM Call — connect upstream producers (Input, Retriever, Python, Merge, Static Value, another LLM Call, Coalesce, Router routes).',
            'Runtime input model = union of connected predecessor outputs. Jinja in `system_message` / `user_message` renders against that dict (`{{input_node.user_message}}`, `{{Merge.context}}`, …).',
            'Empty `user_message`: dumps the entire inbound JSON into the user turn (same as Single LLM Call) — fine for debugging, noisy for production agents.',
            'Optional `enable_message_history` + `message_history_variable` (e.g. `input_node.message_history`) for multi-turn chat agents.',
            'Optional Gemini `url_variables.file` for image/file multimodal turns; missing/empty file is skipped safely.',
            'Tools are **not** inbound canvas edges into the Agent. Add them with **Add Tool** (children with `parent_id` = Agent). Do not wire main-graph nodes “into” a tool expecting the Agent to see them as tools.',
        ],
        outputs: [
            'Canvas: one right-side source handle keyed by the Agent’s `title` (`OutputHandleRow`). Downstream nodes reference fields as `{{AgentTitle.output}}`, `{{AgentTitle.tool_calls}}`, or custom schema keys.',
            'Default `output_json_schema`: object with required `output` (string) and `tool_calls` (array of strings). Override the schema in the sidebar when you need richer fields (`answer`, `citations`, …) — keep JSON-mode compatible properties.',
            'After the loop, the backend parses the final assistant JSON (with `repair_json` fallback), then **overwrites** `tool_calls` with stringified messages that were tool-related (`role == "tool"` or messages that carried `tool_calls`) — an audit trail, not structured call IDs.',
            'If the loop ends without a clean assistant JSON payload, parsing can raise `parsing_error` / empty content — size `max_iterations` so the model can finish after tools.',
            'Wire Agent → Output (map `assistant_message` ← `Agent.output`), Router, Merge, Coalesce, Human Intervention, or another LLM Call.',
        ],
        validConnections: [
            'Main graph: Upstream → Agent → Output / Merge / Router / Coalesce / Human Intervention / another LLM Call. Same-parent rule applies (root Agent only talks to other ungrouped nodes).',
            'Tools: created via **Add Tool** as child nodes (`parentId` = Agent id). Children have **no canvas handles** while parented (`BaseNode` `isTool` when parent type is `AgentNode`) — they are not wired from Input like normal producers.',
            'Optional **sibling edges among tools** under the same Agent are allowed by connection validation (same `parentId`); the executor packs those links into `subworkflow.links`. Prefer independent tools unless you intentionally chain tool graphs.',
            'Cannot connect a root-graph node to a tool child (different parents). Detach a tool (NodeControls) to restore handles if you need it as a free-floating node.',
            'Deleting the Agent deletes all child tool nodes and their edges. No self-loops or cycles on the outer graph.',
            'Typical patterns: `Input → Agent(tools: Python, Retriever) → Output`; `Input → Agent → Human Intervention → integration`; `Input → Retriever → Merge → Agent → Output` (pre-ground then tool loop).',
        ],
        tools: [
            'Add tools from the Agent card’s **Add Tool** button → `CollapsibleNodePanel` with `isCustomAdd` → Redux `addToolToAgent`. Creates a new node with UUID id, unique title like `PythonFuncTool_1` / `RetrieverTool_1`, and `parentId` = Agent.',
            'Persistence: tools are canvas nodes with `parent_id`, not a hand-edited `config.tools` array. At execute time `workflow_executor._process_subworkflows` injects children into `config.subworkflow = { nodes, links }` and strips them from the root graph.',
            'LLM function name = tool **title** (lowercased for lookup). Rename carefully — the model’s tool call name must match that title.',
            '`function_schema` comes from each tool node’s config JSON Schema (via `BaseNode.function_schema`). Arguments are validated then passed to `call_as_tool` → `run()`. Misconfigured schemas fail at call time.',
            'Parallel tool calls in one model turn run concurrently (`execute_parallel_tool_calls`). Results become `role: "tool"` messages and feed the next LLM turn.',
            'Hard require: `assert len(tools_schemas) > 0` — an Agent with zero tools fails immediately (“No tools found in the agent node”). Always add at least one tool before running.',
            'Add Tool picker uses `isPaletteNodeVisible` allowlist (Python, Retriever, Single LLM Call, Best of N, Router, Merge, Coalesce, Static Value, For Loop, Human Intervention, nested Agent, …) and **hides the Input/Output category**. Most OAuth / Slack / GitHub / email integrations are filtered out of this picker (full canvas menu may still list more types).',
            'Good default toolkit: Python (deterministic glue), Retriever (RAG), optionally a small Single LLM Call as a specialized sub-reasoner. Keep tool prompts/schemas tight so the agent knows when to call them.',
            'UI note: `nodeConfig.tools` is read in `AgentNode.tsx` but never written by `addToolToAgent` — the live source of truth is child nodes in the flow store / React Flow parent relationship.',
        ],
        config: [
            '`max_iterations` (int, default **10**) — maximum **LLM round-trips** in the tool loop (each model call increments the counter, whether or not tools ran). Not “max tools total” if one turn fires many parallel calls.',
            '`subworkflow` — assembled server-side from child nodes at run; avoid relying on sidebar object editing. Add/remove tools on the canvas instead.',
            '`output_json_schema` — Agent default requires `output` + `tool_calls`. Customize for your contract; JSON mode stays on for every loop turn.',
            'Inherited from Single LLM Call: `llm_info` (model, temperature, max_tokens, top_p), `system_message`, `user_message`, `few_shot_examples`, `url_variables`, `enable_thinking` / `thinking_budget_tokens`, `enable_message_history` / `message_history_variable`, `has_fixed_output`.',
            'Title (`nodeConfig.title`) — becomes the output handle label and the namespace for downstream Jinja (`{{MyAgent.output}}`).',
            'Sidebar: same LLM prompt editors as Single LLM Call, plus numeric `max_iterations`. Message-history block is explicitly enabled for `AgentNode`. File Input appears when `llm_info.model` starts with `gemini`.',
            'API caveat: `model_constraints` on the node-types API are attached for `SingleLLMCallNode` / `LLMNode` but **not** currently for `AgentNode` — token/schema UI may be less constrained than a plain LLM Call.',
            'Canvas chrome: specialized card with NodeResizer, collapse, Add Tool; accent `#D97757` on edges.',
        ],
        geminiPromptConfig: [
            'Same prompt stack as Single LLM Call — see that node’s Gemini & prompts section for field-level detail.',
            '`system_message`: tell the agent **when** to use each tool by title (e.g. “Call `RetrieverTool_1` for knowledge-base questions; call `PythonFuncTool_1` for math”). Vague system prompts cause random or repeated tool spam.',
            '`user_message`: Jinja over inbound fields; keep the live task here and put durable policy in system.',
            '`llm_info.model`: prefer Gemini (`gemini/gemini-2.5-flash` / Pro). Tool calling goes through LiteLLM `tools=` schemas.',
            'Temperature: lower (≤0.4) for reliable tool selection; higher for creative final `output` prose after tools.',
            'JSON mode is forced every iteration — schemas must be objects the model can emit after tool use.',
            'Message history: enable for chat agents so prior turns inform tool decisions; history must be a list of `{ role, content }`.',
            'File Input (Gemini): optional multimodal context alongside tools; empty file refs are ignored.',
            'Thinking flags only apply when the selected model advertises support (UI mostly surfaces Claude 3.7 today).',
        ],
        caveats: [
            'Zero tools → hard assertion failure. Always Add Tool before Run.',
            '`max_iterations` exhausted without a final assistant message can leave empty/`model_response` and trigger JSON parse errors — leave headroom for a closing turn after tools.',
            '`tool_calls` output field is a stringified message audit, not a clean list of `{name, args}` — parse carefully if you consume it downstream.',
            'Tool identity is the **title** string. Renaming a tool after the system prompt mentions the old name breaks calling until you update prompts.',
            'Children hide handles; do not expect to wire Input → Tool on the main canvas. Precompute context with Merge **into the Agent**, or put Retriever/Python **as tools**.',
            'Nested Agent / Best of N / For Loop as tools are allowlist-legal but expensive and harder to debug.',
            'Provider errors surface as structured `model_provider_error` JSON (overloaded, rate_limit, context_length, auth, service_unavailable) — same family as LLM Call.',
            'Cost ≈ (LLM turns ≤ max_iterations) × model price + each tool’s own cost (Retriever embeddings, nested LLM tools, …). Parallel tool calls in one turn still bill each tool.',
            'Specialized `AgentNode` React component — not DynamicNode. Deleting the Agent cascades to all child tools.',
            'Do not put secrets in Static Value tools or prompts; use env / Settings / integration credentials.',
        ],
        examples: [
            'Math helper: Input(`problem`) → Agent with Python tool (`expression` → `result`) + system “Use the calculator tool for arithmetic” → Output maps `assistant_message` ← `Agent.output`.',
            'RAG agent: Input(`user_message`) → Agent tools = Retriever (`query_template` from tool args) + optional Python summarizer; system “Search before answering; cite snippets” → Output.',
            'Chat session: Input fields `user_message`, `message_history` → Agent with history enabled → Output `assistant_message`. Tools optional (e.g. Retriever for KB questions only).',
            'Plan-then-act: system instructs “call `PythonFuncTool_1` to execute snippets you propose”; user template `{{input_node.user_message}}`; inspect `tool_calls` in run debug for the audit trail.',
            'Human gate: Input → Agent (drafts action plan in `output`) → Human Intervention → Send Email / GitHub only after APPROVE.',
            'Pre-merge context: Input + Retriever → Merge → Agent (tools = Python only) when you always want retrieval first and reserve the loop for transforms.',
            'Classifier-less routing: Agent with two Python tools (`billing_lookup`, `support_faq`) and a system prompt that picks the tool by intent — alternative to LLM Call → Router when tool APIs already encode branches.',
        ],
        diagram: <AgentNodeDiagram />,
    },

    BestOfNNode: {
        purpose:
            'Best of N samples multiple LLM completions in parallel, scores each with a second LLM pass, and returns only the highest-rated generation. On the canvas it looks like a single DynamicNode card (`BestOfNNode` / display name “Best of N”), but at run time it builds an internal subworkflow: Input → N× SingleLLMCall generators → N× SingleLLMCall raters → a Python pick-one step → Output. Use it when one stochastic sample is unreliable and you can pay for N generations plus N ratings.',
        whenToUse: [
            'Quality-sensitive copy, answers, or rewrites where temperature > 0 and a single draw often misses.',
            'Creative or open-ended tasks where diversity helps, then you want automatic selection (not human review).',
            'Structured extraction/classification when you want the model to try several phrasings and keep the clearest schema-valid result.',
            'Prefer a plain LLM Call when one sample is enough, when latency budget is tight, or when `samples` would blow cost (each run ≈ N gens + N ratings on the same model).',
            'Avoid nesting Best of N inside Agent tool loops or For Loops without a hard budget — costs multiply.',
        ],
        inputs: [
            'Left-side target handle(s): same DynamicNode pattern as Single LLM Call — connect upstream producers (Input fields, Retriever, Python, Merge, Static Value, another LLM Call, etc.).',
            'Inbound fields become the generation nodes’ input model. Jinja in `system_message` / `user_message` (and other `*_message` config fields) is rendered from those keys (`{{input_1}}`, `{{query}}`, …).',
            'Optional `input_map` (subworkflow): remap outer inbound paths onto the inner Input node fields; leave empty/null to pass the whole inbound object through.',
            'Empty `user_message` dumps the entire inbound dict into each generation prompt — prefer explicit templates.',
            'Config knobs (`samples`, `rating_prompt`, LLM settings) live in the sidebar, not as separate canvas handles.',
        ],
        outputs: [
            'Right-side source handle(s) expose the winning generation’s fields — schema matches configured `output_schema` / `output_json_schema` (default `{"response": "string"}`).',
            'Only the pick-one winner is returned to the outer graph; intermediate samples and numeric ratings are not exposed as handles.',
            'Downstream nodes (Output, Router, Merge, Coalesce, Agent, another LLM Call) consume Best of N like any other structured LLM producer.',
        ],
        validConnections: [
            'Upstream → Best of N: Input, Retriever, Python, Static Value, Merge, Coalesce, LLM Call, Agent (data edges).',
            'Best of N → Output, Router, Merge, Coalesce, Agent, another LLM Call / Best of N, Python.',
            'Same-parent edges only; no self-loops or cycles (shared canvas connection rules).',
            'Internal gen/rate/pick graph is not editable on the canvas — you do not wire Sample 1…N yourself.',
            'Allowed in constrained tool pickers (`ALLOWED_PALETTE_NODE_TYPES`) and the full canvas registry; still usually a top-level LLM node, not an Agent tool.',
        ],
        config: [
            '`samples` (int, default 3, range 1–10): how many parallel generation+rating pairs to run. Cost and latency scale roughly linearly with N.',
            '`rating_prompt` (str): system message for each rating LLM. Default asks for a 0–10 score on relevance/coherence/helpfulness and to “Respond with only a number.” Keep it numeric-only; raters output `{"rating": number}`.',
            '`system_message` / `user_message`: generation prompts (Jinja-templated from inbound fields). Defaults: helpful-assistant system message; empty user message.',
            '`llm_info` (`ModelInfo`): shared by every generation and rating call — `model` (default Gemini 2.5 Flash via SingleLLMCall inheritance), `temperature` (default 0.7), `max_tokens`, `top_p`, etc. Raise temperature for diverse samples; keep rating reliable by writing a strict rating prompt (same model is used for both passes).',
            '`output_schema` / `output_json_schema`: shape of each generation and of the final winner. Simple schema default `{"response": "string"}`. When `output_json_schema` is set, pick-one / Output use the simplified schema derived from it.',
            '`input_map` (optional): Dict[subworkflow_input_field → inbound path] for BaseSubworkflowNode remapping.',
            'Inherited SingleLLMCall fields (`few_shot_examples`, `url_variables`, thinking flags, message history) exist on the config model but are not forwarded into the generated subworkflow nodes today — generation only receives `llm_info`, messages, and output schemas. Prefer a Single LLM Call if you need vision / history / few-shots.',
            'Provider prefixing: saved workflows may normalize `llm_info.model` (e.g. `gpt-…` → `openai/gpt-…`) for BestOfNNode the same way as SingleLLMCallNode.',
        ],
        caveats: [
            'Runtime cost ≈ N generation calls + N rating calls on the same `llm_info` model, plus a cheap Python pick. Start with `samples` 2–3; max is 10.',
            'Selection is argmax over `rating` numbers. Ties pick whichever rating key wins Python’s `max` (stable key order among equals) — not a random tie-break.',
            'Rating nodes use empty `user_message`, so the full generation output object is dumped into the rater input. If generations are huge, ratings get noisy and expensive.',
            'A bad or non-numeric rating (schema repair failing) can skew or break pick-one; insist on “number only” in `rating_prompt`.',
            'Diversity needs temperature / sampling; with temperature ≈ 0, N samples collapse and Best of N wastes money.',
            'Subworkflow is rebuilt each run from config (`setup_subworkflow`) — you cannot edit inner nodes on the canvas or attach per-sample prompts.',
            'Rendered as generic `DynamicNode` (not a custom Best-of-N UI). Category in docs: LLM.',
            'Prefer Human Intervention if you need a person to choose among candidates; Best of N always auto-picks by score.',
        ],
        examples: [
            'Support draft polish: Input `{ticket}` → Best of N (`samples: 5`, user_message “Rewrite this reply empathetically: {{ticket}}”, rating_prompt scoring clarity + tone) → Output `response`.',
            'Joke / creative line: Input `{topic}` → Best of N with temperature 1.0, `samples: 4`, schema `{joke: string}` → Output; rating_prompt scores funniness 0–10.',
            'Structured extract with retries: Input `{doc}` → Best of N (`samples: 3`, JSON schema for entities) → Router on a confidence field or straight to Output when schema validity is enough.',
            'RAG then select: Input → Retriever → Best of N (user_message grounds on `{{results}}`) → Output — generations vary how they use chunks; rater prefers grounded answers.',
            'Minimal smoke test: `samples: 1` still builds gen+rate+pick (one of each) — useful for wiring/debug, not for quality gains.',
        ],
        diagram: (
            <NodeDiagram
                title="Best of N: generate, rate, pick"
                width={560}
                height={230}
                edges={[
                    { d: 'M128 108 H168' },
                    { d: 'M160 102 L172 108 L160 114' },
                    { d: 'M168 108 H198 V48 H228' },
                    { d: 'M168 108 H228' },
                    { d: 'M168 108 H198 V168 H228' },
                    { d: 'M340 48 H370 V108 H400' },
                    { d: 'M340 108 H400' },
                    { d: 'M340 168 H370 V108 H400' },
                    { d: 'M392 102 L404 108 L392 114' },
                    { d: 'M512 108 H530' },
                    { d: 'M522 102 L534 108 L522 114' },
                ]}
                nodes={[
                    { x: 20, y: 80, w: 108, h: 56, label: 'Input' },
                    {
                        x: 228,
                        y: 24,
                        w: 112,
                        h: 40,
                        label: 'Gen 1',
                        accent: true,
                        accentColor: '#D97757',
                        barColor: '#D97757',
                    },
                    {
                        x: 228,
                        y: 84,
                        w: 112,
                        h: 40,
                        label: 'Gen 2',
                        accent: true,
                        accentColor: '#D97757',
                        barColor: '#D97757',
                    },
                    { x: 228, y: 144, w: 112, h: 40, label: 'Gen N' },
                    { x: 400, y: 80, w: 112, h: 56, label: 'Rate → Pick' },
                    {
                        x: 534,
                        y: 80,
                        w: 64,
                        h: 56,
                        label: 'Best',
                        accent: true,
                        accentColor: '#D97757',
                        barColor: '#D97757',
                    },
                ]}
                captions={[
                    { x: 284, y: 210, text: 'N parallel samples' },
                    { x: 456, y: 210, text: 'highest rating wins' },
                ]}
            />
        ),
    },

    RetrieverNode: {
        purpose:
            'Retriever is the canvas RAG query step: it embeds a Jinja-templated query against a selected vector index (knowledge base), returns the top-k similar chunks with scores and document metadata, and hands that context to an LLM Call, Agent, Python transform, or Output. It does not generate answers itself — it fetches grounded passages so downstream models can cite or synthesize from your uploaded documents.',
        whenToUse: [
            'Q&A / support bots that must answer from product docs, policies, or internal wikis you uploaded.',
            'Grounding a Single LLM Call or Agent: wire Retriever → Merge/LLM so prompts include `results` text.',
            'Citation-style flows where you need chunk text plus `document_title` / `page_number` / `chunk_number` metadata.',
            'Pre-filtering or rewriting the user question with Python / LLM, then retrieving with a refined `query_template`.',
            'Prefer Retriever over web search (Exa, etc.) when the corpus is private and already indexed in AgentCanva RAG.',
            'Skip Retriever when the answer is fully in the prompt, Static Value, or a single known document you can paste — avoid empty-index latency.',
        ],
        ragKb: [
            'Pipeline: upload files into a Document Collection → configure text processing (chunk size, vision PDF parsing, optional chunk templates) → create a Vector Index over that collection (embedding model + vector DB + search strategy) → wait until index `status === "ready"` → select that index on Retriever via `vector_index_id`.',
            'At run time the node loads the index’s `embedding_config`, embeds the rendered query with the same model/dimensions, and queries the configured vector store (default provider key falls back to Pinecone-style stores; Qdrant / Weaviate / Chroma / pgvector are supported by the RAG layer).',
            'Each hit becomes a `RetrievalResultSchema`: `text` (chunk body), `score` (similarity), and `metadata` (`document_id`, `chunk_id`, optional `document_title`, `page_number`, `chunk_number`).',
            'Collections hold raw/chunked documents; indexes hold embeddings. Retriever always queries an index ID, never a collection ID directly — pick the wrong ID and validation fails.',
            'Index wizard settings (`search_strategy`, semantic/keyword weights, score thresholds) live on the index; the node’s own knobs today are mainly `top_k` and `query_template` (score_threshold / hybrid weights exist on the retrieve API but are not exposed on `RetrieverNodeConfig` yet).',
            'Re-upload or re-chunk documents → rebuild/refresh the index before expecting new content in Retriever results.',
        ],
        inputs: [
            'Target (left) handles: any upstream fields the canvas wires in — typically Input (`input_1` / `query`), or rewritten strings from Python / LLM / Static Value / Merge.',
            'Input model is open (`extra = "allow"`): whatever predecessors emit becomes keys available to Jinja in `query_template`.',
            'No dedicated “query” handle — the query string is entirely from rendering `query_template` against the inbound dict (default `{{input_1}}`).',
            'If the template references a missing key, Jinja leaves it blank / errors depending on environment — wire the field and name it consistently.',
        ],
        outputs: [
            '`results` (source handle): `list[RetrievalResultSchema]` — ordered hits with `text`, `score`, and nested `metadata`.',
            '`total_results` (source handle): integer count of hits actually returned (`len(results)`; may be fewer than `top_k` if the index has fewer matches).',
            'Fixed output schema / JSON schema on the config model — treat as a stable contract for prompts (`{{Retriever_1.results}}` style references via node title / field paths).',
            'Empty retrieval returns `results: []` and `total_results: 0` — downstream prompts should handle “no context” gracefully.',
        ],
        validConnections: [
            'Typical: Input → Retriever → SingleLLMCallNode / AgentNode (prompt cites retrieved chunks).',
            'Also valid: PythonFuncNode / StaticValueNode / MergeNode / CoalesceNode / RouterNode branch → Retriever when those produce the query string.',
            'Retriever → Python (reshape/filter chunks) → LLM; or Retriever → Merge (join with Input metadata) → LLM.',
            'Retriever → Output is allowed for debugging raw hits, but production answers usually need an LLM after retrieval.',
            'Same-parent / no-cycle rules apply; cannot edge into Input; Retriever is not a group node.',
            'As an Agent tool: listed in constrained allowlists (`ALLOWED_PALETTE_NODE_TYPES` includes RetrieverNode) — prefer adding it as a tool when the agent should decide when to search the KB.',
        ],
        config: [
            '`vector_index_id` (required, min length 1): ID of a ready Vector Index. Sidebar shows a Select of indices (name + status); only `ready` indices are usable — missing selection shows a warning alert.',
            '`top_k` (integer, default 5, range 1–10): how many chunks to return from the datastore query.',
            '`query_template` (string, default `{{input_1}}`): Jinja2 template; use `{{field}}` for any inbound key. Examples: `{{query}}`, `Support issue: {{input_1}} product={{product}}`.',
            '`output_schema` / `output_json_schema`: fixed to results list + total_results; do not freely reshape unless you know the runner still validates against `RetrieverNodeOutput`.',
            'Not (yet) on the node config UI: `score_threshold`, `semantic_weight`, `keyword_weight` — commented on the backend config; hybrid tuning belongs on the index / future node fields.',
            'Accent / edge color on the canvas: warm brown `#A67C5D` (Data category).',
        ],
        caveats: [
            'Run fails hard if the index ID is missing, not found, or status ≠ `ready` (e.g. still embedding) — validate in the Vector Index UI before demo runs.',
            'Query embedding model is taken from the index’s `embedding_config.model`; if that key is absent the node raises. Embedding quality depends on using the same model that built the index.',
            'Errors are wrapped as `ValueError: Error retrieving from vector index: …` — check datastore credentials, API keys for the embedding provider, and index config.',
            '`top_k` hard-capped at 10 on the node; need more context → retrieve twice with different queries, or raise the limit in code later — don’t assume unbounded k.',
            'Large chunks + high k inflate LLM context and cost; pair with a prompt that summarizes or cites selectively.',
            'Name/pattern filters can hide “retriever/vector” integration nodes from some pickers, but `RetrieverNode` itself is allowlisted for the canvas/agent tool menus — don’t confuse the class with low-level Pinecone/Qdrant integration nodes.',
            'Rendered as a generic DynamicNode card (no custom Retriever React component); config UX lives in NodeSidebar’s vector-index Select.',
            'Commented hybrid / threshold fields mean keyword-heavy or score-gated retrieval may not behave as tuned until those land on the node.',
        ],
        examples: [
            'Basic RAG: Input(`input_1`=user question) → Retriever(`query_template={{input_1}}`, `top_k=5`, ready index) → LLM Call (system: “Answer only from context”; user: “Q: {{input_1}}\\nContext: {{results}}”) → Output.',
            'Product + question: Input fields `product`, `question`; Retriever `query_template={{product}}: {{question}}`; Merge Input+Retriever → Agent with tools.',
            'Rewrite-then-retrieve: Input → LLM (“expand acronyms”) → Retriever(`query_template={{expanded_query}}`) → LLM answer.',
            'Debug dump: Input → Retriever → Output with `output_map` exposing `results` / `total_results` to inspect scores and titles without an LLM.',
            'Agent tool: Agent “Add Tool” → Retriever bound to docs index; user asks in chat; agent calls tool when it needs KB evidence.',
            'Empty-hit fallback: Retriever → Router (`total_results` equals 0) → Static “I don’t know” branch vs LLM-with-context branch → Coalesce → Output.',
        ],
        diagram: (
            <NodeDiagram
                title="RAG: Input → Retriever (+ KB) → LLM"
                width={560}
                height={220}
                edges={[
                    { d: 'M140 88 H188' },
                    { d: 'M180 82 L192 88 L180 94' },
                    { d: 'M340 88 H388' },
                    { d: 'M380 82 L392 88 L380 94' },
                    { d: 'M266 148 V120' },
                    { d: 'M260 128 L266 118 L272 128' },
                ]}
                nodes={[
                    { x: 28, y: 60, w: 112, h: 56, label: 'Input' },
                    {
                        x: 198,
                        y: 48,
                        w: 136,
                        h: 72,
                        label: 'Retriever',
                        accent: true,
                        accentColor: '#A67C5D',
                        barColor: '#A67C5D',
                    },
                    { x: 404, y: 60, w: 120, h: 56, label: 'LLM Call' },
                    {
                        x: 210,
                        y: 152,
                        w: 112,
                        h: 40,
                        label: 'Vector index',
                        accent: true,
                        accentColor: '#C4A35A',
                        barColor: '#C4A35A',
                    },
                ]}
                captions={[
                    { x: 266, y: 36, text: 'embed query · top-k chunks' },
                    { x: 464, y: 140, text: 'grounded answer' },
                ]}
            />
        ),
    },


    PythonFuncNode: {
        purpose:
            'Executes a short user-authored Python function on the workflow’s inbound data. The backend wraps your editor code as `def user_function(input_model): …`, runs it with `exec`, and validates the returned dict against `output_schema`. Use it for deterministic transforms — reshape, parse, score, normalize — without paying for an LLM call. Canvas title is “Python Function”; palette category is Code Execution; rendered as a generic `DynamicNode` card.',
        whenToUse: [
            'Deterministic transforms: square a number, join strings, flatten lists, strip/normalize text, coerce types.',
            'Glue code between Retriever hits, LLM JSON, Router conditions, or Output maps when a prompt would be overkill or non-deterministic.',
            'Light parsing / extraction you can express in a few lines (split, regex, json loads) before another node consumes the fields.',
            'Safe evaluation of small expressions or post-processing Agent/LLM tool plans (see the default Gemini agent `ToolRunner` pattern).',
            'Building intermediate fields that Router operators or Merge/Coalesce need as clean primitives.',
        ],
        inputs: [
            'Left-side target handle(s): one inbound edge slot per connected predecessor (plus the shared node-body drop target). Same-parent rules apply.',
            'At runtime, predecessors are assembled into a composite pydantic `input_model`. Top-level attributes are predecessor titles/IDs (e.g. `input_model.input_node`, `input_model.Planner`).',
            'Nested fields follow each predecessor’s `output_schema` — e.g. `input_model.input_node.user_message` or `input_model.Planner.plan`.',
            'Optional dump: `data = input_model.model_dump()` yields a nested dict keyed by predecessor title (e.g. `data["Planner"]["plan"]`), not a flat field map.',
            'Your code body is indented under `user_function(input_model)` — write statements as if you are already inside that function; do not redefine `def` yourself.',
            'You must `return { ... }` a dict whose keys match `output_schema` (types must validate).',
        ],
        outputs: [
            'Right-side source handle keyed by the node title (DynamicNode single-handle style) — downstream edges leave from that handle.',
            'Returned dict keys become the node’s output fields (e.g. `result`, `score`) and are addressable as `{{PythonNodeTitle.field}}` in LLM templates / Output maps.',
            'Schema is driven by config `output_schema` / `output_json_schema`; the runner builds a dynamic pydantic output model each run via `create_output_model_class`.',
        ],
        validConnections: [
            'Any producing node → Python Function: Input, Static Value, Retriever, LLM Call, Agent, Merge, Coalesce, another Python, Router route handle, etc.',
            'Python Function → any consumer: LLM Call, Agent, Router, Merge, Coalesce, Output, Retriever query fields, Human Intervention, another Python.',
            'Typical patterns: Input → Python → LLM; Retriever → Python (format chunks) → LLM; LLM → Python (parse/score) → Router; Planner LLM → Python ToolRunner → Critic LLM → Output.',
            'Same-parent only (no cross-group edges); no self-loops or cycles — standard canvas validation.',
            'As an Agent tool: add via the Agent “Add Tool” allowlist when you need deterministic compute inside a tool loop (prefer short, schema-locked functions).',
        ],
        config: [
            '`code` (str): Python body shown in the sidebar code editor (`mode="python"`). Default stub comments say inbound data is available as the function argument; the executed signature is always `user_function(input_model)` — use `input_model`, not a bare `input` name.',
            '`output_schema` (Dict[str, str]): map of field name → type string (`string`/`str`, `int`/`integer`, `float`/`number`, `bool`/`boolean`, `list`/`array`, `dict`/`object`). Keys must match the dict you `return`.',
            '`output_json_schema` (str): JSON Schema string kept in sync by the sidebar when you edit the simple schema; used when `has_fixed_output` is true.',
            '`has_fixed_output` (bool): when true, output model is built from `output_json_schema` at setup; PythonFunc still re-binds from `output_schema` inside `run`.',
            '`title` (UI): canvas / handle label; renaming updates how upstream templates reference this node’s fields.',
            'No LLM knobs (temperature, model, prompts) — this node never calls a model.',
        ],
        caveats: [
            'Parameter name is `input_model`. Older comments/templates mentioning `"input"` or `input_data` are misleading — follow the `user_function(input_model)` contract.',
            'Return value is validated with pydantic against `output_schema`. Extra keys may be stripped or fail depending on model config; missing/wrong types raise and fail the node.',
            'Syntax errors, exceptions, and failed validation abort this node (and usually the run). Test with small payloads in Run before chaining.',
            'Execution uses `exec` in the backend worker process — not a hardened multi-tenant sandbox. Do not treat it as isolated; avoid untrusted code, secrets in source, or unbounded loops.',
            'Stdlib / installed packages availability depends on the deployment image; prefer pure Python. Network, filesystem, and subprocess access are not guaranteed and should not be assumed.',
            '`import` inside the body can work if the module is present, but keep dependencies minimal for portability.',
            'Keep functions short. Prefer Retriever for RAG, LLM Call / Agent for language tasks, Send Email / integrations for side effects — Python is for glue and math.',
            'Changing `output_schema` after wiring can leave Router conditions, Output maps, and Jinja templates pointing at renamed/removed fields — update consumers.',
            'Rendered as `DynamicNode` (generic card + code field in sidebar), not a specialized React node component.',
            'Inside For Loop / Agent subworkflows, titles and parents still must satisfy same-parent connection rules.',
        ],
        examples: [
            'Square an Input number: predecessor titled `Input` with field `number`; `output_schema: { output: "int" }`; code: `return {"output": input_model.Input.number ** 2}`.',
            'Gemini agent ToolRunner: wire Planner → Python; read `input_model.Planner.plan` / `.python_snippet` (or nested keys after `model_dump()`), build a string summary, `return {"result": "..."}` with `output_schema: { result: "string" }` → Critic LLM.',
            'Normalize Retriever chunks: `hits = input_model.Retriever.results`; join top `.text` values; `return {"context": joined}` for an LLM template `{{YourPythonTitle.context}}`.',
            'Score for Router: return `{ "confidence": score }` (`float`); Router condition `gt` / `lt` on `YourPythonTitle.confidence`; branches rejoin with Coalesce.',
            'Parse JSON from an LLM string field into multiple typed keys that match a multi-field `output_schema`, then Merge / Output-map the structured fields.',
            'Bundle predecessors: `return {"payload": input_model.model_dump()}` with `output_schema: { payload: "dict" }` when Output needs one object field.',
        ],
        diagram: (
            <NodeDiagram
                title="Python Function transforms mid-graph"
                width={540}
                height={210}
                edges={[
                    { d: 'M148 88 H198' },
                    { d: 'M190 82 L202 88 L190 94' },
                    { d: 'M348 70 H398 V48 H430' },
                    { d: 'M348 106 H398 V128 H430' },
                    { d: 'M340 82 L352 88 L340 94' },
                    { d: 'M340 120 L352 126 L340 132' },
                ]}
                nodes={[
                    { x: 28, y: 60, w: 120, h: 56, label: 'Upstream' },
                    {
                        x: 210,
                        y: 48,
                        w: 130,
                        h: 80,
                        label: 'Python',
                        accent: true,
                        accentColor: '#C4BDB0',
                        barColor: '#C4BDB0',
                    },
                    { x: 430, y: 28, w: 84, h: 40, label: 'LLM / Out' },
                    { x: 430, y: 108, w: 84, h: 40, label: 'Router' },
                ]}
                captions={[
                    { x: 275, y: 148, text: 'return { … } → schema' },
                    { x: 100, y: 148, text: 'input_model' },
                ]}
            />
        ),
    },

    StaticValueNode: {
        purpose:
            'Source-only primitive that emits fixed key/value constants declared in node config — never reads the run payload or upstream edges. ' +
            'Backend class `StaticValueNode` (`display_name`: “Static Value”, internal `name`: `constant_value_node`) lives under Logic in the registry but is listed as Data in docs. ' +
            'On `setup()`, each entry in `config.values` becomes a dynamic output-model field; type strings are inferred with Python `type(value).__name__` (`str`, `int`, `float`, `bool`, `list`, `dict`, …). ' +
            '`run()` ignores its input argument and returns `output_model(**self.config.values)` every time — identical constants for every chat turn, API call, or eval case. ' +
            'Use it to keep flags, thresholds, prompt fragments, collection IDs, and default objects out of duplicated Jinja strings so one edit updates every downstream consumer.',
        whenToUse: [
            'Shared prompt fragments / tone instructions referenced by multiple LLM Calls via `{{StaticValue.system_prefix}}` instead of copy-pasting text.',
            'Feature flags and environment-like toggles on the canvas (`enable_rag: true`, `mode: "strict"`) that Router or Python can branch on.',
            'Numeric thresholds for Router conditions (`min_score: 0.8`) or Python scoring without baking magic numbers into code.',
            'Default objects / empty lists that Coalesce can fall back to when a primary branch is null.',
            'Stable IDs used by Retriever or tools (index nicknames, tenant labels) that are not secrets.',
            'Seeding Merge with constants alongside live Input / Retriever fields before an LLM Call.',
            'Skip it when the value must change per run — that belongs on Input (or an upstream LLM / Python result).',
            'Skip it for API keys, tokens, and passwords — use env / Settings key management, never Static Value.',
        ],
        inputs: [
            'Canvas: Static Value is effectively source-only. You do not need inbound edges; constants live entirely in config.',
            'The generic `DynamicNode` / `BaseNode` chrome still exposes left-side target handles (and a body drop target) if something connects in — predecessors appear as input-handle rows.',
            'Runtime: `run(input)` discards `input`. Wired upstream data never mutates the emitted constants and is not merged into the output.',
            'Prefer leaving inbound edges empty so the graph reads as a pure constant source; inbound wiring is misleading and unused.',
        ],
        outputs: [
            'Canvas: one right-side source handle (generic `DynamicNode`), labeled with the node’s title (e.g. `StaticValue`, `Flags`).',
            'Logical fields: one output property per key in `config.values`. Downstream templates and schemas reference them as `{{NodeTitle.key}}` (e.g. `{{Flags.enable_rag}}`, `{{Defaults.temperature}}`).',
            'Types are inferred from the live JSON/Python values at setup — a string value → `str`, `true`/`false` → `bool`, bare integers → `int`, floats → `float`, arrays → `list`, objects → `dict`.',
            'Empty `values` (`{}` or unset): `setup()` returns early and leaves the empty base output model — the node still “runs” but exposes no useful fields.',
            'Unlike InputNode, there is not one canvas handle per field; the whole constant object exits through the single title handle and is field-addressed after the edge.',
        ],
        validConnections: [
            'Static Value → LLM Call / Agent / Best-of-N: inject constants into `system_message` / `user_message` Jinja (`{{Flags.tone}}`).',
            'Static Value → Python: read constants from `input_model` / predecessor fields for deterministic transforms.',
            'Static Value → Router: conditions on fixed flags or thresholds (often AND’d with live Input fields from another edge).',
            'Static Value → Merge: fan-in with Input / Retriever / LLM so the next node sees one combined object.',
            'Static Value → Coalesce: last-resort default when exclusive Router branches leave a null primary path.',
            'Static Value → Output: rare but valid for returning fixed metadata alongside (or instead of) model output.',
            'Static Value → Retriever: supply a fixed query fragment or metadata key when the query is not user-driven.',
            'Do not rely on Anything → Static Value; inbound edges are ignored at runtime. Same-parent / no-cycle / no-self-loop rules still apply.',
            'Place it near the left of the canvas (alongside Input) so constant sources are visually obvious.',
        ],
        config: [
            '`values` (required conceptually): `Dict[str, Any]` on `StaticValueNodeConfig` — the map of constant names → JSON-serializable values. This is the only Static-Value-specific knob.',
            'Keys become output field names. Prefer valid identifier-style keys (`enable_rag`, `min_score`, `system_prefix`) so Jinja `{{Title.key}}` and Python access stay clean.',
            'Values may be nested: strings, numbers, booleans, arrays, and objects are all allowed; nested structures type as `list` / `dict` on the dynamic output model.',
            'Inherited `BaseNodeConfig` fields still exist on the wire: `output_schema`, `output_json_schema`, `has_fixed_output`. Runtime output shape is driven by `values` via `setup()`, not by hand-editing a separate schema first.',
            'Keep `output_json_schema` / sidebar schema in sync with the keys you expect downstream editors to suggest (`collectIncomingSchema` reads `output_json_schema`). After editing `values`, verify consumers still see `Title.key` completions.',
            '`title` (node display title): controls the handle label and the prefix in template paths — rename carefully once prompts reference `{{OldTitle.*}}`.',
            'No templates, models, indexes, or code fields — if you need computation, use Python; if you need per-run data, use Input.',
        ],
        caveats: [
            'Not a secret store. API keys, OAuth tokens, and passwords in `values` are stored in workflow JSON and may appear in run logs / exports. Use Settings / env key management.',
            'Inbound edges are a footgun: the UI may show input handles, but `run()` never reads them — constants will not “override from upstream.”',
            'Empty `values` yields an empty output model; downstream Jinja that expects `{{Flags.x}}` will fail or render blank.',
            'Type inference follows Python/`JSON` parsing: `1` is `int`, `1.0` may be `float` depending on how the sidebar serialized the number. Changing a value from `"0.8"` (str) to `0.8` (float) can break Router numeric compares or strict schemas.',
            'Renaming keys or the node title after wiring leaves stale `{{Title.key}}` references in prompts, Router paths, and Output maps — search and update them.',
            'Lists/dicts are passed through as whole values; Static Value does not deep-merge with Input. Use Merge when you need a combined object.',
            'Rendered as generic `DynamicNode` (warm gray accent family `#C4BDB0` in docs diagrams) — no specialized chrome.',
            'Registry category is Logic (backend `SUPPORTED_NODE_TYPES`); docs/palette treat it as a Data primitive. Constrained tool pickers still allowlist `StaticValueNode`.',
            'Constants are identical across retries and eval cases — good for reproducibility, wrong for anything that must vary per sample.',
        ],
        examples: [
            'Prompt fragment: `values: { "tone": "Be concise and cite sources." }` → LLM `system_message` starts with `{{Defaults.tone}}\\n…` so every Call shares one editable tone string.',
            'Feature flag → Router: `values: { "enable_rag": true }` → Router route “with RAG” when `Flags.enable_rag` equals true; default route skips Retriever.',
            'Threshold: `values: { "min_score": 0.75 }` → Python or Router compares live `Scorer.score` against `{{Thresholds.min_score}}` without hardcoding 0.75 in three places.',
            'Merge context pack: Static Value (`tenant: "acme"`, `locale: "en-US"`) + Input + Retriever → Merge → LLM user template uses `{{Merge.StaticValue.tenant}}` / equivalent merged keys.',
            'Coalesce fallback: Router success branch → LLM answer; failure branch empty → Coalesce preferences `[Answer, Fallback]` where Fallback Static Value is `{ "answer": "No match — please rephrase." }`.',
            'Fixed Retriever query: Static Value `{ "query": "refund policy 2024" }` → Retriever `query_template: "{{PolicyQuery.query}}"` for a canned knowledge pull (no user Input).',
            'Structured default object: `values: { "filters": { "status": "open", "limit": 10 } }` → Python reads the dict to build an API params object.',
            'Multi-constant bundle: one Static Value node with `{ "model_hint": "flash", "max_bullets": 5, "language": "en" }` feeding several LLM Calls — prefer one node over three single-key nodes unless you need separate titles.',
        ],
        diagram: (
            <NodeDiagram
                title="Static Value feeds constants into Merge and LLM"
                width={560}
                height={230}
                edges={[
                    { d: 'M156 72 H210' },
                    { d: 'M202 66 L214 72 L202 78' },
                    { d: 'M100 168 H210 V120' },
                    { d: 'M340 96 H400' },
                    { d: 'M392 90 L404 96 L392 102' },
                ]}
                nodes={[
                    {
                        x: 28,
                        y: 40,
                        w: 128,
                        h: 64,
                        label: 'Static Value',
                        accent: true,
                        accentColor: '#C4BDB0',
                        barColor: '#C4BDB0',
                    },
                    {
                        x: 36,
                        y: 148,
                        w: 112,
                        h: 48,
                        label: 'Input',
                        accent: true,
                        accentColor: '#C4A35A',
                        barColor: '#C4A35A',
                    },
                    {
                        x: 214,
                        y: 64,
                        w: 120,
                        h: 64,
                        label: 'Merge',
                        accent: true,
                        accentColor: '#8B9A7D',
                        barColor: '#8B9A7D',
                    },
                    {
                        x: 412,
                        y: 64,
                        w: 112,
                        h: 64,
                        label: 'LLM Call',
                        accent: true,
                        accentColor: '#D97757',
                        barColor: '#D97757',
                    },
                ]}
                captions={[
                    { x: 92, y: 128, text: 'constants (ignored inbound)' },
                    { x: 274, y: 152, text: 'flags + live fields' },
                ]}
            />
        ),
    },

    RouterNode: {
        purpose:
            'Conditional branching node for the canvas. It inspects upstream fields with a map of named routes (`route_map`), evaluates each route’s condition group, and copies the full inbound payload onto every matching route handle. Downstream nodes wired to a given handle only run when that route’s output is non-null; unmatched branches are canceled for that run. Rendered with a specialized Expressions UI (not DynamicNode), Logic category, accent `#B8956C`.',
        whenToUse: [
            'After an LLM classifier: branch on `category`, `intent`, or similar enum-like fields.',
            'Keyword / substring gates (`contains`, `starts_with`) on free-text Input or LLM output.',
            'Numeric thresholds (`greater_than` / `less_than` / `number_equals`) on scores, ages, counts.',
            'Emptiness checks (`is_empty` / `is_not_empty`) before calling tools or humans.',
            'Splitting “happy path” vs “escalate / Human Intervention” subgraphs.',
            'Fan-out to specialized LLM Calls, then rejoin with Coalesce before Output.',
        ],
        inputs: [
            'Left-side target handles — one per connected predecessor (BaseNode pattern). Wire Input, LLM Call, Agent, Python, Retriever, Static Value, Merge, etc.',
            'Multiple inbound edges are allowed; the router’s runtime input is the combined predecessor object.',
            'Condition variables are chosen from predecessor `output_json_schema` properties as `NodeTitle.field` (dot paths for nesting).',
            'Empty / unconnected predecessors yield an empty variable picker until edges exist.',
            'Schema rebuild: when an upstream output schema changes, `rebuildRouterNodeSchema` refreshes the router’s nested `output_json_schema` (properties keyed by predecessor title).',
        ],
        outputs: [
            'One right-side source Handle per key in `route_map` (`route1`, `route2`, …). Handle `id` equals the route key.',
            'Expanded card: each route card shows its own source handle row labeled with the route key.',
            'Collapsed card: compact source handles stacked on the right (still connectable).',
            'Runtime composite output: optional field per route. Matching routes get a copy of the inbound model; non-matching routes stay `null`.',
            'Executor rule: a successor linked with `source_handle=routeN` only receives data if that route field is non-null; otherwise that successor is canceled for the run.',
            'Links from Router must include `source_handle`; workflow validation may rewrite `target_handle` to `routerId.routeKey` form.',
        ],
        validConnections: [
            'Any producing node → Router (target). Prefer a single classifier / feature node when conditions share one schema.',
            'Router `routeK` source handle → a distinct branch subgraph (LLM, Agent, Python, Human Intervention, …).',
            'Branch ends → Coalesce (preferred for exclusive paths) or Merge (when every branch always contributes) → Output.',
            'Router → Router is allowed; predecessors that are Routers expose `title.handle_id` in the variable list.',
            'Same-parent / no-cycle rules still apply; do not cross For Loop group boundaries.',
            'Deleting a route calls `deleteEdgeByHandle` for that route key — existing wires from that handle are removed.',
            'At least one route is always present; you cannot remove the last remaining route from the UI.',
        ],
        routingRules: [
            'Each route is a `RouteConditionGroup`: an ordered list of `RouteConditionRule`s.',
            'A single condition: pick `variable` (`Title.field`), `operator`, and (unless emptiness op) a comparison `value`.',
            'Operators: `contains`, `equals`, `number_equals`, `greater_than`, `less_than`, `starts_with`, `not_starts_with`, `is_empty`, `is_not_empty`.',
            '`contains` / `equals` / starts-with ops coerce both sides with `str(...)`. Numeric ops use `float(...)`.',
            'Missing / unresolved paths: nested lookup returns `None`. `is_empty` treats missing as true; all other operators return false on `None`.',
            'Blank `variable` on a rule → that rule is false (default new conditions start empty — they do not match until configured).',
            'Empty `conditions` list on a route → the route always matches.',
            'Within a route, the first rule stands alone; each later rule joins with its `logicalOperator` (`AND` default, or `OR`). Evaluation is left-associative (no parentheses).',
            'Every route in `route_map` is evaluated independently. Every matching route receives the payload — overlapping conditions can fire multiple branches in one run.',
            'Class docs historically called “first route the default”; runtime does not auto-fallback. Design mutually exclusive conditions, or accept multi-fire + Coalesce. A route with empty conditions always matches and will fire alongside others.',
            'Coercion / type errors (`ValueError`, `TypeError`, …) make that single condition false rather than failing the node.',
            'Dict key order of `route_map` is the evaluation / display order; new routes are named `route{N}` with N = max existing + 1.',
        ],
        config: [
            '`route_map` (required): `Record<string, { conditions: RouteConditionRule[] }>`. Default on create: `{ route1: { conditions: [{ variable: "", operator: "contains", value: "" }] } }`.',
            '`RouteConditionRule`: `variable` (string path), `operator` (`ComparisonOperator`), `value` (any; ignored UI-wise for empty ops), optional `logicalOperator` (`AND` | `OR`, default AND).',
            'UI actions: Add Route, Add Condition, delete route (if >1), delete condition (if >1), AND/OR radios between conditions, variable Select, operator Select, value Input.',
            'Title / color / acronym via BaseNode (`Conditional Router`, acronym `RN`); color often `#F6AD55` in node data.',
            '`output_json_schema` is maintained automatically from inbound edges (nested object of predecessor schemas) — not edited as a free-form output schema like LLM Call.',
            'Read-only mode disables add/remove/edit of routes and conditions but still shows Expressions.',
        ],
        caveats: [
            'Specialized `RouterNode` React component registered in `flowUtils` — not the generic DynamicNode card.',
            'Unmatched routes cancel their downstream successors for that run; if every route misses, all wired branches cancel (no silent auto-default).',
            'Overlapping matches run multiple expensive branches — keep conditions exclusive when cost matters.',
            'String vs number: prefer `number_equals` / gt / lt for numeric fields; `equals` is string equality after coercion (`"1.0"` ≠ `"1"` edge cases).',
            'Renaming an upstream node title breaks stored `variable` paths until you re-pick them in Expressions.',
            'Removing a route deletes its outbound edge — reconnect after structural edits.',
            'Collapsed vs expanded: always call `updateNodeInternals` after `route_map` changes so React Flow handle positions stay correct.',
            'Prefer Coalesce (not Merge) after exclusive Router branches so exactly one live path continues.',
            'Not a substitute for LLM tool-routing inside Agent — canvas-level data branching only.',
        ],
        examples: [
            'Classifier fan-out: Input → LLM Call (`intent`: question|statement|request) → Router (`equals` on `LLM.intent` per route) → three specialist LLM Calls → Coalesce → Output.',
            'Score gate: Python/LLM emits `score` → Router `route_high`: `score greater_than 0.8`; `route_low`: `score less_than 0.8` → different prompts or Human Intervention on low.',
            'Keyword triage: Input `text` → Router `contains` “refund” vs `contains` “shipping” on mutually exclusive phrases → department-specific Agents.',
            'Empty check: Retriever `results` → Router `is_empty` → Static/LLM “no docs” path; `is_not_empty` → grounded LLM Call.',
            'AND/OR: one route with `status equals active` AND `tier equals premium`; another with `status equals trial` OR `flag equals vip`.',
            'Rejoin pattern: always terminate exclusive branches in Coalesce before Output so chat/API sees one response object.',
        ],
        diagram: (
            <NodeDiagram
                title="Classifier → Router → branches → Coalesce"
                width={560}
                height={240}
                edges={[
                    { d: 'M132 112 H178' },
                    { d: 'M170 106 L182 112 L170 118' },
                    { d: 'M310 112 H348 V48 H388' },
                    { d: 'M340 48 L352 48' },
                    { d: 'M310 112 H388' },
                    { d: 'M310 112 H348 V176 H388' },
                    { d: 'M468 48 H500 V112 H520' },
                    { d: 'M468 112 H520' },
                    { d: 'M468 176 H500 V112 H520' },
                ]}
                nodes={[
                    { x: 24, y: 84, w: 108, h: 56, label: 'LLM / Input' },
                    {
                        x: 182,
                        y: 76,
                        w: 128,
                        h: 72,
                        label: 'Router',
                        accent: true,
                        accentColor: '#B8956C',
                        barColor: '#B8956C',
                    },
                    { x: 388, y: 28, w: 80, h: 40, label: 'route1' },
                    { x: 388, y: 92, w: 80, h: 40, label: 'route2' },
                    { x: 388, y: 156, w: 80, h: 40, label: 'route3' },
                    {
                        x: 520,
                        y: 84,
                        w: 28,
                        h: 56,
                        label: 'Coalesce',
                        accent: true,
                        accentColor: '#8B9A7D',
                        barColor: '#8B9A7D',
                    },
                ]}
                captions={[
                    { x: 348, y: 40, text: 'match' },
                    { x: 348, y: 104, text: 'match' },
                    { x: 348, y: 168, text: 'match' },
                    { x: 280, y: 210, text: 'unmatched handles cancel their branch' },
                ]}
            />
        ),
    },

    CoalesceNode: {
        purpose:
            'Logic fan-in that picks exactly one live upstream: walks an ordered `preferences` list and returns the first non-null branch as the whole output object. Unlike Merge (union of all keys), Coalesce is the exclusive-OR rejoin — designed for Router branches, fallbacks, and any “only one path should win” pattern. The executor specially allows Coalesce to run when some predecessors are null; if every inbound value is null, the node itself yields null and downstream cancels.',
        whenToUse: [
            'Rejoining Router / exclusive branches so a single path continues to Output or another LLM.',
            'Primary → backup chains (e.g. main LLM, then Static Value default) without merging null siblings.',
            'Any multi-edge fan-in where keeping all upstream objects would pollute prompts or schemas.',
            'When you need the canvas schema to reflect the intersection of branch shapes (editor rebuilds `output_json_schema` from connected sources).',
        ],
        inputs: [
            'Multiple left-side target handles — one visual row per connected predecessor (title used as the inbound key).',
            'Runtime input is a dict keyed by predecessor node titles; inactive Router routes arrive as null and are skipped.',
            'Preference dropdowns on the node body list connected upstreams; order = try order.',
            'No field-level targets: you coalesce entire branch payloads, not individual fields.',
        ],
        outputs: [
            'Single right-side source handle keyed by the Coalesce node title.',
            'Payload = fields of the winning branch only (whole object wins; no deep merge).',
            'Editor schema is the JSON-schema intersection of connected upstream schemas so shared fields stay typed.',
            'If preferences miss and all remaining values are null → empty / null output; dependents cancel.',
        ],
        validConnections: [
            'Route ends / LLM / Python / Static Value → Coalesce → Output, LLM, Agent, Merge, or another Logic node.',
            'Canonical: Router routes → handlers → Coalesce → Output (see workflow-as-code classifier example).',
            'Same-parent edges only; no self-loops or cycles (shared connection validation).',
            'Do not feed exclusive Router arms into Merge when you meant Coalesce — Merge keeps every key, including empties.',
        ],
        config: [
            '`preferences: string[]` — ordered list of upstream keys to try first (UI slots auto-resize to inbound count; duplicates blocked across slots).',
            'Empty preference slots are ignored at runtime; after preferred keys, remaining non-null inputs are scanned in dict order as a fallback.',
            'Preference values should resolve to the same keys the executor uses (predecessor titles). Mismatched keys skip to the fallback scan.',
            'Title / color / acronym behave like other Logic nodes; no LLM or prompt fields.',
            'Custom React `CoalesceNode` (not DynamicNode) when `includeCoalesceNode` is enabled on the editor canvas.',
        ],
        examples: [
            'Intent router: Classifier → Router (question / statement / request / default) → four LLM handlers → Coalesce → Output.`response`.',
            'Fallback: Primary LLM → Coalesce, with Static Value “sorry” branch as second preference when the LLM path is canceled.',
            'A/B drafts: two LLM Calls with different temperatures into Coalesce; put the preferred draft first in preferences.',
            'After Human Intervention on one arm only: live arm + idle arm into Coalesce so the approved path continues.',
        ],
        caveats: [
            'Does not deep-merge — the entire chosen branch replaces siblings; shared field names come only from that winner.',
            'Intersection schema can become empty/`{}` if branch schemas share no properties — prompts referencing fields then break.',
            'Unlike Merge, Coalesce is allowed to proceed with partial nulls; still fails when every inbound is null.',
            'Preference UI stores compound `nodeId|title` tokens; runtime matching expects title keys — keep titles stable and verify preference order after renames.',
            'Trace / read-only canvases may omit the custom component; editor wiring uses `includeCoalesceNode: true`.',
        ],
        diagram: (
            <NodeDiagram
                title="Coalesce picks first non-null branch"
                width={540}
                height={220}
                edges={[
                    { d: 'M132 44 H210 V100 H258' },
                    { d: 'M132 100 H258' },
                    { d: 'M132 156 H210 V100 H258' },
                    { d: 'M250 94 L262 100 L250 106' },
                    { d: 'M398 100 H448' },
                    { d: 'M440 94 L452 100 L440 106' },
                ]}
                nodes={[
                    { x: 28, y: 24, w: 104, h: 40, label: 'Route A' },
                    { x: 28, y: 80, w: 104, h: 40, label: 'Route B' },
                    { x: 28, y: 136, w: 104, h: 40, label: 'Fallback' },
                    {
                        x: 258,
                        y: 68,
                        w: 140,
                        h: 64,
                        label: 'Coalesce',
                        accent: true,
                        accentColor: '#8B9A7D',
                        barColor: '#8B9A7D',
                    },
                    { x: 448, y: 72, w: 64, h: 56, label: 'Out' },
                ]}
                captions={[
                    { x: 180, y: 36, text: 'null skipped' },
                    { x: 330, y: 168, text: 'first non-null wins' },
                ]}
            />
        ),
    },

    MergeNode: {
        purpose:
            'Logic fan-in that unions every inbound predecessor into one object: each upstream is nested under its predecessor title (or flattened per how inputs are built). Use when parallel branches all succeed and you need every contribution — Retriever hits + Input metadata + Static flags — before an LLM or Agent. Contrast with Coalesce: Merge keeps all keys; Coalesce keeps one branch.',
        whenToUse: [
            'Building a rich context bag (RAG chunks + user fields + constants) before a single LLM Call.',
            'Parallel fan-in where every arm always runs (no exclusive Router cancel).',
            'Normalizing many producers into one handle for Output `output_map` or Agent prompts.',
            'When you previously chained awkward Python glue just to pack dicts together.',
        ],
        inputs: [
            'Multiple inbound target connections; executor keys each predecessor by node title.',
            'All non-null predecessors must be ready — any null predecessor cancels Merge (no Coalesce-style partials).',
            'Rendered as DynamicNode from the Logic registry (no custom preference UI).',
            'Inbound objects become properties on the Merge output model (optional typing per key).',
        ],
        outputs: [
            'Single source handle: one pydantic model whose fields are the inbound keys.',
            'Access pattern in templates: `{{MergeNode_1.InputNode_1.query}}`, `{{MergeNode_1.Retriever_1.results}}`, etc., depending on titles.',
            'Schema follows the union of connected inputs; `has_fixed_output` can freeze editing in the sidebar.',
        ],
        validConnections: [
            'Input / Retriever / Static Value / Python / LLM → Merge → LLM / Agent / Output / Human Intervention.',
            'Many-to-one fan-in is expected; one-to-one Merge is valid but usually unnecessary.',
            'After exclusive Router branches, prefer Coalesce — Merge will see canceled arms as null and fail.',
            'Same-parent / no-cycle rules apply; Merge is not a group container.',
        ],
        config: [
            '`has_fixed_output: bool` (default false) — when true, locks the output schema in the UI so authors cannot drift field names.',
            'No preference order — every non-null inbound key is included as-is.',
            'Title renaming changes the nested path downstream templates must use; update prompts after renames.',
            'No LLM, routes, or pause settings — pure structure glue.',
        ],
        examples: [
            'RAG pack: Input + Retriever + Static Value (`tone`) → Merge → LLM Call with `{{Merge_1.Retriever_1.results}}` in the user message.',
            'Eval harness: Python metrics + LLM answer → Merge → Output mapped fields for scoring.',
            'Multi-tool prep: two Python transforms → Merge → Agent as a single structured context object.',
            'Avoid: Router routeA + routeB → Merge (canceled route nulls cancel Merge); use Coalesce instead.',
        ],
        caveats: [
            'Strict on nulls — unlike Coalesce, any missing predecessor cancels the node.',
            'Key collisions if two predecessors share the same title; keep titles unique.',
            'Nested blobs can get large; prefer selecting fields in Output maps rather than dumping the whole Merge into chat responses.',
            'Does not wait beyond normal DAG readiness — no special barrier semantics beyond “all deps succeeded”.',
            'Deep objects are not recursively merged; each predecessor is one top-level field.',
        ],
        diagram: (
            <NodeDiagram
                title="Merge unions all upstreams"
                width={540}
                height={220}
                edges={[
                    { d: 'M132 44 H210 V100 H258' },
                    { d: 'M132 100 H258' },
                    { d: 'M132 156 H210 V100 H258' },
                    { d: 'M250 94 L262 100 L250 106' },
                    { d: 'M398 100 H448' },
                    { d: 'M440 94 L452 100 L440 106' },
                ]}
                nodes={[
                    { x: 28, y: 24, w: 104, h: 40, label: 'Input' },
                    { x: 28, y: 80, w: 104, h: 40, label: 'Retriever' },
                    { x: 28, y: 136, w: 104, h: 40, label: 'Static' },
                    {
                        x: 258,
                        y: 68,
                        w: 140,
                        h: 64,
                        label: 'Merge',
                        accent: true,
                        accentColor: '#7D8B9A',
                        barColor: '#7D8B9A',
                    },
                    { x: 448, y: 72, w: 64, h: 56, label: 'LLM' },
                ]}
                captions={[
                    { x: 180, y: 36, text: 'all required' },
                    { x: 330, y: 168, text: 'union of keys' },
                ]}
            />
        ),
    },

    ForLoopNode: {
        purpose:
            'Experimental fixed-count loop group: wraps an inner subworkflow (Input → … → Output) and runs it `num_iterations` times. Each iteration injects `loop_history` (accumulated per-node outputs from prior rounds) into the inner Input, then folds the inner Output fields forward as the next iteration’s input. On the canvas it is a resizable group (`DynamicGroupNode`) with auto-scaffolded child Input/Output nodes — not a flat DynamicNode card.',
        whenToUse: [
            'Iterative refinement: improve a draft N times with the previous output as the next seed.',
            'Accumulators / running totals via `loop_history` (lists of prior node outputs keyed by inner node id).',
            'When unrolling N identical LLM Calls would clutter the canvas.',
            'Bounded search or critique loops where a while-condition node is not available yet.',
        ],
        inputs: [
            'Outer target handles on the group — map outer fields into the loop via `input_map` (subworkflow field → `NodeTitle.field` path).',
            'Inner Input node is `has_fixed_output: true`; its `output_schema` is derived from the parent `input_map` reactively.',
            'Each iteration also receives `loop_history`: dict of node_id → list of prior iteration output dicts (the special key is stripped before storing history).',
            'Children dragged into the group must share the For Loop parent; cross-parent edges are rejected.',
        ],
        outputs: [
            'Outer source handle keyed by the For Loop title — shape matches the inner Output node’s final fields.',
            '`subworkflow_output` / loop_outputs retain full per-iteration history for traces; rollout treats ForLoop specially (does not explode children into the parent graph).',
            'Stopping condition: `iteration >= num_iterations` (0-based count after each completed pass).',
        ],
        validConnections: [
            'Outer producers → For Loop group → outer consumers (LLM, Output, Merge, …).',
            'Inside the group: only edges among children (and the scaffold Input/Output); no links from inner nodes to outer siblings.',
            'Dropping a free node onto the group reparents it when it has no conflicting cross-parent connections.',
            'Nesting another For Loop inside is unsupported / fragile — keep one loop level.',
        ],
        config: [
            '`num_iterations: int` (default 1) — hard stop; there is no early-exit expression beyond that counter.',
            '`input_map: Dict[inner_field, "OuterTitle.field"]` — maps outer (or previous-iteration) paths into the inner Input schema.',
            '`subworkflow` — serialized inner WorkflowDefinitionSchema (nodes + links); created/updated as you edit children.',
            'Group dimensions are persisted (`measured` width/height) so the loop frame restores on reload.',
            'Registry category: Experimental (`ForLoopNode` in node_types).',
        ],
        examples: [
            'Draft polish ×3: map `draft` in; inner LLM rewrites `{{loop_input.draft}}` using `loop_history`; Output maps `draft` out; outer Output takes the last rewrite.',
            'Running total: Python inside reads `loop_history.increment` lists, sums prior `count`, returns `{count, running_total}` (see backend `for_loop_node.py` __main__ sample).',
            'Critique loop: inner chain Critic LLM → Editor LLM for N passes; expose only `final_text` on the inner Output.',
            'Avoid unbounded “until quality ≥ X” — this node is fixed N only; put quality gates in a Router outside or raise N deliberately.',
        ],
        caveats: [
            'Experimental — sharper edges, less palette prominence, expect schema sync quirks when `input_map` drifts.',
            'Missing inner Input or Output breaks execution; do not delete the scaffold nodes.',
            'Cost/latency ≈ N × (sum of inner LLM/tool calls); traces can be large because full history is retained.',
            'Connection validation: different `parentId` → invalid; cycles still forbidden.',
            '`loop_history` is injected every iteration — large prior payloads bloat prompts if you dump the whole dict into Jinja.',
        ],
        diagram: (
            <NodeDiagram
                title="For Loop repeats inner subworkflow"
                width={560}
                height={230}
                edges={[
                    { d: 'M118 110 H168' },
                    { d: 'M110 104 L122 110 L110 116' },
                    { d: 'M210 110 H250' },
                    { d: 'M320 110 H360' },
                    { d: 'M430 110 H478' },
                    { d: 'M470 104 L482 110 L470 116' },
                    { d: 'M390 150 C390 190 230 190 230 150' },
                ]}
                nodes={[
                    { x: 20, y: 82, w: 98, h: 56, label: 'Outer in' },
                    {
                        x: 168,
                        y: 28,
                        w: 262,
                        h: 140,
                        label: 'For Loop',
                        accent: true,
                        accentColor: '#9A8B7D',
                        barColor: '#9A8B7D',
                    },
                    { x: 478, y: 82, w: 64, h: 56, label: 'Next' },
                ]}
                captions={[
                    { x: 230, y: 78, text: 'Input' },
                    { x: 300, y: 78, text: '…' },
                    { x: 370, y: 78, text: 'Output' },
                    { x: 310, y: 208, text: 'loop_history × num_iterations' },
                ]}
            />
        ),
    },

    HumanInterventionNode: {
        purpose:
            'Human-in-the-loop gate: on run, packages inbound data into `HumanInterventionNodeOutput` and raises `PauseError`, which the workflow runner persists as a PAUSED run. Operators then APPROVE, DECLINE, or OVERRIDE (with optional edited inputs). On resume, the node’s output is the (possibly overridden) pass-through payload so downstream templates can read nested fields such as `{{HumanInterventionNode_1.InputNode_1.field}}`. Registered under Logic via `@NodeRegistry.register`.',
        whenToUse: [
            'Approval before irreversible side effects (Send Email, GitHub create issue, Slack notify).',
            'Reviewing Agent plans / tool call intent before continuing a chat run.',
            'Compliance, moderation, or dual-control workflows that cannot be fully automated.',
            'Manual correction: OVERRIDE to edit fields mid-flight, then continue the DAG.',
        ],
        inputs: [
            'One or more inbound edges — entire predecessor payloads are accepted (`extra = allow` on the input model).',
            'No special target-handle vocabulary; treat it like a transparent pause on the data bus.',
            'Sidebar variable picker exposes nested paths from predecessors for downstream authoring.',
            'While paused, dependents are marked PENDING / downstream-of-pause rather than hard-failed.',
        ],
        outputs: [
            'Pass-through of inbound structure after APPROVE / OVERRIDE (resume may merge `action_request.inputs`).',
            'Single source handle for downstream consumers; schema follows whatever was fed in.',
            'DECLINE is an explicit PauseAction — runner updates the paused task; do not assume the rest of the graph continues as success.',
            'Output model allows extra fields so nested predecessor titles remain addressable in Jinja.',
        ],
        validConnections: [
            'Agent / LLM / Merge / Router arm → Human Intervention → side-effect node or Output.',
            'Place immediately upstream of the dangerous action so parallel non-dependent work can still complete when blocking is scoped to dependents.',
            'Can sit mid-graph; after resume, only blocked dependents proceed from the paused point.',
            'Same-parent rules; not a group — do not confuse with For Loop’s pause-less iterations.',
        ],
        config: [
            '`message: str` (default “Human intervention required”) — shown to the operator when the run pauses.',
            '`block_only_dependent_nodes: bool` (default true) — intended to block only graph dependents of this node vs the entire remaining DAG; executor resolves blocked sets via dependent BFS from the paused node.',
            'No LLM / schema editors — behavior is pause + pass-through.',
            'Resume payload (`ResumeRunRequestSchema`): `action` ∈ {APPROVE, DECLINE, OVERRIDE}, `inputs`, `user_id`, optional `comments`.',
        ],
        examples: [
            'Email gate: LLM drafts body → Human Intervention (`message`: “Approve send?”) → Send Email node.',
            'Agent checkpoint: Agent → Human Intervention → tools/integrations that mutate external systems.',
            'Override path: pause with proposed JSON; operator OVERRIDE with corrected fields; Output maps the corrected values.',
            'Partial graph: Human Intervention on the “publish” arm only; analytics arm without a dependency can finish while publish waits.',
        ],
        caveats: [
            'Requires a runner that catches `PauseError`, persists PAUSED status, and exposes take-pause-action / resume APIs — local one-shot scripts will just exception.',
            'Long pauses need durable run + task storage; do not assume in-memory executors survive process restart.',
            'Palette visibility follows registry discovery / filters (`HumanInterventionNode` may be hidden in constrained tool pickers).',
            'Downstream templates must use the nested title paths the sidebar suggests; flattening assumptions break after resume shaping.',
            'DECLINE handling is product-specific — confirm whether your UI cancels dependents or leaves them PENDING.',
        ],
        diagram: (
            <NodeDiagram
                title="Human Intervention pause gate"
                width={560}
                height={210}
                edges={[
                    { d: 'M140 88 H198' },
                    { d: 'M190 82 L202 88 L190 94' },
                    { d: 'M348 88 H400' },
                    { d: 'M392 82 L404 88 L392 94' },
                    { d: 'M270 140 V168' },
                ]}
                nodes={[
                    { x: 28, y: 60, w: 112, h: 56, label: 'Agent' },
                    {
                        x: 210,
                        y: 48,
                        w: 138,
                        h: 72,
                        label: 'Human',
                        accent: true,
                        accentColor: '#B8956C',
                        barColor: '#B8956C',
                    },
                    { x: 400, y: 60, w: 120, h: 56, label: 'Action' },
                ]}
                captions={[
                    { x: 279, y: 186, text: 'PauseError → APPROVE / DECLINE / OVERRIDE' },
                ]}
            />
        ),
    },
}

export function getNodeDoc(nodeType: string): NodeDocContent | undefined {
    return NODE_DOCS[nodeType]
}
